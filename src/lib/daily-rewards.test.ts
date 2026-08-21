import { describe, expect, it } from "vitest";
import {
  DAILY_REWARDS,
  FREEZE_CONVERSION_XP,
  MAX_STREAK_FREEZES,
  REWARD_CYCLE_LENGTH,
  REWARD_WEEK_LENGTH,
  resolveReward,
  rewardChipLabel,
  rewardForDay,
  rewardPhaseForStreak,
  rewardSlotsForPhase,
  rewardWindowForStreak,
} from "./daily-rewards";

describe("rewardPhaseForStreak", () => {
  it("uses a 7-day track for the first week", () => {
    expect(rewardPhaseForStreak(1)).toEqual({ length: 7, day: 1, rewardDay: 1 });
    expect(rewardPhaseForStreak(7)).toEqual({ length: 7, day: 7, rewardDay: 7 });
  });

  it("expands to 14 after day 7", () => {
    expect(rewardPhaseForStreak(8)).toEqual({ length: 14, day: 8, rewardDay: 8 });
    expect(rewardPhaseForStreak(14)).toEqual({ length: 14, day: 14, rewardDay: 14 });
  });

  it("expands to 28 after day 14", () => {
    expect(rewardPhaseForStreak(15)).toEqual({ length: 28, day: 15, rewardDay: 15 });
    expect(rewardPhaseForStreak(28)).toEqual({ length: 28, day: 28, rewardDay: 28 });
  });

  it("cycles every 28 days after the first month", () => {
    expect(rewardPhaseForStreak(29)).toEqual({ length: 28, day: 1, rewardDay: 1 });
    expect(rewardPhaseForStreak(35)).toEqual({ length: 28, day: 7, rewardDay: 7 });
    expect(rewardPhaseForStreak(42)).toEqual({ length: 28, day: 14, rewardDay: 14 });
  });
});

describe("reward schedule", () => {
  it("keeps week-1 gifts and freezes", () => {
    expect(rewardForDay(4)).toMatchObject({ freeze: true });
    expect(rewardForDay(7)).toMatchObject({ xp: 100, special: true });
  });

  it("escalates every weekly milestone", () => {
    const milestones = [7, 14, 21, 28].map((d) => rewardForDay(d));
    for (const m of milestones) expect(m.special).toBe(true);
    const xp = milestones.map((m) => m.xp ?? 0);
    expect(xp).toEqual([...xp].sort((a, b) => a - b));
    expect(new Set(xp).size).toBe(xp.length);
  });

  it("never pays less for the same weekday later in the cycle", () => {
    // The old table regressed in week 3 (day 20 paid 55 against day 13's 60),
    // so a longer streak could be worth less. Lock the curve down by position.
    for (let position = 1; position <= REWARD_WEEK_LENGTH; position++) {
      const byWeek = [0, 1, 2, 3].map(
        (week) => rewardForDay(week * REWARD_WEEK_LENGTH + position).xp ?? 0,
      );
      for (let i = 1; i < byWeek.length; i++) {
        expect(byWeek[i]).toBeGreaterThanOrEqual(byWeek[i - 1]);
      }
    }
  });

  it("covers every day of the cycle with a payout", () => {
    for (let day = 1; day <= REWARD_CYCLE_LENGTH; day++) {
      const def = DAILY_REWARDS[day];
      expect(def, `day ${day}`).toBeDefined();
      expect((def.xp ?? 0) > 0 || def.freeze === true).toBe(true);
    }
  });

  it("hands out one freeze per week of the cycle", () => {
    const freezeDays = Object.entries(DAILY_REWARDS)
      .filter(([, def]) => def.freeze)
      .map(([day]) => Number(day));
    expect(freezeDays).toEqual([4, 11, 18, 25]);
  });

  it("builds the right number of UI slots per phase", () => {
    expect(rewardSlotsForPhase(7)).toHaveLength(7);
    expect(rewardSlotsForPhase(14)).toHaveLength(14);
    expect(rewardSlotsForPhase(28)).toHaveLength(28);
    expect(rewardChipLabel({ freeze: true })).toBe("Freeze");
    expect(rewardChipLabel({ xp: 100, special: true })).toBe("Gift");
  });
});

describe("rewardWindowForStreak", () => {
  it("always shows exactly one week", () => {
    for (const streak of [1, 7, 8, 14, 20, 28, 29, 100]) {
      expect(rewardWindowForStreak(streak).slots).toHaveLength(7);
    }
  });

  it("slides to the week containing the current day", () => {
    expect(rewardWindowForStreak(3).slots.map((s) => s.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(rewardWindowForStreak(10).slots.map((s) => s.day)).toEqual([8, 9, 10, 11, 12, 13, 14]);
    expect(rewardWindowForStreak(21).slots.map((s) => s.day)).toEqual([15, 16, 17, 18, 19, 20, 21]);
    expect(rewardWindowForStreak(28).slots.map((s) => s.day)).toEqual([22, 23, 24, 25, 26, 27, 28]);
  });

  it("cycles back to week 1 after day 28", () => {
    expect(rewardWindowForStreak(29)).toMatchObject({ day: 1, week: 1 });
    expect(rewardWindowForStreak(40)).toMatchObject({ day: 12, week: 2 });
  });

  it("repeats week positions so icons stay varied", () => {
    expect(rewardWindowForStreak(10).slots.map((s) => s.position)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("resolveReward", () => {
  it("grants the freeze while the bank has room", () => {
    const out = resolveReward(rewardForDay(4), 0);
    expect(out.freeze).toBe(true);
    expect(out.freezeConverted).toBe(false);
    expect(out.xp).toBe(rewardForDay(4).xp);
  });

  it("pays XP instead once the bank is full", () => {
    const day = rewardForDay(4);
    const out = resolveReward(day, MAX_STREAK_FREEZES);
    expect(out.freeze).toBe(false);
    expect(out.freezeConverted).toBe(true);
    expect(out.xp).toBe((day.xp ?? 0) + FREEZE_CONVERSION_XP);
  });

  it("leaves non-freeze days untouched at any balance", () => {
    for (const held of [0, MAX_STREAK_FREEZES, MAX_STREAK_FREEZES + 10]) {
      const out = resolveReward(rewardForDay(7), held);
      expect(out).toMatchObject({ xp: 100, freeze: false, freezeConverted: false, special: true });
    }
  });
});
