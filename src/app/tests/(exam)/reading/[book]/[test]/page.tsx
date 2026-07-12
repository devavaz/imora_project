import { Suspense } from "react";
import { notFound } from "next/navigation";

import { getCambridgeTest } from "@/data/cambridge/queries";
import { forClientExam } from "@/lib/exam-client";
import { canAccessTestPack } from "@/lib/pro/server";
import { ProExamGate } from "@/components/ProExamGate";

import { ReadingExamFromQuery } from "./exam-from-query";

// Auth-aware freemium: paid packs call cookies() via canAccessTestPack and
// render dynamically anyway. Rendered on-demand (ISR) — the first request for a
// pack renders and caches for `revalidate` seconds. We intentionally do NOT
// pre-render every test at build time: that forces a Firestore fetch per page
// (~600 pages), which is slow/flaky at build time and blows past Next's 60s
// static-generation timeout, failing the Vercel build.
export const revalidate = 3600;

export function generateStaticParams() {
  return [];
}

interface Props {
  params: Promise<{ book: string; test: string }>;
}

export default async function ReadingExamPage({ params }: Props) {
  const { book, test } = await params;
  const testNumber = Number(test);
  if (!Number.isFinite(testNumber) || testNumber < 1) notFound();

  const data = await getCambridgeTest(book, testNumber);
  if (!data || !Array.isArray(data.reading) || data.reading.length !== 3) notFound();

  const access = await canAccessTestPack(book, testNumber);

  // Never ship passages / questions for locked packs.
  if (!access.allowed) {
    return (
      <ProExamGate isFreeContent={false} skillLabel="Reading test">
        {null}
      </ProExamGate>
    );
  }

  return (
    <Suspense fallback={null}>
      <ReadingExamFromQuery
        test={forClientExam(data)}
        isFreeContent={access.isFree}
      />
    </Suspense>
  );
}
