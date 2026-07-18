/**
 * Progressive daily-login reward track.
 *
 *   Streak 1–7  → Day n/7   (week 1)
 *   Streak 8–14 → Day n/14  (two-week track)
 *   Streak 15–28→ Day n/28  (four-week track)
 *   Streak 29+  → Day n/28  (repeats the 28-day cycle)
 *
 * Reward payloads are keyed by absolute day 1–28 (then cycle).
 */

export type DailyRewardDef = {
  xp?: number;
  freeze?: boolean;
  /** Big milestone gift (day 7 / 14 / 28). */
  special?: boolean;
};

/** XP / freeze schedule for days 1–28 (cycles after 28). */
export const DAILY_REWARDS: Record<number, DailyRewardDef> = {
  // ── Week 1 (Day n/7) ────────────────────────────────────────────────────
  1: { xp: 10 },
  2: { xp: 15 },
  3: { xp: 20 },
  4: { freeze: true },
  5: { xp: 30 },
  6: { xp: 40 },
  7: { xp: 100, special: true },
  // ── Through day 14 (Day n/14) ───────────────────────────────────────────
  8: { xp: 25 },
  9: { xp: 30 },
  10: { xp: 35 },
  11: { freeze: true },
  12: { xp: 50 },
  13: { xp: 60 },
  14: { xp: 150, special: true },
  // ── Through day 28 (Day n/28) ───────────────────────────────────────────
  15: { xp: 30 },
  16: { xp: 35 },
  17: { xp: 40 },
  18: { freeze: true },
  19: { xp: 50 },
  20: { xp: 55 },
  21: { xp: 80, special: true },
  22: { xp: 45 },
  23: { xp: 50 },
  24: { xp: 55 },
  25: { freeze: true },
  26: { xp: 70 },
  27: { xp: 85 },
  28: { xp: 250, special: true },
};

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

/** Short label for the home track chips. */
export function rewardChipLabel(def: DailyRewardDef): string {
  if (def.freeze) return "Freeze";
  if (def.special) return "Gift";
  if (typeof def.xp === "number") return `+${def.xp} XP`;
  return "—";
}

/** One row of chips for the current phase (days 1…length). */
export function rewardSlotsForPhase(length: RewardPhaseLength): {
  day: number;
  def: DailyRewardDef;
  label: string;
}[] {
  return Array.from({ length }, (_, i) => {
    const day = i + 1;
    const def = rewardForDay(day);
    return { day, def, label: rewardChipLabel(def) };
  });
}
