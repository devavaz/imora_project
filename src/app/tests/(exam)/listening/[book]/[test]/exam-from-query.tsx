"use client";

import { useSearchParams } from "next/navigation";
import { ListeningExam } from "../../listening-exam";
import type { CambridgeTest } from "@/data/cambridge/types";

// The page is statically generated per book/test; the optional ?part=N filter
// is read here on the client so it never forces the route dynamic.
export function ListeningExamFromQuery({ test }: { test: CambridgeTest }) {
  const sp = useSearchParams();
  const n = Number(sp.get("part"));
  const restrictToSection =
    n === 1 || n === 2 || n === 3 || n === 4 ? (n as 1 | 2 | 3 | 4) : undefined;
  return <ListeningExam test={test} restrictToSection={restrictToSection} />;
}
