"use client";

import { ExamReviewLoader } from "@/components/exam/ExamReviewLoader";
import { ReadingExam } from "@/app/tests/(exam)/reading/reading-exam";
import type { CambridgeTest } from "@/data/cambridge/types";

// The page is cached per mini test; `?review=<attempt id>` is read here on the
// client so reopening an attempt from /progress never forces the route dynamic.
export function MiniReadingExam({ test, testLabel }: { test: CambridgeTest; testLabel: string }) {
  return (
    <ExamReviewLoader module="reading" bookId={test.bookId} testNumber={test.testNumber} restrictTo={1}>
      {(review) => (
        <ReadingExam
          test={test}
          restrictToPart={1}
          exitHref="/mini-tests"
          testLabel={testLabel}
          review={review}
        />
      )}
    </ExamReviewLoader>
  );
}
