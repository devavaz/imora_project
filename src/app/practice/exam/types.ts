/* Exam shell domain types & config — IELTS-faithful full-length test. */

import type { Question } from "../questions/data";

/** A question as stored in Firestore `practice_questions` for a full test. */
export interface ExamQuestion extends Question {
  testId: string;
  module: number;
}

/**
 * The two objectively-scored IELTS sections delivered in this exam shell.
 * (Writing & Speaking are rubric-scored and live outside the question flow.)
 * The keys are kept as `rw`/`math` so the wider exam shell wiring is untouched;
 * `rw` carries Listening, `math` carries Reading.
 */
export type SectionKey = "rw" | "math";

/** Listening then Reading, each delivered as two parts. */
export const MODULE_ORDER: { section: SectionKey; module: 1 | 2 }[] = [
  { section: "rw", module: 1 },
  { section: "rw", module: 2 },
  { section: "math", module: 1 },
  { section: "math", module: 2 },
];

/** Approximate IELTS section lengths (seconds). */
export const MODULE_SECONDS: Record<SectionKey, number> = {
  rw: 30 * 60,
  math: 30 * 60,
};

export const BREAK_SECONDS = 10 * 60;

/** Short timers for `?dev=1` so the flow can be exercised quickly. */
export const DEV_MODULE_SECONDS: Record<SectionKey, number> = {
  rw: 60,
  math: 60,
};
export const DEV_BREAK_SECONDS = 20;

export const SECTION_LABEL: Record<SectionKey, string> = {
  rw: "Listening",
  math: "Reading",
};

/** Where a section sits in the test (Section 1 = Listening, Section 2 = Reading). */
export const SECTION_NUMBER: Record<SectionKey, number> = {
  rw: 1,
  math: 2,
};

export const RW_TOPICS = ["English Reading", "Writing"] as const;

/** Grouped question bank for one test. */
export interface ExamBank {
  rw: { 1: ExamQuestion[]; 2: ExamQuestion[] };
  math: { 1: ExamQuestion[]; 2: ExamQuestion[] };
}

/** The current position in the exam flow. */
export type Stage =
  | { kind: "intro" }
  | { kind: "module"; section: SectionKey; module: 1 | 2 }
  | { kind: "review"; section: SectionKey; module: 1 | 2 }
  | { kind: "break" }
  | { kind: "report" };

/**
 * Split a Reading & Writing question into the stimulus (passage, left pane)
 * and the prompt sentence (right pane). The seed format separates them with a
 * blank line; the final block is the actual question. Returns an empty
 * stimulus for questions that are a single block (rendered single-column).
 */
export function splitRW(questionText: string): { stimulus: string; prompt: string } {
  const blocks = questionText.split("\n\n").map((b) => b.trim()).filter(Boolean);
  if (blocks.length <= 1) return { stimulus: "", prompt: questionText.trim() };
  return {
    stimulus: blocks.slice(0, -1).join("\n\n"),
    prompt: blocks[blocks.length - 1],
  };
}

/** Resolve module length given dev override. */
export function moduleLength(section: SectionKey, dev: boolean): number {
  return dev ? DEV_MODULE_SECONDS[section] : MODULE_SECONDS[section];
}

export function breakLength(dev: boolean): number {
  return dev ? DEV_BREAK_SECONDS : BREAK_SECONDS;
}

/**
 * Round a raw band to the nearest 0.5 (IELTS reporting convention).
 * Clamps to the valid 0–9 range.
 */
export function roundBand(band: number): number {
  const clamped = Math.max(0, Math.min(9, band));
  return Math.round(clamped * 2) / 2;
}

/**
 * Convert a raw correct count (out of 40) to an IELTS band for the Listening
 * and Reading sections. This is a reasonable, monotonic approximation of the
 * published band tables — directional, not an official conversion.
 *
 * The bank may ship fewer than 40 questions per section, so the raw count is
 * first scaled to a notional /40 before mapping.
 */
export function rawToBand(correct: number, total: number): number {
  if (total <= 0) return 0;
  const scaled = Math.round((Math.max(0, Math.min(total, correct)) / total) * 40);
  // [minCorrect, band] pairs, highest first.
  const table: [number, number][] = [
    [39, 9.0],
    [37, 8.5],
    [35, 8.0],
    [32, 7.5],
    [30, 7.0],
    [26, 6.5],
    [23, 6.0],
    [18, 5.5],
    [16, 5.0],
    [13, 4.5],
    [10, 4.0],
    [8, 3.5],
    [6, 3.0],
    [4, 2.5],
    [3, 2.0],
    [2, 1.5],
    [1, 1.0],
  ];
  for (const [min, band] of table) {
    if (scaled >= min) return band;
  }
  return 0;
}

/**
 * Overall IELTS band: the mean of the four section bands, rounded to the
 * nearest 0.5 (e.g. 6.25 → 6.5, 6.125 → 6.0).
 */
export function overallBand(bands: number[]): number {
  const valid = bands.filter((b) => typeof b === "number");
  if (valid.length === 0) return 0;
  const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
  return roundBand(avg);
}

/** Format a band for display, always showing one decimal place (e.g. "6.0"). */
export function formatBand(band: number): string {
  return band.toFixed(1);
}

/**
 * Adaptive routing remnant from the legacy exam shell: flag a stronger first
 * module performer so the second part could serve a harder form. With a single
 * part-2 form in the bank we only record the decision.
 */
export function routeDecision(correct: number, total: number): "upper" | "lower" {
  return total > 0 && correct / total >= 0.6 ? "upper" : "lower";
}
