import { afterEach, describe, expect, it } from "vitest";
import {
  canGradeInPeriod,
  canGradeToday,
  freeGradeMonthlyLimit,
  gradeDailyLimit,
  gradeModuleUsed,
  gradeModuleUsedMonth,
  gradePeriodForTier,
  gradeTierLimit,
  nextGradeUsage,
  nextGradeUsageIn,
} from "./grade-quota";

describe("gradeDailyLimit", () => {
  it("is Pro-only for the daily cadence: free 0, Pro 6", () => {
    expect(gradeDailyLimit(false)).toBe(0);
    expect(gradeDailyLimit(true)).toBe(6);
  });
});

describe("tier budgets", () => {
  it("free gets nothing — AI grading is Pro-only — and Pro gets 6/day", () => {
    expect(gradePeriodForTier(false)).toBe("month");
    expect(gradePeriodForTier(true)).toBe("day");
    expect(gradeTierLimit(false)).toBe(freeGradeMonthlyLimit());
    expect(gradeTierLimit(false)).toBe(0);
    expect(gradeTierLimit(true)).toBe(6);
  });

  it("refuses a free account before any usage exists", () => {
    // The route reads this before touching Firestore, so a free grade never
    // costs a read, let alone a Gemini call.
    expect(canGradeInPeriod(null, gradeTierLimit(false), "month", "2026-07", "writing")).toEqual({
      allowed: false,
      used: 0,
      remaining: 0,
    });
  });
});

describe("GRADE_FREE_MONTHLY outside development", () => {
  const keys = ["GRADE_FREE_MONTHLY", "GRADE_FREE_UNTIL", "VERCEL_ENV"] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  afterEach(() => {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });
  const on = "2026-09-19T12:00:00Z";

  it("is honoured locally and on previews without an end date", () => {
    process.env.GRADE_FREE_MONTHLY = "100";
    delete process.env.GRADE_FREE_UNTIL;
    delete process.env.VERCEL_ENV;
    expect(freeGradeMonthlyLimit(new Date(on))).toBe(100);
    process.env.VERCEL_ENV = "preview";
    expect(freeGradeMonthlyLimit(new Date(on))).toBe(100);
  });

  it("is ignored in production when no end date is set — the .env.local value cannot leak", () => {
    process.env.GRADE_FREE_MONTHLY = "100";
    process.env.VERCEL_ENV = "production";
    delete process.env.GRADE_FREE_UNTIL;
    expect(freeGradeMonthlyLimit(new Date(on))).toBe(0);
    process.env.GRADE_FREE_UNTIL = "next month";
    expect(freeGradeMonthlyLimit(new Date(on))).toBe(0);
  });

  it("runs a production promo through its last day, then stops by itself", () => {
    process.env.GRADE_FREE_MONTHLY = "5";
    process.env.VERCEL_ENV = "production";
    process.env.GRADE_FREE_UNTIL = "2026-09-19";
    expect(freeGradeMonthlyLimit(new Date(on))).toBe(5);
    expect(freeGradeMonthlyLimit(new Date("2026-09-20T00:30:00Z"))).toBe(0);
  });
});

describe("monthly (free) counters", () => {
  it("reads monthly split fields for the current month only", () => {
    const usage = { day: "2026-07-16", count: 0, month: "2026-07", writingMonth: 12, speakingMonth: 3 };
    expect(gradeModuleUsedMonth(usage, "writing", "2026-07")).toBe(12);
    expect(gradeModuleUsedMonth(usage, "speaking", "2026-07")).toBe(3);
    // Different month → reset to 0
    expect(gradeModuleUsedMonth(usage, "writing", "2026-08")).toBe(0);
  });

  // A free allowance is 0 today, but the monthly machinery stays live behind
  // GRADE_FREE_MONTHLY — these assert the arithmetic, not the shipped limit.
  it("gates writing at its monthly cap without touching speaking", () => {
    const usage = { day: "2026-07-16", count: 0, month: "2026-07", writingMonth: 50, speakingMonth: 4 };
    expect(canGradeInPeriod(usage, 50, "month", "2026-07", "writing").allowed).toBe(false);
    expect(canGradeInPeriod(usage, 50, "month", "2026-07", "speaking")).toEqual({
      allowed: true,
      used: 4,
      remaining: 46,
    });
  });

  it("increments only the month counters and preserves the other cadence via merge", () => {
    expect(
      nextGradeUsageIn(
        { day: "2026-07-16", count: 5, writing: 5, month: "2026-07", writingMonth: 9, speakingMonth: 2 },
        "month",
        "2026-07",
        "writing",
      ),
    ).toEqual({ month: "2026-07", writingMonth: 10, speakingMonth: 2, monthCount: 12 });
  });

  it("resets monthly counters on a new month", () => {
    expect(
      nextGradeUsageIn(
        { day: "2026-07-16", count: 0, month: "2026-06", writingMonth: 50, speakingMonth: 50 },
        "month",
        "2026-07",
        "speaking",
      ),
    ).toEqual({ month: "2026-07", writingMonth: 0, speakingMonth: 1, monthCount: 1 });
  });
});

describe("canGradeToday", () => {
  it("allows when under limit (legacy count → writing)", () => {
    expect(canGradeToday({ day: "2026-07-16", count: 2 }, 5, "2026-07-16", "writing")).toEqual({
      allowed: true,
      used: 2,
      remaining: 3,
    });
  });

  it("blocks writing at limit without blocking speaking", () => {
    const usage = { day: "2026-07-16", count: 5, writing: 5, speaking: 0 };
    expect(canGradeToday(usage, 5, "2026-07-16", "writing").allowed).toBe(false);
    expect(canGradeToday(usage, 5, "2026-07-16", "speaking")).toEqual({
      allowed: true,
      used: 0,
      remaining: 5,
    });
  });

  it("resets on new day", () => {
    expect(canGradeToday({ day: "2026-07-15", count: 99 }, 5, "2026-07-16", "writing")).toEqual({
      allowed: true,
      used: 0,
      remaining: 5,
    });
  });
});

describe("gradeModuleUsed", () => {
  it("reads split fields when present", () => {
    const usage = { day: "2026-07-16", count: 4, writing: 3, speaking: 1 };
    expect(gradeModuleUsed(usage, "writing", "2026-07-16")).toBe(3);
    expect(gradeModuleUsed(usage, "speaking", "2026-07-16")).toBe(1);
  });
});

describe("nextGradeUsage", () => {
  it("increments writing and keeps speaking", () => {
    expect(
      nextGradeUsage(
        { day: "2026-07-16", count: 2, writing: 1, speaking: 1 },
        "2026-07-16",
        "writing",
      ),
    ).toEqual({
      day: "2026-07-16",
      writing: 2,
      speaking: 1,
      count: 3,
    });
  });

  it("increments speaking independently", () => {
    expect(
      nextGradeUsage(
        { day: "2026-07-16", count: 1, writing: 1, speaking: 0 },
        "2026-07-16",
        "speaking",
      ),
    ).toEqual({
      day: "2026-07-16",
      writing: 1,
      speaking: 1,
      count: 2,
    });
  });
});
