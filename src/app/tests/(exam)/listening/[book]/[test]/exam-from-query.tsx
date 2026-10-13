"use client";

import { useSearchParams } from "next/navigation";
import { ProExamGate } from "@/components/ProExamGate";
import { GatedExamContent } from "@/components/exam/GatedExamContent";
import { ExamReviewLoader } from "@/components/exam/ExamReviewLoader";
import { ListeningExam } from "../../listening-exam";
import type { CambridgeTest } from "@/data/cambridge/types";

// The page is statically generated per book/test; the optional ?part=N filter
// is read here on the client so it never forces the route dynamic.
// `?review=<attempt id>` (the link /progress hands out) is read the same way.
// `initialTest` is set for free packs only; a paid pack's content is fetched
// by `GatedExamContent` once `ProExamGate` lets the reader in.
export function ListeningExamFromQuery({
  bookId,
  testNumber,
  initialTest,
  isFreeContent,
}: {
  bookId: string;
  testNumber: number;
  initialTest: CambridgeTest | null;
  isFreeContent: boolean;
}) {
  const sp = useSearchParams();
  const n = Number(sp.get("part"));
  const restrictToSection =
    n === 1 || n === 2 || n === 3 || n === 4 ? (n as 1 | 2 | 3 | 4) : undefined;
  return (
    <ProExamGate isFreeContent={isFreeContent} skillLabel="Listening test">
      <GatedExamContent
        bookId={bookId}
        testNumber={testNumber}
        initialTest={initialTest}
        skillLabel="Listening test"
      >
        {(t) => (
          <ExamReviewLoader
            module="listening"
            bookId={bookId}
            testNumber={testNumber}
            restrictTo={restrictToSection}
          >
            {(review) => (
              <ListeningExam test={t} restrictToSection={restrictToSection} review={review} />
            )}
          </ExamReviewLoader>
        )}
      </GatedExamContent>
    </ProExamGate>
  );
}
