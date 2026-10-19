import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";

import Navbar from "@/components/Navbar";
import { FIELDS, fieldEdges, fieldJobs, fieldSources, findField } from "@/data/kasb/it";
import { ogImages } from "@/lib/og";
import type { KasbSource } from "@/data/kasb/sources-core";
import { isKasbFieldFree } from "@/lib/pro/kasb";
import { stripJobBody } from "@/lib/kasb/body";
import { CareerMap } from "./career-map";

import { SITE_URL } from "@/lib/seo";
const SITE = SITE_URL;

const EMPTY_SOURCES: KasbSource[] = [];

interface Props {
  params: Promise<{ field: string }>;
}

export function generateStaticParams() {
  return FIELDS.map((f) => ({ field: f.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { field } = await params;
  const f = findField(field);
  if (!f) return { title: "Kasb yoʻllari" };
  const url = `${SITE}/job/${f.slug}`;
  return {
    title: f.title,
    description: f.description,
    alternates: { canonical: url },
    openGraph: { images: ogImages, title: `${f.title} | Imora`, description: f.description, url },
  };
}

/**
 * The field map. Static — the selected job is a `?ish=` param the client reads,
 * so this page builds once and the panel fills in on the browser. A job's
 * shareable address is its own page at /job/<field>/<job>; this param only
 * keeps the map's state on the URL between reloads.
 *
 * No `PageShell`: the reading column every hub page shares is the wrong frame
 * for a board that is 1,400 map pixels wide. Capping it at 1,200 and paying
 * gutters out of that left the map opening at 80% with names too small to read
 * and its right-hand column past the edge. So this takes the same shape as
 * /grammar — one viewport-tall pane, full width, the board filling whatever is
 * left under the toolbar — and the page itself does not scroll on desktop.
 */
export default async function FieldPage({ params }: Props) {
  const { field } = await params;
  const f = findField(field);
  if (!f) notFound();

  /**
   * A locked field's map carries no research at all.
   *
   * This page hands `CareerMap` the whole field, and the panel it opens is the
   * same one the job route renders — so before this line the map's HTML
   * contained *every* job's six researched answers, and the gate that hid
   * them ran in the browser afterwards. The plates need names, kinds, pay and
   * timing; none of that is what Pro buys. See `lib/kasb/body`.
   *
   * Whether a field is free is a property of the catalogue, not of the
   * viewer, so this decision is made at build time and the page stays static.
   */
  const open = isKasbFieldFree(f.slug);
  const jobs = open ? await fieldJobs(f.slug) : (await fieldJobs(f.slug)).map(stripJobBody);

  return (
    /* `--promo-bar-h` because the sale bar is a sibling above `#app-main` in the
       root layout: a plain `h-dvh` here is a viewport taller than what is left
       under it, and the map's frame runs off the bottom of the screen by
       exactly the bar's height. The variable is unset when no bar is showing. */
    <div className="min-h-screen bg-background text-foreground min-[1120px]:min-h-0 min-[1120px]:h-[calc(100dvh-var(--promo-bar-h,0px))] min-[1120px]:max-h-[calc(100dvh-var(--promo-bar-h,0px))] min-[1120px]:overflow-hidden">
      <Navbar />
      <main className="flex h-full min-h-0 w-full flex-col gap-2.5 px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:px-5 min-[1120px]:py-4">
        <Suspense fallback={null}>
          {/* Read here, on the server, and passed down. Two separate reasons,
              and both still hold: `CareerMap` is a client component, so calling
              these itself would ship one field's research to every visitor
              through the bundle; and `fieldJobs`/`fieldSources` are async now
              (each field's dossier is its own `import()`), which a client
              component cannot await during render. */}
          <CareerMap
            field={f}
            jobs={jobs}
            edges={fieldEdges(f.slug)}
            /* Empty for a locked field: citations are provenance for the
               researched answers, and they go where those go. */
            sources={open ? await fieldSources(f.slug) : EMPTY_SOURCES}
          />
        </Suspense>
      </main>
    </div>
  );
}
