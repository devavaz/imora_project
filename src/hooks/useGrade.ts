"use client";

import { useCallback, useRef, useState } from "react";
import type { GradeResult, GradeInput } from "@/lib/grade";
import { track } from "@/lib/analytics/client";
import { readJson } from "@/lib/net/retry-post";

/** What the reader is told when the grader could not be reached or timed out. */
export const GRADE_FAILED = "Grading didn't finish. Check your connection and try again.";

export type GradeStatus = "idle" | "loading" | "done" | "error";

/**
 * What `run` resolves to.
 *
 * The mock flag rides on the return value rather than only on state because
 * the caller reads it in the same tick it awaits the call, and `mock` state
 * set during that await is still the previous render's value in that closure.
 * Whether a grade counts towards the reader's progress is decided there, and
 * deciding it off a stale boolean would file a sample band as a real one.
 */
type GradeOutcome = { grade: GradeResult; mock: boolean };

export function useGrade() {
  const [status, setStatus] = useState<GradeStatus>("idle");
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // True when the refusal was the free tier meeting a Pro-only feature, so the
  // UI can show the offer instead of an "it broke, try again" card.
  const [proOnly, setProOnly] = useState(false);
  // True when the server answered with the stand-in examiner because AI
  // grading is switched off (`GRADE_MOCK`). The panel labels the numbers as a
  // sample rather than a band — see `lib/grade-mock.ts`.
  const [mock, setMock] = useState(false);
  // Re-grading the same input must not cost another API call.
  const lastRef = useRef<{ key: string; grade: GradeResult; mock: boolean } | null>(null);
  const inFlight = useRef(false);

  const reset = useCallback(() => {
    inFlight.current = false;
    lastRef.current = null;
    setStatus("idle");
    setGrade(null);
    setError(null);
    setProOnly(false);
    setMock(false);
  }, []);

  const run = useCallback(async (body: GradeInput): Promise<GradeOutcome | null> => {
    if (inFlight.current) return null;
    const key = JSON.stringify(body);
    if (lastRef.current?.key === key) {
      setGrade(lastRef.current.grade);
      setMock(lastRef.current.mock);
      setStatus("done");
      return { grade: lastRef.current.grade, mock: lastRef.current.mock };
    }
    inFlight.current = true;
    setStatus("loading");
    setError(null);
    setProOnly(false);
    setMock(false);
    track("ai_grade_requested", { module: body.module ?? "writing" });
    try {
      const res = await fetch("/api/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      // `readJson`, not `res.json()`: a gateway timeout answers with an HTML
      // page, and the parse error would become the message the reader sees.
      const json = await readJson<{
        grade?: GradeResult;
        mock?: boolean;
        proOnly?: boolean;
        error?: string;
      }>(res);
      if (!res.ok || !json?.grade) {
        const proOnlyRefusal = json?.proOnly === true;
        setProOnly(proOnlyRefusal);
        if (proOnlyRefusal) {
          // The one event that says how often the new gate actually bites.
          track("ai_grade_blocked", { module: body.module ?? "writing" });
        }
        throw new Error(json?.error || GRADE_FAILED);
      }
      const isMock = json?.mock === true;
      lastRef.current = { key, grade: json.grade as GradeResult, mock: isMock };
      setMock(isMock);
      setGrade(json.grade as GradeResult);
      setStatus("done");
      return { grade: json.grade as GradeResult, mock: isMock };
    } catch (e) {
      // A rejected `fetch` carries the browser's own wording ("Failed to
      // fetch", "Load failed"), which explains nothing to the reader.
      setError(e instanceof TypeError ? GRADE_FAILED : (e as Error).message);
      setStatus("error");
      return null;
    } finally {
      inFlight.current = false;
    }
  }, []);

  return { status, grade, error, proOnly, mock, run, reset };
}
