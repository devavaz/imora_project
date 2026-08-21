import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  calendarDayDiff,
  localDateString,
  profileTimeZone,
} from "./local-day";

describe("local-day", () => {
  it("formats YYYY-MM-DD in Asia/Tashkent", () => {
    // 2026-07-11 22:00 UTC → 2026-07-12 03:00 Tashkent (UTC+5)
    const d = new Date("2026-07-11T22:00:00.000Z");
    expect(localDateString("Asia/Tashkent", d)).toBe("2026-07-12");
    expect(localDateString("UTC", d)).toBe("2026-07-11");
  });

  it("adds calendar days", () => {
    expect(addCalendarDays("2026-07-11", -1)).toBe("2026-07-10");
    expect(addCalendarDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("diffs calendar days", () => {
    expect(calendarDayDiff("2026-08-17", "2026-08-20")).toBe(3);
    expect(calendarDayDiff("2026-08-17", "2026-08-17")).toBe(0);
    expect(calendarDayDiff("2026-08-20", "2026-08-17")).toBe(-3);
    expect(calendarDayDiff("bad", "2026-08-17")).toBeNull();
  });

  it("reads profile timezone", () => {
    expect(profileTimeZone({ telegramTimezone: "Europe/London" })).toBe("Europe/London");
    expect(profileTimeZone({})).toBe("Asia/Tashkent");
  });
});
