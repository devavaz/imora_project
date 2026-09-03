import { describe, expect, it } from "vitest";

import { DAY_XP_FIELD, dayXpIncrement, weeklyXp, xpForDay } from "./daily-xp";
import { applyDocumentUpdates } from "./db/patch";

const days = ["2026-08-29", "2026-08-30", "2026-08-31", "2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04"];

function rows(entries: Record<string, number>): Map<string, Record<string, unknown>> {
  return new Map(
    Object.entries(entries).map(([day, xp]) => [day, { [DAY_XP_FIELD]: xp, date: day }]),
  );
}

describe("dayXpIncrement", () => {
  it("accumulates across the day's writes rather than replacing", () => {
    // The real patch layer, so this fails for the same reason production would.
    let row: Record<string, unknown> | null = null;
    for (const xp of [50, 25, 10]) {
      row = applyDocumentUpdates(row, dayXpIncrement(xp), { merge: true });
    }
    expect(row![DAY_XP_FIELD]).toBe(85);
  });

  it("never writes a negative or fractional counter", () => {
    expect(dayXpIncrement(-5)).toEqual({ [DAY_XP_FIELD]: { _fv: "increment", n: 0 } });
    expect(dayXpIncrement(12.6)).toEqual({ [DAY_XP_FIELD]: { _fv: "increment", n: 13 } });
  });
});

describe("xpForDay", () => {
  it("reads the day's counter", () => {
    expect(xpForDay({ [DAY_XP_FIELD]: 75 }, 50)).toBe(75);
  });

  it("falls back to practice sessions for a row written before the counter", () => {
    expect(xpForDay({ problemsSolved: 3 }, 50)).toBe(50);
    expect(xpForDay(undefined, 50)).toBe(50);
  });

  it("is zero when neither source has anything", () => {
    expect(xpForDay(undefined, 0)).toBe(0);
    expect(xpForDay({ [DAY_XP_FIELD]: "nonsense" }, 0)).toBe(0);
  });
});

describe("weeklyXp", () => {
  it("sums the seven days", () => {
    expect(weeklyXp(days, rows({ "2026-09-02": 100, "2026-09-04": 25 }), {})).toBe(125);
  });

  it("counts XP no practice session carries", () => {
    // A week of lessons only: nothing in `practice_sessions`, so the old
    // fingerprint sum reported zero against the learner's weekly goal.
    expect(weeklyXp(days, rows({ "2026-09-03": 25, "2026-09-04": 50 }), {})).toBe(75);
  });

  it("ignores days outside the window", () => {
    expect(weeklyXp(days, rows({ "2026-08-28": 400, "2026-09-04": 25 }), {})).toBe(25);
  });

  it("does not double-count a day the session list also knows about", () => {
    // The counter already includes that session's XP; the fingerprint sum is a
    // floor, not a second contribution.
    expect(weeklyXp(days, rows({ "2026-09-04": 75 }), { "2026-09-04": 50 })).toBe(75);
  });

  it("holds a pre-counter day up at its session total", () => {
    expect(weeklyXp(days, new Map(), { "2026-09-01": 200, "2026-09-04": 50 })).toBe(250);
  });
});
