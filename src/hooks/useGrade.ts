"use client";

import { useCallback, useState } from "react";
import type { GradeResult, GradeInput } from "@/lib/grade";

export type GradeStatus = "idle" | "loading" | "done" | "error";

export function useGrade() {
  const [status, setStatus] = useState<GradeStatus>("idle");
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (body: GradeInput): Promise<GradeResult | null> => {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Grading failed");
      setGrade(json.grade as GradeResult);
      setStatus("done");
      return json.grade as GradeResult;
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
      return null;
    }
  }, []);

  return { status, grade, error, run };
}
