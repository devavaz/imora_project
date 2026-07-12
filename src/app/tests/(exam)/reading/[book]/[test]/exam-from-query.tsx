"use client";

import { useSearchParams } from "next/navigation";
import { ProExamGate } from "@/components/ProExamGate";
import { ReadingExam } from "../../reading-exam";
import type { CambridgeTest } from "@/data/cambridge/types";

// The page is statically generated per book/test; the optional ?part=N filter
// is read here on the client so it never forces the route dynamic.
export function ReadingExamFromQuery({
  test,
  isFreeContent,
}: {
  test: CambridgeTest;
  isFreeContent: boolean;
}) {
  const sp = useSearchParams();
  const n = Number(sp.get("part"));
  const restrictToPart = n === 1 || n === 2 || n === 3 ? (n as 1 | 2 | 3) : undefined;
  return (
    <ProExamGate isFreeContent={isFreeContent} skillLabel="Reading test">
      <ReadingExam test={test} restrictToPart={restrictToPart} />
    </ProExamGate>
  );
}
