import { describe, expect, it } from "vitest";
import {
  canGradeToday,
  gradeDailyLimit,
  nextGradeUsage,
} from "./grade-quota";

describe("gradeDailyLimit", () => {
  it("gives free less than pro", () => {
    expect(gradeDailyLimit(false)).toBeLessThan(gradeDailyLimit(true));
  });
});

describe("canGradeToday", () => {
  it("allows when under limit", () => {
    expect(canGradeToday({ day: "2026-07-16", count: 2 }, 5, "2026-07-16")).toEqual({
      allowed: true,
      used: 2,
      remaining: 3,
    });
  });

  it("blocks at limit", () => {
    expect(canGradeToday({ day: "2026-07-16", count: 5 }, 5, "2026-07-16").allowed).toBe(
      false,
    );
  });

  it("resets on new day", () => {
    expect(canGradeToday({ day: "2026-07-15", count: 99 }, 5, "2026-07-16")).toEqual({
      allowed: true,
      used: 0,
      remaining: 5,
    });
  });
});

describe("nextGradeUsage", () => {
  it("increments same day", () => {
    expect(nextGradeUsage({ day: "2026-07-16", count: 1 }, "2026-07-16")).toEqual({
      day: "2026-07-16",
      count: 2,
    });
  });
});
