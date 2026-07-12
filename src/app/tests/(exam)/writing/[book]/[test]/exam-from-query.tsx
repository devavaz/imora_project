"use client";

import { useSearchParams } from "next/navigation";
import { ProExamGate } from "@/components/ProExamGate";
import { WritingExam } from "../../writing-exam";
import type { CambridgeTest } from "@/data/cambridge/types";

// The page is statically generated per book/test; the optional ?part=N filter
// is read here on the client so it never forces the route dynamic.
export function WritingExamFromQuery({
  test,
  isFreeContent,
}: {
  test: CambridgeTest;
  isFreeContent: boolean;
}) {
  const sp = useSearchParams();
  const n = Number(sp.get("part"));
  const restrictToTask = n === 1 || n === 2 ? (n as 1 | 2) : undefined;
  return (
    <ProExamGate isFreeContent={isFreeContent} skillLabel="Writing test">
      <WritingExam test={test} restrictToTask={restrictToTask} />
    </ProExamGate>
  );
}
