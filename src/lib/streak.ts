/**
 * Daily streak advancement — pure logic shared by /api/profile/daily.
 *
 * `lastLoginDate` is always treated as a calendar day in the user's timezone
 * (YYYY-MM-DD). Legacy ISO timestamps and Firestore Timestamps are normalized
 * on read so we never compare a UTC date prefix against a local day.
 */

import { addCalendarDays, localDateString } from "@/lib/local-day";

export type StreakData = {
  streak?: number;
  longest_streak?: number;
  streakFreezes?: number;
  lastLoginDate?: unknown;
};

export type StreakOutcome = {
  /** Streak was already advanced for `today` — no writes needed. */
  alreadyTracked: boolean;
  streak: number;
  /** Profile fields to write (streak/longest_streak/lastLoginDate); excludes freezes. */
  updates: Record<string, unknown>;
  /** Net change to apply to streakFreezes (−1 when a freeze rescued the streak). */
  freezeDelta: number;
  usedFreeze: boolean;
  streakBrokenReason: string | null;
};

/** Problems that must be solved in a day for it to count toward the streak. */
export const STREAK_MIN_PROBLEMS = 3;

/**
 * Normalize any stored lastLoginDate into YYYY-MM-DD in `timeZone`.
 * Handles: "YYYY-MM-DD", ISO strings, Date, Firestore Timestamp-like objects.
 */
export function normalizeLoginDay(
  value: unknown,
  timeZone: string,
): string | null {
  if (value == null || value === "") return null;

  // Firestore Timestamp (admin SDK or client)
  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate: unknown }).toDate === "function"
  ) {
    try {
      return localDateString(timeZone, (value as { toDate: () => Date }).toDate());
    } catch {
      return null;
    }
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return localDateString(timeZone, value);
  }

  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // ISO datetime → calendar day in profile TZ (NOT UTC slice)
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return null;
    return localDateString(timeZone, d);
  }

  // Unknown string — best-effort first 10 chars if it looks like a date
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return null;
}

/**
 * Compute the next streak state for `today` (YYYY-MM-DD local).
 *
 * The streak is driven by **today's** activity, not yesterday's: a day only
 * counts once it is *earned* — either the practice bar (≥3 problems) is met or
 * the daily reward is claimed. `todayGoalMet` carries that signal.
 *
 *   • Not earned yet → no writes, streak unchanged (it's only "pending").
 *   • Earned & last earned day was yesterday → extend the chain.
 *   • Earned & a day was missed → reset to 1 (a freeze rescues one gap).
 *
 * `lastLoginDate` stores the last *earned* day, so it doubles as the
 * once-per-day idempotency guard across the practice / login / claim paths.
 */
export function computeStreakAdvance(
  data: StreakData,
  timeZone: string,
  today: string,
  todayGoalMet: boolean,
): StreakOutcome {
  const lastLogin = normalizeLoginDay(data.lastLoginDate, timeZone);
  const current = data.streak || 0;

  // Already counted today — idempotent across practice / login / claim.
  if (lastLogin === today) {
    return {
      alreadyTracked: true,
      streak: current,
      updates: {},
      freezeDelta: 0,
      usedFreeze: false,
      streakBrokenReason: null,
    };
  }

  // Today isn't earned yet (fewer than the daily bar, no claim). Don't advance
  // and don't reset — the streak is only realized once the day actually counts.
  if (!todayGoalMet) {
    return {
      alreadyTracked: false,
      streak: current,
      updates: {},
      freezeDelta: 0,
      usedFreeze: false,
      streakBrokenReason: null,
    };
  }

  // Derive yesterday from the provided `today` so tests are deterministic and
  // we never mix wall-clock "now" with a caller-supplied day.
  const yday = addCalendarDays(today, -1);

  let newStreak: number;
  let freezeDelta = 0;
  let usedFreeze = false;
  let streakBrokenReason: string | null = null;

  if (lastLogin === yday) {
    // Earned yesterday too — extend the chain.
    newStreak = current + 1;
  } else if (lastLogin && lastLogin < yday) {
    // Missed ≥1 earned day. A freeze rescues a single gap; otherwise restart.
    if ((data.streakFreezes || 0) > 0) {
      newStreak = current + 1;
      usedFreeze = true;
      freezeDelta = -1;
    } else {
      newStreak = 1;
      streakBrokenReason = "missed a day";
    }
  } else {
    // First earned day ever (no prior lastLoginDate).
    newStreak = 1;
  }

  return {
    alreadyTracked: false,
    streak: newStreak,
    updates: {
      streak: newStreak,
      longest_streak: Math.max(newStreak, data.longest_streak || 0),
      // Store calendar day (local YYYY-MM-DD), never a UTC ISO timestamp.
      lastLoginDate: today,
    },
    freezeDelta,
    usedFreeze,
    streakBrokenReason,
  };
}

/**
 * Day index for the progressive daily-reward track (1–28, then cycles).
 * Prefer `rewardPhaseForStreak` from `@/lib/daily-rewards` when you need length + label.
 */
export { rewardDayOfCycle, rewardPhaseForStreak } from "@/lib/daily-rewards";
