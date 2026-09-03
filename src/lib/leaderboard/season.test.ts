import { describe, it, expect } from "vitest";
import {
  currentSeason,
  monthLabel,
  monthStartYmd,
  nextMonthStartYmd,
  localMidnightMs,
  seasonEndsAtMs,
  seasonFromYmd,
  seasonLabel,
  seasonProgress,
  seasonStartYmd,
  weekdayIndex,
} from "./season";

describe("weekdayIndex", () => {
  it("starts the week on Monday", () => {
    expect(weekdayIndex("2026-08-17")).toBe(0); // Monday
    expect(weekdayIndex("2026-08-20")).toBe(3);
    expect(weekdayIndex("2026-08-23")).toBe(6); // Sunday
  });
});

describe("seasonStartYmd", () => {
  it("snaps every day of a week to the same Monday", () => {
    const days = ["2026-08-17", "2026-08-19", "2026-08-23"];
    for (const d of days) expect(seasonStartYmd(d)).toBe("2026-08-17");
  });

  it("crosses a month boundary", () => {
    expect(seasonStartYmd("2026-09-01")).toBe("2026-08-31");
  });
});

describe("seasonFromYmd", () => {
  it("spans Monday to Sunday", () => {
    const s = seasonFromYmd("2026-08-20");
    expect(s.id).toBe("w2026-08-17");
    expect(s.startYmd).toBe("2026-08-17");
    expect(s.endYmd).toBe("2026-08-23");
    expect(s.days).toHaveLength(7);
    expect(s.days[0]).toBe("2026-08-17");
    expect(s.days[6]).toBe("2026-08-23");
  });

  it("numbers consecutive seasons consecutively", () => {
    const a = seasonFromYmd("2026-08-20");
    const b = seasonFromYmd("2026-08-27");
    expect(b.number).toBe(a.number + 1);
  });

  it("counts from the epoch Monday", () => {
    expect(seasonFromYmd("2024-01-01").number).toBe(1);
    expect(seasonFromYmd("2024-01-07").number).toBe(1); // still week 1 (Sunday)
    expect(seasonFromYmd("2024-01-08").number).toBe(2);
  });
});

describe("localMidnightMs", () => {
  it("resolves Tashkent midnight to 19:00 UTC the day before", () => {
    const ms = localMidnightMs("2026-08-17", "Asia/Tashkent");
    expect(new Date(ms).toISOString()).toBe("2026-08-16T19:00:00.000Z");
  });

  it("handles a DST zone without drifting", () => {
    // London is UTC+1 in August.
    const ms = localMidnightMs("2026-08-17", "Europe/London");
    expect(new Date(ms).toISOString()).toBe("2026-08-16T23:00:00.000Z");
  });
});

describe("seasonEndsAtMs", () => {
  it("closes at local midnight on the following Monday", () => {
    const s = seasonFromYmd("2026-08-20");
    expect(new Date(seasonEndsAtMs(s, "Asia/Tashkent")).toISOString()).toBe(
      "2026-08-23T19:00:00.000Z",
    );
  });

  it("is exactly seven days long", () => {
    const s = seasonFromYmd("2026-08-20");
    const start = localMidnightMs(s.startYmd, "Asia/Tashkent");
    expect(seasonEndsAtMs(s, "Asia/Tashkent") - start).toBe(7 * 86_400_000);
  });
});

describe("seasonProgress", () => {
  const s = seasonFromYmd("2026-08-20");

  it("is 0 at the opening bell and clamps at both ends", () => {
    expect(seasonProgress(s, new Date("2026-08-16T19:00:00Z"), "Asia/Tashkent")).toBe(0);
    expect(seasonProgress(s, new Date("2026-08-01T00:00:00Z"), "Asia/Tashkent")).toBe(0);
    expect(seasonProgress(s, new Date("2026-09-01T00:00:00Z"), "Asia/Tashkent")).toBe(1);
  });

  it("is half way at the midpoint", () => {
    const mid = new Date("2026-08-20T07:00:00Z"); // 3.5 days in, Tashkent
    expect(seasonProgress(s, mid, "Asia/Tashkent")).toBeCloseTo(0.5, 5);
  });
});

describe("seasonLabel", () => {
  it("reads as a date range", () => {
    expect(seasonLabel(seasonFromYmd("2026-08-20"))).toBe("Aug 17 – Aug 23");
  });
});

describe("currentSeason", () => {
  it("contains the day it was asked about", () => {
    const s = currentSeason(new Date("2026-08-20T10:00:00Z"), "Asia/Tashkent");
    expect(s.days).toContain("2026-08-20");
  });

  it("uses the season timezone, not UTC, at the week boundary", () => {
    // 2026-08-23T20:00Z is Sunday in UTC but already Monday in Tashkent,
    // so it belongs to the *next* season.
    const s = currentSeason(new Date("2026-08-23T20:00:00Z"), "Asia/Tashkent");
    expect(s.startYmd).toBe("2026-08-24");
  });
});

describe("month window", () => {
  it("snaps to the first of the month", () => {
    expect(monthStartYmd("2026-08-20")).toBe("2026-08-01");
    expect(monthStartYmd("2026-08-01")).toBe("2026-08-01");
  });

  it("rolls the year over at December", () => {
    expect(nextMonthStartYmd("2026-08-20")).toBe("2026-09-01");
    expect(nextMonthStartYmd("2026-12-31")).toBe("2027-01-01");
    expect(nextMonthStartYmd("2026-01-05")).toBe("2026-02-01");
  });

  it("pads single-digit months", () => {
    expect(nextMonthStartYmd("2026-08-31")).toBe("2026-09-01");
    expect(nextMonthStartYmd("2026-09-01")).toBe("2026-10-01");
  });

  it("labels the month in full", () => {
    expect(monthLabel("2026-08-20")).toBe("August 2026");
    expect(monthLabel("2026-01-01")).toBe("January 2026");
  });
});
