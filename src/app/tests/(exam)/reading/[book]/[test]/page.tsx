import { Suspense } from "react";
import { notFound } from "next/navigation";

import { getCambridgeTest } from "@/data/cambridge/queries";
import { forClientExam } from "@/lib/exam-client";
import { canAccessTestPack } from "@/lib/pro/server";
import { ProExamGate } from "@/components/ProExamGate";
import ExamLoading from "../../../loading";

import { ReadingExamFromQuery } from "./exam-from-query";

// Auth-aware freemium: paid packs call cookies() via canAccessTestPack.
// Must be force-dynamic — with `revalidate` (ISR) Next 16 throws
// DYNAMIC_SERVER_USAGE (500) when cookies() runs during static generation.
// We intentionally do NOT pre-render every test at build time: that forces a
// Firestore fetch per page (~600 pages), which is slow/flaky at build time and
// blows past Next's 60s static-generation timeout, failing the Vercel build.
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ book: string; test: string }>;
}

export default async function ReadingExamPage({ params }: Props) {
  const { book, test } = await params;
  const testNumber = Number(test);
  if (!Number.isFinite(testNumber) || testNumber < 1) notFound();

  // Gate first — locked packs never pay for a Firestore test fetch.
  const access = await canAccessTestPack(book, testNumber);
  if (!access.allowed) {
    return (
      <ProExamGate isFreeContent={false} skillLabel="Reading test">
        {null}
      </ProExamGate>
    );
  }

  const data = await getCambridgeTest(book, testNumber);
  if (!data || !Array.isArray(data.reading) || data.reading.length !== 3) notFound();

  return (
    <Suspense fallback={<ExamLoading />}>
      <ReadingExamFromQuery
        test={forClientExam(data)}
        isFreeContent={access.isFree}
      />
    </Suspense>
  );
}
