import { describe, expect, it } from "vitest";
import {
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
    expect(rewardForDay(4)).toEqual({ freeze: true });
    expect(rewardForDay(7)).toMatchObject({ xp: 100, special: true });
  });

  it("milestones at 14 and 28", () => {
    expect(rewardForDay(14)).toMatchObject({ xp: 150, special: true });
    expect(rewardForDay(28)).toMatchObject({ xp: 250, special: true });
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
