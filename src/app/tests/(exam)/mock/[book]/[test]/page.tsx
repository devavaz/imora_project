import { Suspense } from "react";

import ExamLoading from "../../../loading";
import { hasListeningPaper, hasWritingPaper, loadStaticExam } from "../../../static-exam";

import { GatedMockRunner } from "./gated-mock-runner";

// Statically generated per book/test, same as the per-skill exam pages — see
// static-exam.ts. Never read cookies() in this page.
//
// ISR, paths at runtime: nothing is prerendered at build (a test read touches
// Neon for image overrides, and CI builds have no database), each book/test is
// rendered on its first visit and then served from cache, regenerated in the
// background at most hourly.
export const revalidate = 3600;
export async function generateStaticParams() {
  return [];
}

interface Props {
  params: Promise<{ book: string; test: string }>;
}

export default async function MockExamPage({ params }: Props) {
  const { book, test } = await params;
  // A full mock needs the three timed sections. Speaking runs from the shared
  // cue-card bank, so it isn't required in the test doc.
  const { testNumber, isFree, initialTest } = await loadStaticExam(
    book,
    test,
    (data) =>
      hasListeningPaper(data) &&
      data.listening.every((section) => !!section?.audioUrl) &&
      Array.isArray(data.reading) &&
      data.reading.length === 3 &&
      hasWritingPaper(data),
  );

  return (
    <Suspense fallback={<ExamLoading />}>
      <GatedMockRunner
        bookId={book}
        testNumber={testNumber}
        initialTest={initialTest}
        isFreeContent={isFree}
      />
    </Suspense>
  );
}
