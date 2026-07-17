import { describe, expect, it } from "vitest";
import {
  computeStreakAdvance,
  normalizeLoginDay,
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
    // Logged in this morning Tashkent (ISO still "yesterday" in UTC prefix)
    const out = computeStreakAdvance(
      { streak: 5, lastLoginDate: "2026-07-17T22:30:00.000Z" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.alreadyTracked).toBe(true);
    expect(out.streak).toBe(5);
  });

  it("does NOT increment again on second login same local day with UTC-shifted ISO", () => {
    // First login stored wrongly as ISO earlier today
    const first = computeStreakAdvance(
      { streak: 3, lastLoginDate: "2026-07-17" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(first.alreadyTracked).toBe(false);
    expect(first.streak).toBe(4);
    expect(first.updates.lastLoginDate).toBe("2026-07-18");

    // Second login same day — must no-op even if someone re-read old ISO form
    const second = computeStreakAdvance(
      { streak: 4, lastLoginDate: first.updates.lastLoginDate },
      TZ,
      "2026-07-18",
      true,
    );
    expect(second.alreadyTracked).toBe(true);
    expect(second.streak).toBe(4);
  });

  it("increments when last login was yesterday and practice goal met", () => {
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

  it("resets to 1 when yesterday goal not met and no freeze", () => {
    const out = computeStreakAdvance(
      { streak: 6, streakFreezes: 0, lastLoginDate: "2026-07-17" },
      TZ,
      "2026-07-18",
      false,
    );
    expect(out.streak).toBe(1);
    expect(out.streakBrokenReason).toBe("fewer than 3 problems solved");
  });

  it("uses a freeze when yesterday goal not met", () => {
    const out = computeStreakAdvance(
      { streak: 6, streakFreezes: 1, lastLoginDate: "2026-07-17" },
      TZ,
      "2026-07-18",
      false,
    );
    expect(out.streak).toBe(7);
    expect(out.usedFreeze).toBe(true);
    expect(out.freezeDelta).toBe(-1);
  });

  it("resets when a day was missed and no freeze", () => {
    const out = computeStreakAdvance(
      { streak: 10, streakFreezes: 0, lastLoginDate: "2026-07-15" },
      TZ,
      "2026-07-18",
      true,
    );
    expect(out.streak).toBe(1);
    expect(out.streakBrokenReason).toBe("missed a day");
  });

  it("starts at 1 on first ever login", () => {
    const out = computeStreakAdvance({ streak: 0 }, TZ, "2026-07-18", true);
    expect(out.streak).toBe(1);
    expect(out.updates.lastLoginDate).toBe("2026-07-18");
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
