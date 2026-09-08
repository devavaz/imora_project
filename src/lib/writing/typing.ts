/**
 * What a typing speed costs on the paper.
 *
 * The computer-delivered test is typed: 150 words in 20 minutes and 250 in
 * 40, on a keyboard most candidates here have never written English on. A
 * words-per-minute figure means nothing to a candidate on its own, so
 * everything in this file ends by converting one into minutes of the paper —
 * which is the number that changes how they prepare.
 *
 * Pure. The marking of a typed copy is not here: that is the `typing`
 * exercise kind's own arithmetic, in `src/lib/exercises/typing.ts`.
 */

/** What the paper asks for, as published: word minimum and recommended time. */
export const TASK_PACE = {
  1: { words: 150, minutes: 20 },
  2: { words: 250, minutes: 40 },
} as const;

export interface Pace {
  /** Minutes of pure typing this speed needs for the task's word minimum. */
  minutes: number;
  /** The task's recommended allowance, for the sentence beside it. */
  allowance: number;
  /** Share of the allowance spent typing, 0-1 and uncapped above 1. */
  share: number;
}

/**
 * What this speed costs on the paper.
 *
 * Deliberately the word *minimum*, not a realistic essay length: a candidate
 * who writes 280 words spends more than this says, so the figure is a floor
 * and cannot flatter anyone.
 */
export function paceFor(wpm: number, task: 1 | 2): Pace | null {
  if (wpm <= 0) return null;
  const { words, minutes: allowance } = TASK_PACE[task];
  const minutes = words / wpm;
  return { minutes, allowance, share: minutes / allowance };
}

/** "12.5 min" / "48 sec" — a duration a reader can hold in their head. */
export function formatMinutes(minutes: number): string {
  if (minutes < 1) return `${Math.round(minutes * 60)} sec`;
  // The half minute is kept rather than rounded away: half of Task 1's twenty
  // is the difference between checking the report and not, and a figure that
  // rounds 12.5 to 13 throws away the only precision this number has.
  const rounded = Math.round(minutes * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} min`;
}

