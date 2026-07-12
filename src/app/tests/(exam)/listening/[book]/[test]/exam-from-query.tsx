"use client";

import { useSearchParams } from "next/navigation";
import { ProExamGate } from "@/components/ProExamGate";
import { ListeningExam } from "../../listening-exam";
import type { CambridgeTest } from "@/data/cambridge/types";

// The page is statically generated per book/test; the optional ?part=N filter
// is read here on the client so it never forces the route dynamic.
export function ListeningExamFromQuery({
  test,
  isFreeContent,
}: {
  test: CambridgeTest;
  isFreeContent: boolean;
}) {
  const sp = useSearchParams();
  const n = Number(sp.get("part"));
  const restrictToSection =
    n === 1 || n === 2 || n === 3 || n === 4 ? (n as 1 | 2 | 3 | 4) : undefined;
  return (
    <ProExamGate isFreeContent={isFreeContent} skillLabel="Listening test">
      <ListeningExam test={test} restrictToSection={restrictToSection} />
    </ProExamGate>
  );
}
