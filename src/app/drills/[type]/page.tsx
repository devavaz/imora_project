import { jsonLdString } from "@/lib/json-ld";
import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import {
  getDailyDrillsListPage,
  getListeningDrillsListPage,
  type DrillListPage,
} from "@/data/drills/list";
import { isDrillDifficulty } from "@/data/drills/types";

import { DrillTypeShell, type DrillTypeMeta } from "./drill-type-shell";
import { ogImages } from "@/lib/og";

export const dynamic = "force-dynamic";

interface DrillTypePageProps {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export function generateStaticParams() {
  const slugs = new Set(
    [...DRILL_TYPES, ...LISTENING_DRILL_TYPES].map((t) => t.slug),
  );
  return [...slugs].map((type) => ({ type }));
}

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export async function generateMetadata({
  params,
  searchParams,
}: DrillTypePageProps): Promise<Metadata> {
  const { type: slug } = await params;
  const sParams = await searchParams;
  const isListening = one(sParams?.skill) === "listening";

  const reading = isListening ? undefined : DRILL_TYPES.find((t) => t.slug === slug);
  const listening = LISTENING_DRILL_TYPES.find((t) => t.slug === slug);
  const matched = reading ?? listening;
  if (!matched) return { title: "Drills | Imora" };

  const skillLabel = reading ? "Reading" : "Listening";
  const title = `IELTS ${skillLabel}: ${matched.label} Drills`;
  const description = `Practise IELTS ${skillLabel} ${matched.label} questions with adaptive drills. Improve accuracy and speed for the real exam.`;
  const url = `https://imora.uz/drills/${slug}${reading ? "" : "?skill=listening"}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      images: ogImages, title: `${title} | Imora`, description, url },
  };
}

export default async function DrillTypePage({ params, searchParams }: DrillTypePageProps) {
  const { type: slug } = await params;
  const sParams = await searchParams;
  const isListening = one(sParams?.skill) === "listening";
  const page = Math.max(1, parseInt(one(sParams?.page) ?? "1", 10) || 1);
  const diffRaw = one(sParams?.diff) ?? one(sParams?.level);
  const difficulty = isDrillDifficulty(diffRaw) ? diffRaw : undefined;

  const readingMeta: DrillTypeMeta | null = isListening
    ? null
    : (DRILL_TYPES.find((t) => t.slug === slug) ?? null);
  const listeningMeta: DrillTypeMeta | null =
    LISTENING_DRILL_TYPES.find((t) => t.slug === slug) ?? null;
  if (!readingMeta && !listeningMeta) redirect("/drills");

  const PAGE_SIZE = 20;
  let initialList: DrillListPage;
  if (readingMeta) {
    initialList = await getDailyDrillsListPage(readingMeta.type, {
      page,
      pageSize: PAGE_SIZE,
      difficulty,
    });
  } else {
    initialList = await getListeningDrillsListPage(listeningMeta!.type, {
      page,
      pageSize: PAGE_SIZE,
      difficulty,
    });
  }

  const canonicalMeta = (readingMeta ?? listeningMeta)!;
  const skillLabel = readingMeta ? "Reading" : "Listening";
  const url = `https://imora.uz/drills/${slug}${readingMeta ? "" : "?skill=listening"}`;
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://imora.uz" },
      { "@type": "ListItem", position: 2, name: "Drills", item: "https://imora.uz/drills" },
      {
        "@type": "ListItem",
        position: 3,
        name: `${skillLabel}: ${canonicalMeta.label}`,
        item: url,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbSchema) }}
      />
      <Suspense fallback={<div className="min-h-screen bg-background" aria-busy="true" />}>
        <DrillTypeShell
          readingMeta={readingMeta}
          listeningMeta={listeningMeta}
          initialList={initialList}
          initialPage={page}
          initialDiff={difficulty ?? "all"}
        />
      </Suspense>
    </>
  );
}
