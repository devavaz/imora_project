/**
 * Progressive daily-login reward track.
 *
 *   Streak 1–7  → Day n/7   (week 1)
 *   Streak 8–14 → Day n/14  (two-week track)
 *   Streak 15–28→ Day n/28  (four-week track)
 *   Streak 29+  → Day n/28  (repeats the 28-day cycle)
 *
 * Reward payloads are keyed by absolute day 1–28 (then cycle).
 *
 * The XP curve is **monotonic by week position**: the day-2 reward in week 3 is
 * never worth less than the day-2 reward in week 2, and each weekly milestone
 * beats the last (100 → 175 → 250 → 400). A track that pays less the longer you
 * hold it is an anti-incentive; the previous table regressed in week 3 (day 20
 * paid 55 against day 13's 60) and its day-21 "gift" was worth less than day 7's.
 * `daily-rewards.test.ts` locks the monotonicity in so an edit cannot re-break it.
 */

export type DailyRewardDef = {
  xp?: number;
  freeze?: boolean;
  /** Big milestone gift (day 7 / 14 / 21 / 28). */
  special?: boolean;
};

/** XP / freeze schedule for days 1–28 (cycles after 28). */
export const DAILY_REWARDS: Record<number, DailyRewardDef> = {
  // ── Week 1 (Day n/7) ────────────────────────────────────────────────────
  1: { xp: 10 },
  2: { xp: 15 },
  3: { xp: 20 },
  4: { xp: 25, freeze: true },
  5: { xp: 30 },
  6: { xp: 40 },
  7: { xp: 100, special: true },
  // ── Through day 14 (Day n/14) ───────────────────────────────────────────
  8: { xp: 30 },
  9: { xp: 35 },
  10: { xp: 40 },
  11: { xp: 45, freeze: true },
  12: { xp: 55 },
  13: { xp: 65 },
  14: { xp: 175, special: true },
  // ── Through day 28 (Day n/28) ───────────────────────────────────────────
  15: { xp: 45 },
  16: { xp: 50 },
  17: { xp: 55 },
  18: { xp: 60, freeze: true },
  19: { xp: 70 },
  20: { xp: 80 },
  21: { xp: 250, special: true },
  22: { xp: 60 },
  23: { xp: 65 },
  24: { xp: 70 },
  25: { xp: 75, freeze: true },
  26: { xp: 85 },
  27: { xp: 95 },
  28: { xp: 400, special: true },
};

/**
 * Freeze bank ceiling. Four freezes are handed out per 28-day cycle, so without
 * a cap a long-running account accumulates an unbounded pile and the streak
 * stops meaning anything. Past the cap the freeze day pays XP instead (see
 * `resolveReward`) rather than silently granting nothing.
 */
export const MAX_STREAK_FREEZES = 5;

/** XP paid in place of a freeze when the bank is already full. */
export const FREEZE_CONVERSION_XP = 40;

export type RewardPhaseLength = 7 | 14 | 28;

export type RewardPhase = {
  /** Track length shown in the UI (7, 14, or 28). */
  length: RewardPhaseLength;
  /** Current day on that track (1…length). */
  day: number;
  /** Key into DAILY_REWARDS (1…28, cycling after first full 28). */
  rewardDay: number;
};

/**
 * Map a streak count onto the progressive 7 → 14 → 28 track.
 */
export function rewardPhaseForStreak(streak: number): RewardPhase {
  const s = Math.max(1, Math.floor(streak) || 1);

  if (s <= 7) {
    return { length: 7, day: s, rewardDay: s };
  }
  if (s <= 14) {
    return { length: 14, day: s, rewardDay: s };
  }
  if (s <= 28) {
    return { length: 28, day: s, rewardDay: s };
  }

  // After day 28: stay on the 28-day cycle.
  const rewardDay = ((s - 1) % 28) + 1;
  return { length: 28, day: rewardDay, rewardDay };
}

/** @deprecated Prefer rewardPhaseForStreak — kept for call sites / tests. */
export function rewardDayOfCycle(streak: number): number {
  return rewardPhaseForStreak(streak).rewardDay;
}

export function rewardForDay(day: number): DailyRewardDef {
  const d = ((Math.max(1, day) - 1) % 28) + 1;
  return DAILY_REWARDS[d] ?? { xp: 10 };
}

/** What a claim actually pays out, after the freeze bank ceiling is applied. */
export type ResolvedReward = {
  xp: number;
  /** True only when a freeze is really granted (bank had room). */
  freeze: boolean;
  /** True when a freeze day was paid out as XP because the bank was full. */
  freezeConverted: boolean;
  special: boolean;
};

/**
 * Turn a schedule entry into the payout for a user holding `freezesHeld`.
 * Keeps the cap decision in one pure, testable place — the API route must not
 * re-derive it, or the response and the write drift apart.
 */
export function resolveReward(def: DailyRewardDef, freezesHeld: number): ResolvedReward {
  const baseXp = def.xp ?? 0;
  const wantsFreeze = def.freeze === true;
  const hasRoom = (freezesHeld || 0) < MAX_STREAK_FREEZES;

  if (wantsFreeze && !hasRoom) {
    return {
      xp: baseXp + FREEZE_CONVERSION_XP,
      freeze: false,
      freezeConverted: true,
      special: def.special === true,
    };
  }
  return {
    xp: baseXp,
    freeze: wantsFreeze,
    freezeConverted: false,
    special: def.special === true,
  };
}

/** Short label for the home track chips. */
export function rewardChipLabel(def: DailyRewardDef): string {
  if (def.freeze) return "Freeze";
  if (def.special) return "Gift";
  if (typeof def.xp === "number") return `+${def.xp} XP`;
  return "—";
}

export type RewardSlot = {
  /** Absolute day on the 28-day cycle. */
  day: number;
  /** Position within its week of seven (1…7) — drives icon/colour variety. */
  position: number;
  def: DailyRewardDef;
  label: string;
};

function rewardSlot(day: number): RewardSlot {
  const def = rewardForDay(day);
  return { day, position: ((day - 1) % 7) + 1, def, label: rewardChipLabel(def) };
}

/** One row of chips for the current phase (days 1…length). */
export function rewardSlotsForPhase(length: RewardPhaseLength): RewardSlot[] {
  return Array.from({ length }, (_, i) => rewardSlot(i + 1));
}

/** Days shown in one row of the home track. */
export const REWARD_WEEK_LENGTH = 7;
/** Full reward cycle before rewards repeat. */
export const REWARD_CYCLE_LENGTH = 28;

export type RewardWindow = {
  /** Current absolute day on the cycle (1…28). */
  day: number;
  /** Week of the cycle the row covers (1…4). */
  week: number;
  /** Exactly seven slots — the week containing `day`. */
  slots: RewardSlot[];
};

/**
 * The seven days to render for a streak. The row always holds one week, so the
 * card never grows: streak 10 shows days 8–14, streak 20 shows days 15–21.
 *
 * Pass the *claimable* streak, not the stored one — see `dailyRewardState` in
 * `@/lib/streak`. Before today is earned the stored streak is still yesterday's
 * number, and rendering that highlights the reward the user already collected.
 */
export function rewardWindowForStreak(streak: number): RewardWindow {
  const day = rewardPhaseForStreak(streak).rewardDay;
  const week = Math.floor((day - 1) / REWARD_WEEK_LENGTH) + 1;
  const start = (week - 1) * REWARD_WEEK_LENGTH + 1;
  return {
    day,
    week,
    slots: Array.from({ length: REWARD_WEEK_LENGTH }, (_, i) => rewardSlot(start + i)),
  };
}
