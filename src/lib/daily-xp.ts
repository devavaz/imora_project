/**
 * "XP this week" — one local-calendar-day XP counter, and the math that reads
 * a week of them.
 *
 * The dashboard used to derive that figure by summing `xp_earned` over the
 * `aggregates/recent` session fingerprints newer than `Date.now() - 7 days`.
 * That had three faults, and the first was the one learners noticed:
 *
 *  1. **It saw only practice.** Lessons pay `XP_PER_LESSON` through
 *     `lib/lessons/award.ts` and the streak claim pays through
 *     `api/profile/daily`; neither writes a `practice_sessions` row, so a week
 *     of reading lessons moved the XP pill and left the weekly bar at zero.
 *     Making a lesson write a session row would have been the other fix, and a
 *     worse one — the fingerprints also feed skill bands, practice accuracy and
 *     the attempts feed, all of which mean *graded* work.
 *  2. **It truncated at 50.** `RECENT_SESSIONS_LIMIT` caps the fingerprint
 *     list, so the most active learners — the ones nearest their goal — had
 *     their oldest sessions silently dropped from the sum.
 *  3. **It was not a week.** A rolling 168 hours next to a card labelled "this
 *     week", while the study graph beside it used local calendar days.
 *
 * The counter lives on the `dailyActivity` row the dashboard already reads a
 * week of (one primary-key lookup per day, no new round trip), keyed by the
 * learner's local day like everything else on that row.
 */

import { FieldValue } from "@/lib/db/field-value";

/** Field on `profiles/{uid}/dailyActivity/{localDay}` holding that day's XP. */
export const DAY_XP_FIELD = "xpEarned";

/**
 * The patch every XP write path folds into today's activity row. Increment,
 * not assignment: two sessions and a lesson can land on one day, and a
 * concurrent claim must not clobber either.
 */
export function dayXpIncrement(xp: number): Record<string, unknown> {
  return { [DAY_XP_FIELD]: FieldValue.increment(Math.max(0, Math.round(xp))) };
}

function readCounter(row: Record<string, unknown> | undefined): number {
  const n = Number(row?.[DAY_XP_FIELD]);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * One day's XP.
 *
 * `sessionXp` — that day's practice XP re-derived from the session
 * fingerprints — is a floor, not a second source. Rows written before this
 * counter existed carry no `xpEarned` at all, and the row for the day of the
 * deploy carries only the part of it that came after; taking the larger of the
 * two keeps those days honest instead of reporting a cliff, and every day
 * written since is the counter (which is the only one of the pair that knows
 * about lessons and claims). The floor stops mattering on its own after a week.
 */
export function xpForDay(
  row: Record<string, unknown> | undefined,
  sessionXp: number,
): number {
  return Math.max(readCounter(row), Math.max(0, Math.round(sessionXp)) || 0);
}

/** Sum `xpForDay` over the given local days (the dashboard's seven). */
export function weeklyXp(
  days: readonly string[],
  rows: ReadonlyMap<string, Record<string, unknown>>,
  sessionXpByDay: Readonly<Record<string, number>>,
): number {
  let total = 0;
  for (const day of days) {
    total += xpForDay(rows.get(day), sessionXpByDay[day] ?? 0);
  }
  return total;
}
