"use client";

import { ProExamGate } from "@/components/ProExamGate";
import { GatedExamContent } from "@/components/exam/GatedExamContent";
import type { CambridgeTest } from "@/data/cambridge/types";

import { MockRunner } from "./mock-runner";

// Client half of the static mock page: `initialTest` is set for free packs
// only; a paid pack's content is fetched by `GatedExamContent` once
// `ProExamGate` lets the reader in (see ../../../static-exam.ts).
export function GatedMockRunner({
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
  return (
    <ProExamGate isFreeContent={isFreeContent} skillLabel="Full mock test">
      <GatedExamContent
        bookId={bookId}
        testNumber={testNumber}
        initialTest={initialTest}
        skillLabel="Full mock test"
      >
        {(t) => <MockRunner test={t} />}
      </GatedExamContent>
    </ProExamGate>
  );
}
