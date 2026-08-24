import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import Navbar from "@/components/Navbar";
import {
  PageShell,
  PAGE_DESCRIPTION_CLASS,
  PAGE_TITLE_CLASS,
} from "@/components/PageShell";
import { ROOMS, getRoom } from "./rooms";

/**
 * Shared shell for a General English room that has not shipped yet.
 *
 * Each room owns a real route so no sidebar row is a dead click, and so the
 * URL exists before the content does — links, plans and shares survive the
 * gap. When a room goes live, replace its page.tsx outright rather than
 * threading content through here.
 */

export function roomMetadata(slug: string): Metadata {
  const room = getRoom(slug);
  if (!room) return {};
  return {
    title: `${room.title} — General English — Imora`,
    description: room.blurb,
  };
}

export default function RoomPage({ slug }: { slug: string }) {
  const room = getRoom(slug);
  if (!room) notFound();

  const Icon = room.icon;
  const others = ROOMS.filter((r) => r.slug !== room.slug);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main">
        <Link
          href="/general"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft size={13} weight="bold" /> General English
        </Link>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xsmall font-semibold uppercase tracking-widest text-muted">
              General English
            </span>
            <span className="tag uppercase tracking-wide">Soon</span>
          </div>
          <h1 className={`${PAGE_TITLE_CLASS} mt-0.5 flex items-center gap-2`}>
            <Icon size={22} weight="duotone" className={room.tint} />
            {room.title}
          </h1>
          <p className={PAGE_DESCRIPTION_CLASS}>{room.blurb}</p>
        </div>

        <section>
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            What lands here
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-3">
            {room.coming.map((line) => (
              <li key={line} className="pane p-5 text-xs leading-relaxed text-muted max-md:p-4">
                {line}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            Other rooms
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((other) => {
              const OtherIcon = other.icon;
              return (
                <Link
                  key={other.slug}
                  href={`/general/${other.slug}`}
                  className="pane pane-interactive group flex flex-col p-5 max-md:p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-lg bg-surface ${other.tint}`}>
                      <OtherIcon size={18} weight="duotone" />
                    </span>
                    {!other.live && <span className="tag ml-auto uppercase tracking-wide">Soon</span>}
                  </div>
                  <h3 className="mt-3 flex items-center gap-1.5 text-sm font-bold text-foreground">
                    {other.title}
                    <ArrowRight
                      size={12}
                      weight="bold"
                      className="text-muted transition-transform group-hover:translate-x-0.5"
                    />
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{other.blurb}</p>
                </Link>
              );
            })}
          </div>
        </section>
      </PageShell>
    </div>
  );
}
