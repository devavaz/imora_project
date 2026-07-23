import { Suspense } from "react";
import { notFound } from "next/navigation";

import { getCambridgeTest } from "@/data/cambridge/queries";
import { forClientExam } from "@/lib/exam-client";
import { canAccessTestPack } from "@/lib/pro/server";
import { ProExamGate } from "@/components/ProExamGate";
import ExamLoading from "../../../loading";

import { MockRunner } from "./mock-runner";

// Auth-aware freemium (calls cookies() via canAccessTestPack) → force-dynamic,
// same rationale as the per-skill exam pages.
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ book: string; test: string }>;
}

export default async function MockExamPage({ params }: Props) {
  const { book, test } = await params;
  const testNumber = Number(test);
  if (!Number.isFinite(testNumber) || testNumber < 1) notFound();

  // Gate first — locked packs never pay for a Firestore test fetch.
  const access = await canAccessTestPack(book, testNumber);
  if (!access.allowed) {
    return (
      <ProExamGate isFreeContent={false} skillLabel="Full mock test">
        {null}
      </ProExamGate>
    );
  }

  const data = await getCambridgeTest(book, testNumber);
  // A full mock needs the three timed sections. Speaking runs from the shared
  // cue-card bank, so it isn't required in the test doc.
  if (
    !data ||
    !Array.isArray(data.listening) ||
    data.listening.length !== 4 ||
    !Array.isArray(data.reading) ||
    data.reading.length !== 3 ||
    !Array.isArray(data.writing) ||
    data.writing.length !== 2
  ) {
    notFound();
  }

  return (
    <Suspense fallback={<ExamLoading />}>
      <ProExamGate isFreeContent={access.isFree} skillLabel="Full mock test">
        <MockRunner test={forClientExam(data)} />
      </ProExamGate>
    </Suspense>
  );
}
