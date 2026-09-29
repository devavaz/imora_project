import { describe, expect, it } from "vitest";

import { DRILL_TYPES } from "@/lib/drills-wire";
import { dailyReadingDays, dailyReadingEntry, parsePlan } from "./daily-reading";

describe("the daily Reading plan", () => {
  it("parses, and covers the longest road", () => {
    expect(() => parsePlan()).not.toThrow();
    expect(dailyReadingDays()).toBe(30);
  });

  it("opens a different drill every day, each of a type the drill pages know", () => {
    const days = Array.from({ length: 30 }, (_, i) => dailyReadingEntry(i + 1)!);
    expect(new Set(days.map((d) => d.drillId)).size).toBe(30);
    for (const d of days) expect(DRILL_TYPES.some((t) => t.type === d.questionType)).toBe(true);
  });
});
