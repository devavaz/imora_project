"use client";

import { useSearchParams } from "next/navigation";
import { ProExamGate } from "@/components/ProExamGate";
import { GatedExamContent } from "@/components/exam/GatedExamContent";
import { WritingExam } from "../../writing-exam";
import type { CambridgeTest } from "@/data/cambridge/types";

// The page is statically generated per book/test; the optional ?part=N filter
// is read here on the client so it never forces the route dynamic.
// `initialTest` is set for free packs only; a paid pack's content is fetched
// by `GatedExamContent` once `ProExamGate` lets the reader in.
export function WritingExamFromQuery({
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
  const restrictToTask = n === 1 || n === 2 ? (n as 1 | 2) : undefined;
  return (
    <ProExamGate isFreeContent={isFreeContent} skillLabel="Writing test">
      <GatedExamContent
        bookId={bookId}
        testNumber={testNumber}
        initialTest={initialTest}
        skillLabel="Writing test"
      >
        {(t) => <WritingExam test={t} restrictToTask={restrictToTask} />}
      </GatedExamContent>
    </ProExamGate>
  );
}
