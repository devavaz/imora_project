import { Suspense } from "react";

import ExamLoading from "../../../loading";
import { loadStaticExam } from "../../../static-exam";

import { WritingExamFromQuery } from "./exam-from-query";

// Statically generated per book/test — see static-exam.ts. The Pro gate no
// longer runs here: a free pack's page carries its content, a paid pack's page
// carries none and `GatedExamContent` fetches it from `/api/exams/content`
// behind the same server-side check. Never read cookies() in this page.
//
// The content is answer-stripped (`forClientExam`) like the other skills. This
// page used to hand the client the raw test, which put the reading and
// listening answer keys and transcripts for the same test in its payload.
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

export default async function WritingExamPage({ params }: Props) {
  const { book, test } = await params;
  const { testNumber, isFree, initialTest } = await loadStaticExam(
    book,
    test,
    (data) => Array.isArray(data.writing) && data.writing.length === 2,
  );

  return (
    <Suspense fallback={<ExamLoading />}>
      <WritingExamFromQuery
        bookId={book}
        testNumber={testNumber}
        initialTest={initialTest}
        isFreeContent={isFree}
      />
    </Suspense>
  );
}
