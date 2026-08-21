import { describe, expect, it } from "vitest";
import {
  computeStreakAdvance,
  dailyRewardState,
  hasClaimedOn,
  MAX_FREEZE_RESCUE_DAYS,
  normalizeLoginDay,
  STREAK_MIN_PROBLEMS,
  rewardDayOfCycle,
} from "./streak";

const TZ = "Asia/Tashkent";

describe("normalizeLoginDay", () => {
  it("passes through YYYY-MM-DD", () => {
    expect(normalizeLoginDay("2026-07-18", TZ)).toBe("2026-07-18");
  });

  it("converts ISO UTC to local calendar day (not UTC slice)", () => {
    // 2026-07-17 22:00 UTC = 2026-07-18 03:00 Tashkent
    expect(normalizeLoginDay("2026-07-17T22:00:00.000Z", TZ)).toBe("2026-07-18");
    // UTC slice would wrongly be 2026-07-17
    expect("2026-07-17T22:00:00.000Z".slice(0, 10)).toBe("2026-07-17");
  });

  it("handles Date objects", () => {
    expect(normalizeLoginDay(new Date("2026-07-17T22:00:00.000Z"), TZ)).toBe(
      "2026-07-18",
    );
  });

  it("handles Firestore Timestamp-like objects", () => {
    const ts = { toDate: () => new Date("2026-07-17T22:00:00.000Z") };
    expect(normalizeLoginDay(ts, TZ)).toBe("2026-07-18");
  });

  it("returns null for empty", () => {
    expect(normalizeLoginDay(null, TZ)).toBe(null);
    expect(normalizeLoginDay(undefined, TZ)).toBe(null);
  });
});

describe("computeStreakAdvance", () => {
  it("is idempotent when lastLoginDate is already today (YYYY-MM-DD)", () => {
    const out = computeStreakAdvance(
      { streak: 5, lastLoginDate: "2026-07-18" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.alreadyTracked).toBe(true);
    expect(out.streak).toBe(5);
    expect(out.updates).toEqual({});
  });

  it("is idempotent when legacy ISO lastLoginDate falls on local today", () => {
    // Earned this morning Tashkent (ISO still "yesterday" in UTC prefix)
    const out = computeStreakAdvance(
      { streak: 5, lastLoginDate: "2026-07-17T22:30:00.000Z" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.alreadyTracked).toBe(true);
    expect(out.streak).toBe(5);
  });

  it("does NOT advance again the same local day once earned (UTC-shifted ISO)", () => {
    // First earned day recorded earlier today
    const first = computeStreakAdvance(
      { streak: 3, lastLoginDate: "2026-07-17" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(first.alreadyTracked).toBe(false);
    expect(first.streak).toBe(4);
    expect(first.updates.lastLoginDate).toBe("2026-07-18");

    // Second trigger same day — must no-op even if someone re-read old ISO form
    const second = computeStreakAdvance(
      { streak: 4, lastLoginDate: first.updates.lastLoginDate },
      TZ,
      "2026-07-18",
      true,
    );
    expect(second.alreadyTracked).toBe(true);
    expect(second.streak).toBe(4);
  });

  it("increments when the day is earned and yesterday was earned too", () => {
    const out = computeStreakAdvance(
      { streak: 4, longest_streak: 4, lastLoginDate: "2026-07-17" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.alreadyTracked).toBe(false);
    expect(out.streak).toBe(5);
    expect(out.updates.lastLoginDate).toBe("2026-07-18");
    expect(out.updates.longest_streak).toBe(5);
  });

  it("does NOT advance or reset while today is not yet earned (pending)", () => {
    const out = computeStreakAdvance(
      { streak: 4, lastLoginDate: "2026-07-17" },
      TZ,
      "2026-07-18",
      false,
    );
    expect(out.alreadyTracked).toBe(false);
    expect(out.streak).toBe(4);
    expect(out.updates).toEqual({});
    expect(out.streakBrokenReason).toBe(null);
  });

  it("resets to 1 when a day was missed and no freeze", () => {
    const out = computeStreakAdvance(
      { streak: 10, streakFreezes: 0, lastLoginDate: "2026-07-16" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.streak).toBe(1);
    expect(out.missedDays).toBe(1);
    expect(out.streakBrokenReason).toBe("missed a day");
  });

  it("names the gap length when more than one day was missed", () => {
    const out = computeStreakAdvance(
      { streak: 10, streakFreezes: 0, lastLoginDate: "2026-07-15" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.streak).toBe(1);
    expect(out.missedDays).toBe(2);
    expect(out.streakBrokenReason).toBe("missed 2 days");
  });

  it("uses a freeze when a day was missed", () => {
    const out = computeStreakAdvance(
      { streak: 6, streakFreezes: 1, lastLoginDate: "2026-07-16" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.streak).toBe(7);
    expect(out.usedFreeze).toBe(true);
    expect(out.freezesUsed).toBe(1);
    expect(out.freezeDelta).toBe(-1);
  });

  it("spends one freeze per missed day, not one per gap", () => {
    const out = computeStreakAdvance(
      { streak: 6, streakFreezes: 3, lastLoginDate: "2026-07-15" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.streak).toBe(7);
    expect(out.missedDays).toBe(2);
    expect(out.freezesUsed).toBe(2);
    expect(out.freezeDelta).toBe(-2);
  });

  it("breaks the streak when the bank cannot cover the whole gap", () => {
    const out = computeStreakAdvance(
      { streak: 6, streakFreezes: 1, lastLoginDate: "2026-07-15" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.streak).toBe(1);
    expect(out.freezeDelta).toBe(0);
    expect(out.usedFreeze).toBe(false);
  });

  it("never lets a full bank rescue a gap longer than the cap", () => {
    // 30 days away, 99 freezes: the old rule spent exactly one and kept a
    // 40-day streak alive. A streak has to mean something.
    const out = computeStreakAdvance(
      { streak: 40, streakFreezes: 99, lastLoginDate: "2026-06-18" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.missedDays).toBeGreaterThan(MAX_FREEZE_RESCUE_DAYS);
    expect(out.streak).toBe(1);
    expect(out.freezeDelta).toBe(0);
  });

  it("holds the streak when the clock moves backwards (timezone change)", () => {
    const out = computeStreakAdvance(
      { streak: 12, lastLoginDate: "2026-07-19" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.alreadyTracked).toBe(true);
    expect(out.streak).toBe(12);
    expect(out.updates).toEqual({});
  });

  it("starts at 1 on the first ever earned day", () => {
    const out = computeStreakAdvance({ streak: 0 }, TZ, "2026-07-18", true);
    expect(out.streak).toBe(1);
    expect(out.updates.lastLoginDate).toBe("2026-07-18");
  });

  it("stays put on first-ever day until it is earned", () => {
    const out = computeStreakAdvance({ streak: 0 }, TZ, "2026-07-18", false);
    expect(out.streak).toBe(0);
    expect(out.updates).toEqual({});
  });
});

describe("rewardDayOfCycle", () => {
  it("maps streak through progressive 7 → 14 → 28 tracks", () => {
    expect(rewardDayOfCycle(1)).toBe(1);
    expect(rewardDayOfCycle(7)).toBe(7);
    expect(rewardDayOfCycle(8)).toBe(8);
    expect(rewardDayOfCycle(14)).toBe(14);
    expect(rewardDayOfCycle(28)).toBe(28);
    expect(rewardDayOfCycle(29)).toBe(1);
    expect(rewardDayOfCycle(0)).toBe(1);
  });
});

describe("dailyRewardState", () => {
  const base = { streak: 5, lastLoginDate: "2026-07-17", streakFreezes: 0 };

  it("previews tomorrow's reward before today is earned", () => {
    // Stored streak is still 5 (yesterday's), but claiming today lands on 6.
    const state = dailyRewardState(base, TZ, "2026-07-18", 0);
    expect(state.currentStreak).toBe(5);
    expect(state.claimableStreak).toBe(6);
    expect(state.rewardDay).toBe(6);
    expect(state.earnedToday).toBe(false);
    expect(state.canClaim).toBe(false);
    expect(state.problemsRemaining).toBe(STREAK_MIN_PROBLEMS);
  });

  it("unlocks the claim on a single activity", () => {
    const state = dailyRewardState(base, TZ, "2026-07-18", 1);
    expect(state.problemsRemaining).toBe(0);
    expect(state.canClaim).toBe(true);
  });

  it("holds the same day once practice has earned it — no second hop", () => {
    const earned = { ...base, streak: 6, lastLoginDate: "2026-07-18" };
    const state = dailyRewardState(earned, TZ, "2026-07-18", STREAK_MIN_PROBLEMS);
    expect(state.claimableStreak).toBe(6);
    expect(state.rewardDay).toBe(6);
    expect(state.earnedToday).toBe(true);
    expect(state.canClaim).toBe(true);
  });

  it("projects a freeze rescue the same way the claim will apply it", () => {
    const state = dailyRewardState(
      { streak: 9, streakFreezes: 1, lastLoginDate: "2026-07-16" },
      TZ,
      "2026-07-18",
      STREAK_MIN_PROBLEMS,
    );
    expect(state.claimableStreak).toBe(10);
    expect(state.rewardDay).toBe(10);
  });

  it("starts a brand-new profile on day 1", () => {
    const state = dailyRewardState({}, TZ, "2026-07-18", 0);
    expect(state.currentStreak).toBe(0);
    expect(state.claimableStreak).toBe(1);
    expect(state.rewardDay).toBe(1);
  });

  it("blocks a second claim on the same day", () => {
    const state = dailyRewardState(
      { ...base, streak: 6, lastLoginDate: "2026-07-18", lastClaimDate: "2026-07-18" },
      TZ,
      "2026-07-18",
      10,
    );
    expect(state.claimedToday).toBe(true);
    expect(state.canClaim).toBe(false);
  });
});

describe("hasClaimedOn", () => {
  it("reads lastClaimDate first", () => {
    expect(hasClaimedOn({ lastClaimDate: "2026-07-18" }, TZ, "2026-07-18")).toBe(true);
    expect(hasClaimedOn({ lastClaimDate: "2026-07-17" }, TZ, "2026-07-18")).toBe(false);
  });

  it("falls back to the legacy claimedRewards array, ISO entries included", () => {
    expect(
      hasClaimedOn({ claimedRewards: ["2026-07-16", "2026-07-18"] }, TZ, "2026-07-18"),
    ).toBe(true);
    // Legacy ISO written in UTC that lands on 2026-07-18 in Tashkent.
    expect(
      hasClaimedOn({ claimedRewards: ["2026-07-17T22:30:00.000Z"] }, TZ, "2026-07-18"),
    ).toBe(true);
    expect(hasClaimedOn({ claimedRewards: ["2026-07-17"] }, TZ, "2026-07-18")).toBe(false);
  });
});
