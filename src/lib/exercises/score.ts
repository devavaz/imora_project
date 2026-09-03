/**
 * What a practice set is worth. Pure, zero imports — `@shared` rules again, so
 * the phone can pay the same bonus when it gets exercises.
 *
 * A lesson pays `XP_PER_LESSON` for being finished. The bonus is the only part
 * of the reward that is *earned by answering*, and it is deliberately small:
 * exercises are graded on the client, so a determined client can claim a
 * flawless run it did not have. Bounding the lie at ten XP, once per lesson,
 * forever, costs less than the alternative — grading server-side would mean
 * shipping the answer key nowhere near the reader, which is a different and
 * much larger feature. Same trade the drill rate in `session-xp.ts` makes.
 */

import { SELF_GRADED_KINDS, type ExerciseResult } from "./types";

/** Paid on top of the lesson when the whole set lands first try. */
export const PRACTICE_BONUS_XP = 10;

/**
 * Every *graded* exercise right on the first attempt, none revealed.
 *
 * An empty set is not flawless. A lesson with no practice must not collect a
 * practice bonus, and "vacuously true" is exactly how it would.
 *
 * Self-graded kinds are dropped first. A flashcard's result is the reader's own
 * "I knew it", and a bonus that a button can hand out stops meaning anything —
 * worse, it gives an honest reader a reason not to be. `validateSet` guarantees
 * at least one graded exercise in any set, so the filter cannot empty a real
 * one; a set that somehow held nothing but cards scores no bonus, which is the
 * right answer rather than a degenerate case.
 */
export function isFlawless(results: readonly ExerciseResult[]): boolean {
  const graded = results.filter((r) => !SELF_GRADED_KINDS.includes(r.kind));
  return graded.length > 0 && graded.every((r) => r.firstTry && !r.revealed);
}

/** Trailing run of first-try answers — what the bonus pill is showing. */
export function comboOf(results: readonly ExerciseResult[]): number {
  let combo = 0;
  for (const result of results) {
    if (result.firstTry && !result.revealed) combo += 1;
    else combo = 0;
  }
  return combo;
}

/** The bonus a set of results has actually earned. */
export function bonusFor(results: readonly ExerciseResult[]): number {
  return isFlawless(results) ? PRACTICE_BONUS_XP : 0;
}
