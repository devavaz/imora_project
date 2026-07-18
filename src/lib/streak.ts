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
 * Compute the next streak state for a login/claim on `today` (YYYY-MM-DD local).
 * `lastActiveDayMet` is whether the previous tracked day met the practice bar
 * (e.g. ≥3 problems). Callers load that from dailyActivity.
 */
export function computeStreakAdvance(
  data: StreakData,
  timeZone: string,
  today: string,
  lastActiveDayMet: boolean,
): StreakOutcome {
  const lastLogin = normalizeLoginDay(data.lastLoginDate, timeZone);

  if (lastLogin === today) {
    return {
      alreadyTracked: true,
      streak: data.streak || 0,
      updates: {},
      freezeDelta: 0,
      usedFreeze: false,
      streakBrokenReason: null,
    };
  }

  // Derive yesterday from the provided `today` so tests are deterministic and
  // we never mix wall-clock "now" with a caller-supplied day.
  const yday = addCalendarDays(today, -1);

  let newStreak = data.streak || 0;
  let freezeDelta = 0;
  let usedFreeze = false;
  let streakBrokenReason: string | null = null;

  if (lastLogin === yday && lastActiveDayMet) {
    newStreak += 1;
  } else if (lastLogin === yday && !lastActiveDayMet) {
    if ((data.streakFreezes || 0) > 0) {
      newStreak += 1;
      usedFreeze = true;
      freezeDelta = -1;
    } else {
      newStreak = 1;
      streakBrokenReason = "fewer than 3 problems solved";
    }
  } else if (lastLogin && lastLogin < yday && (data.streakFreezes || 0) > 0) {
    // Missed ≥1 day but freeze available — keep chain alive for one miss.
    newStreak += 1;
    usedFreeze = true;
    freezeDelta = -1;
  } else {
    newStreak = 1;
    if (lastLogin && lastLogin < yday) streakBrokenReason = "missed a day";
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
