import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import {
  DRILL_TYPES,
  LISTENING_DRILL_TYPES,
  getDailyDrillsByType,
  getListeningDrillsByType,
} from "@/data/drills/queries";
import type { Drill } from "@/data/drills/types";
import { forClientDrills } from "@/lib/drill-client";

import { DrillTypeShell, type DrillTypeMeta } from "./drill-type-shell";

export const dynamic = "force-dynamic";

interface DrillTypePageProps {
  params: Promise<{ type: string }>;
}

export function generateStaticParams() {
  const slugs = new Set(
    [...DRILL_TYPES, ...LISTENING_DRILL_TYPES].map((t) => t.slug),
  );
  return [...slugs].map((type) => ({ type }));
}

export async function generateMetadata({ params }: DrillTypePageProps): Promise<Metadata> {
  const { type: slug } = await params;
  const reading = DRILL_TYPES.find((t) => t.slug === slug);
  const listening = LISTENING_DRILL_TYPES.find((t) => t.slug === slug);
  const matched = reading ?? listening;
  if (!matched) return { title: "Drills | Get9" };

  const skillLabel = reading ? "Reading" : "Listening";
  const title = `IELTS ${skillLabel}: ${matched.label} Drills`;
  const description = `Practise IELTS ${skillLabel} ${matched.label} questions with adaptive drills. Improve accuracy and speed for the real exam.`;
  const url = `https://get9.uz/drills/${slug}${reading ? "" : "?skill=listening"}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: `${title} | Get9`, description, url },
  };
}

export default async function DrillTypePage({ params }: DrillTypePageProps) {
  const { type: slug } = await params;

  const readingMeta: DrillTypeMeta | null = DRILL_TYPES.find((t) => t.slug === slug) ?? null;
  const listeningMeta: DrillTypeMeta | null = LISTENING_DRILL_TYPES.find((t) => t.slug === slug) ?? null;
  if (!readingMeta && !listeningMeta) redirect("/drills");

  // Reading: daily AI-generated drills only — full Cambridge test passages are too long.
  // Strip answer keys before the browser (scored via POST /api/drills/submit).
  const filteredReadingDrills: Drill[] = readingMeta
    ? forClientDrills(await getDailyDrillsByType(readingMeta.type, { limit: 100 }))
    : [];

  // Listening: owned TTS drills; strip answers + transcripts until submit.
  const listeningDrillsRaw: Drill[] | null = listeningMeta
    ? await getListeningDrillsByType(listeningMeta.type, 100)
    : null;

  const listeningDrills = listeningDrillsRaw
    ? forClientDrills(
        listeningDrillsRaw.filter(
          (d) => d.difficulty || !d.source.startsWith("cambridge-"),
        ),
      )
    : null;

  const canonicalMeta = (readingMeta ?? listeningMeta)!;
  const skillLabel = readingMeta ? "Reading" : "Listening";
  const url = `https://get9.uz/drills/${slug}${readingMeta ? "" : "?skill=listening"}`;
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://get9.uz" },
      { "@type": "ListItem", position: 2, name: "Drills", item: "https://get9.uz/drills" },
      { "@type": "ListItem", position: 3, name: `${skillLabel}: ${canonicalMeta.label}`, item: url },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <Suspense fallback={null}>
        <DrillTypeShell
          allReadingDrills={filteredReadingDrills}
          readingMeta={readingMeta}
          listeningMeta={listeningMeta}
          listeningDrills={listeningDrills}
        />
      </Suspense>
    </>
  );
}
