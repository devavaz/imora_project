/**
 * Daily streak advancement — pure logic shared by /api/profile/daily,
 * /api/sessions (via session-write) and the home reward card.
 *
 * `lastLoginDate` is always treated as a calendar day in the user's timezone
 * (YYYY-MM-DD). Legacy ISO timestamps and Firestore Timestamps are normalized
 * on read so we never compare a UTC date prefix against a local day.
 */

import { addCalendarDays, calendarDayDiff, localDateString } from "@/lib/local-day";
import {
  rewardForDay,
  rewardPhaseForStreak,
  type DailyRewardDef,
  type RewardPhase,
} from "@/lib/daily-rewards";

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
  /** Net change to apply to streakFreezes (negative when freezes rescued the streak). */
  freezeDelta: number;
  usedFreeze: boolean;
  /** How many freezes were spent to bridge the gap (0 when none were). */
  freezesUsed: number;
  /** Calendar days missed since the last earned day (0 when the chain is intact). */
  missedDays: number;
  streakBrokenReason: string | null;
};

/** Problems that must be solved in a day for it to count toward the streak. */
export const STREAK_MIN_PROBLEMS = 1;

/**
 * Longest gap a freeze bank may bridge. One freeze covers one missed day, and
 * the whole gap must be coverable — a single freeze must not rescue a month of
 * absence, which is what the old "any gap costs exactly one freeze" rule did.
 */
export const MAX_FREEZE_RESCUE_DAYS = 2;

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
 * counts once it is *earned* — either the practice bar (one problem) is met or
 * the daily reward is claimed. `todayGoalMet` carries that signal.
 *
 *   • Not earned yet → no writes, streak unchanged (it's only "pending").
 *   • Earned & last earned day was yesterday → extend the chain.
 *   • Earned & 1–2 days missed → freezes bridge the gap, one per missed day,
 *     and only if the bank covers all of it.
 *   • Anything longer, or an uncovered gap → reset to 1.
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

  const idle = (streak: number, alreadyTracked: boolean): StreakOutcome => ({
    alreadyTracked,
    streak,
    updates: {},
    freezeDelta: 0,
    usedFreeze: false,
    freezesUsed: 0,
    missedDays: 0,
    streakBrokenReason: null,
  });

  // Already counted today — idempotent across practice / login / claim.
  // A `lastLogin` in the *future* means the clock moved backwards (a timezone
  // change, most often), not a missed day: hold the streak rather than reset it.
  if (lastLogin && lastLogin >= today) {
    return idle(current, true);
  }

  // Today isn't earned yet (fewer than the daily bar, no claim). Don't advance
  // and don't reset — the streak is only realized once the day actually counts.
  if (!todayGoalMet) {
    return idle(current, false);
  }

  // Derive yesterday from the provided `today` so tests are deterministic and
  // we never mix wall-clock "now" with a caller-supplied day.
  const yday = addCalendarDays(today, -1);

  let newStreak: number;
  let freezeDelta = 0;
  let usedFreeze = false;
  let freezesUsed = 0;
  let missedDays = 0;
  let streakBrokenReason: string | null = null;

  if (lastLogin === yday) {
    // Earned yesterday too — extend the chain.
    newStreak = current + 1;
  } else if (lastLogin) {
    // A gap. `calendarDayDiff` is exact even across DST and month ends; fall
    // back to "one missed day" only if the stored value refuses to parse.
    const span = calendarDayDiff(lastLogin, today);
    missedDays = span == null ? 1 : Math.max(1, span - 1);
    const bank = data.streakFreezes || 0;

    if (missedDays <= MAX_FREEZE_RESCUE_DAYS && bank >= missedDays) {
      newStreak = current + 1;
      usedFreeze = true;
      freezesUsed = missedDays;
      freezeDelta = -missedDays;
    } else {
      newStreak = 1;
      streakBrokenReason =
        missedDays === 1 ? "missed a day" : `missed ${missedDays} days`;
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
    freezesUsed,
    missedDays,
    streakBrokenReason,
  };
}

// ─── Daily reward state ──────────────────────────────────────────────────────

/** Profile fields the reward card and the claim endpoint both read. */
export type ClaimData = StreakData & {
  /** Local day of the most recent claim (authoritative). */
  lastClaimDate?: unknown;
  /** Legacy rolling history of claimed days; kept capped, read as a fallback. */
  claimedRewards?: unknown;
};

export type DailyRewardState = {
  /** Stored streak — what the counter shows right now. */
  currentStreak: number;
  /**
   * Streak the user holds *once today is earned*. This — not `currentStreak` —
   * picks the reward, because before the practice bar is met the stored streak
   * is still yesterday's number and would preview a reward already collected.
   */
  claimableStreak: number;
  /** Today already counts toward the streak. */
  earnedToday: boolean;
  claimedToday: boolean;
  /** Day 1–28 of the reward cycle that today's claim pays out. */
  rewardDay: number;
  phase: RewardPhase;
  reward: DailyRewardDef;
  /** Activities still needed before the claim unlocks. */
  problemsRemaining: number;
  canClaim: boolean;
};

/** True when `lastClaimDate` (or the legacy array) records a claim for `today`. */
export function hasClaimedOn(
  data: ClaimData,
  timeZone: string,
  today: string,
): boolean {
  if (normalizeLoginDay(data.lastClaimDate, timeZone) === today) return true;
  const legacy = data.claimedRewards;
  if (!Array.isArray(legacy)) return false;
  return legacy.some((d) => normalizeLoginDay(d, timeZone) === today);
}

/**
 * The single source of truth for the daily-reward card: the server returns it
 * from GET /api/profile/daily and grants exactly this reward on claim, and the
 * home client renders from it. Deriving it in two places is how the UI ended up
 * promising day N's reward while the API paid out day N+1's.
 */
export function dailyRewardState(
  data: ClaimData,
  timeZone: string,
  today: string,
  problemsSolved: number,
): DailyRewardState {
  const currentStreak = data.streak || 0;
  const projected = computeStreakAdvance(data, timeZone, today, true);
  const claimableStreak = Math.max(1, projected.streak);
  const earnedToday =
    projected.alreadyTracked ||
    normalizeLoginDay(data.lastLoginDate, timeZone) === today;
  const claimedToday = hasClaimedOn(data, timeZone, today);
  const phase = rewardPhaseForStreak(claimableStreak);
  const problemsRemaining = Math.max(0, STREAK_MIN_PROBLEMS - (problemsSolved || 0));

  return {
    currentStreak,
    claimableStreak,
    earnedToday,
    claimedToday,
    rewardDay: phase.rewardDay,
    phase,
    reward: rewardForDay(phase.rewardDay),
    problemsRemaining,
    canClaim: !claimedToday && problemsRemaining === 0,
  };
}

/**
 * Day index for the progressive daily-reward track (1–28, then cycles).
 * Prefer `rewardPhaseForStreak` from `@/lib/daily-rewards` when you need length + label.
 */
export { rewardDayOfCycle, rewardPhaseForStreak } from "@/lib/daily-rewards";
