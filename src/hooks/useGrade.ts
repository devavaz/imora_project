"use client";

import { useCallback, useRef, useState } from "react";
import type { GradeResult, GradeInput } from "@/lib/grade";
import { track } from "@/lib/analytics/client";

export type GradeStatus = "idle" | "loading" | "done" | "error";

export function useGrade() {
  const [status, setStatus] = useState<GradeStatus>("idle");
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // True when the refusal was the free tier meeting a Pro-only feature, so the
  // UI can show the offer instead of an "it broke, try again" card.
  const [proOnly, setProOnly] = useState(false);
  // Re-grading the same input must not cost another API call.
  const lastRef = useRef<{ key: string; grade: GradeResult } | null>(null);
  const inFlight = useRef(false);

  const reset = useCallback(() => {
    inFlight.current = false;
    lastRef.current = null;
    setStatus("idle");
    setGrade(null);
    setError(null);
    setProOnly(false);
  }, []);

  const run = useCallback(async (body: GradeInput): Promise<GradeResult | null> => {
    if (inFlight.current) return null;
    const key = JSON.stringify(body);
    if (lastRef.current?.key === key) {
      setGrade(lastRef.current.grade);
      setStatus("done");
      return lastRef.current.grade;
    }
    inFlight.current = true;
    setStatus("loading");
    setError(null);
    setProOnly(false);
    track("ai_grade_requested", { module: body.module ?? "writing" });
    try {
      const res = await fetch("/api/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        const proOnlyRefusal = json?.proOnly === true;
        setProOnly(proOnlyRefusal);
        if (proOnlyRefusal) {
          // The one event that says how often the new gate actually bites.
          track("ai_grade_blocked", { module: body.module ?? "writing" });
        }
        throw new Error(json.error || "Grading failed");
      }
      lastRef.current = { key, grade: json.grade as GradeResult };
      setGrade(json.grade as GradeResult);
      setStatus("done");
      return json.grade as GradeResult;
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
      return null;
    } finally {
      inFlight.current = false;
    }
  }, []);

  return { status, grade, error, proOnly, run, reset };
}
