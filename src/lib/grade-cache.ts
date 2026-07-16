/**
 * Durable grade cache helpers (hash + merge rules). Pure / light I/O types only.
 * Actual Firestore reads live in the grade API route.
 */

import { createHash } from "crypto";
import type { GradeInput, GradeResult } from "@/lib/grade";

export function gradeCacheKey(input: {
  module: string;
  taskType?: string;
  prompt?: string;
  text: string;
}): string {
  return createHash("sha256")
    .update(
      `${input.module}|${input.taskType ?? ""}|${input.prompt ?? ""}|${input.text}`,
    )
    .digest("hex");
}

export function gradeInputFromBody(body: {
  module: "writing" | "speaking";
  taskType?: string;
  prompt?: string;
  text: string;
}): GradeInput {
  // Cap inputs so one essay can't burn a huge context window.
  const maxText = body.module === "writing" ? 6000 : 4000;
  return {
    module: body.module,
    taskType:
      typeof body.taskType === "string" ? body.taskType.slice(0, 120) : undefined,
    prompt:
      typeof body.prompt === "string" ? body.prompt.slice(0, 2000) : undefined,
    text: body.text.slice(0, maxText),
  };
}

export function isValidGradeResult(v: unknown): v is GradeResult {
  if (!v || typeof v !== "object") return false;
  const g = v as Record<string, unknown>;
  return (
    typeof g.band === "number" &&
    typeof g.summary === "string" &&
    Array.isArray(g.criteria) &&
    Array.isArray(g.improvements)
  );
}

/** 7-day durable cache window (ms). */
export const GRADE_DURABLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
