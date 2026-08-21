import { describe, expect, it } from "vitest";

import { timeAnnouncement } from "./CdExamShell";

/**
 * The visible countdown updates every second. What the live region says must
 * not: an announcement per second inside the last minute talks over everything
 * the test taker is trying to read.
 */
describe("timeAnnouncement", () => {
  it("says nothing when the paper is untimed", () => {
    expect(timeAnnouncement(undefined)).toBe("");
  });

  it("repeats itself for a whole minute, so nothing is spoken", () => {
    const spoken = new Set<string>();
    for (let s = 1800; s > 1740; s -= 1) spoken.add(timeAnnouncement(s));
    expect(spoken.size).toBe(1);
  });

  it("changes exactly once per minute", () => {
    const changes: string[] = [];
    let last = "";
    for (let s = 300; s > 60; s -= 1) {
      const next = timeAnnouncement(s);
      if (next !== last) changes.push(next);
      last = next;
    }
    expect(changes).toEqual([
      "5 minutes remaining",
      "4 minutes remaining",
      "3 minutes remaining",
      "2 minutes remaining",
    ]);
  });

  it("holds the last landmark instead of counting down", () => {
    // An unchanged live region is a silent one, so a landmark simply stays put
    // until the next one is due.
    expect(timeAnnouncement(45)).toBe("");
    expect(timeAnnouncement(20)).toBe("");
    expect(timeAnnouncement(9)).toBe("10 seconds remaining");
    expect(timeAnnouncement(2)).toBe("10 seconds remaining");
  });

  it("speaks only at the landmarks", () => {
    expect(timeAnnouncement(60)).toBe("1 minute remaining");
    expect(timeAnnouncement(55)).toBe("1 minute remaining");
    expect(timeAnnouncement(30)).toBe("30 seconds remaining");
    expect(timeAnnouncement(10)).toBe("10 seconds remaining");
    expect(timeAnnouncement(0)).toBe("Time is up.");
  });

  it("announces at most five times over a 60-minute paper", () => {
    const spoken: string[] = [];
    let last = "";
    for (let s = 3600; s >= 0; s -= 1) {
      const next = timeAnnouncement(s);
      if (next !== last && next !== "") spoken.push(next);
      last = next;
    }
    expect(spoken).toHaveLength(63); // 60 minute marks + 30s, 10s, time-up
    expect(spoken.filter((m) => m.includes("second"))).toEqual([
      "30 seconds remaining",
      "10 seconds remaining",
    ]);
  });
});
