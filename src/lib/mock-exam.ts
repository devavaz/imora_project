/**
 * Shared types + helpers for the simulated full-test ("Full Mock") flow.
 *
 * A mock run chains the four IELTS skills in the real exam order —
 * Listening → Reading → Writing → Speaking — inside a single client
 * orchestrator (`MockRunner`). Each existing exam shell accepts an optional
 * `mock: MockHooks` prop; when present it reports its band up via `onComplete`
 * instead of showing its own results dialog, and quits the whole run via
 * `onQuit` instead of returning to the hub.
 */

export type MockSkill = "Listening" | "Reading" | "Writing" | "Speaking";

export type MockStage = "listening" | "reading" | "writing" | "speaking";

/** Ordered stages of a full mock — the real single-sitting IELTS order. */
export const MOCK_STAGES: readonly MockStage[] = [
  "listening",
  "reading",
  "writing",
  "speaking",
] as const;

export const MOCK_STAGE_META: Record<
  MockStage,
  { skill: MockSkill; label: string; minutes: number }
> = {
  listening: { skill: "Listening", label: "Listening", minutes: 30 },
  reading: { skill: "Reading", label: "Reading", minutes: 60 },
  writing: { skill: "Writing", label: "Writing", minutes: 60 },
  speaking: { skill: "Speaking", label: "Speaking", minutes: 14 },
};

export interface MockStageResult {
  skill: MockSkill;
  /** IELTS band for the section (null when not gradable, e.g. skipped speaking). */
  band: number | null;
  /** Raw correct count for objective sections (Listening/Reading). */
  raw?: number;
  /** Denominator for the raw score. */
  total?: number;
}

/** Props handed to each exam shell when it runs inside a full mock. */
export interface MockHooks {
  /** 0-based index of this stage within the run. */
  index: number;
  /** Total number of stages in the run. */
  total: number;
  /** Called once when the stage is finished (submitted / graded / timed out). */
  onComplete: (result: MockStageResult) => void;
  /** Called when the user abandons the whole run from this stage. */
  onQuit: () => void;
}

/**
 * IELTS overall band = mean of the four skill bands rounded to the nearest 0.5
 * (a .25 average rounds up to .5, a .75 up to the next whole band). Sections
 * without a band (null) are excluded from the mean.
 */
export function overallBand(results: MockStageResult[]): number | null {
  const bands = results
    .map((r) => r.band)
    .filter((b): b is number => typeof b === "number");
  if (bands.length === 0) return null;
  const mean = bands.reduce((sum, b) => sum + b, 0) / bands.length;
  return Math.round(mean * 2) / 2;
}
