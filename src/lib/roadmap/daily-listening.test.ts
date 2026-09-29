import { describe, expect, it } from "vitest";

import index from "@/data/tts/episodes-index.json";
import { dailyListeningDays, getDailyListening, parsePlan } from "./daily-listening";

const published = new Set((index as { id: string }[]).map((r) => r.id));

describe("the daily Listening plan", () => {
  it("parses, and covers the longest road", () => {
    expect(() => parsePlan()).not.toThrow();
    expect(dailyListeningDays()).toBe(30);
  });

  it("plays a published drill every day, never the same one twice", () => {
    const ids = Array.from({ length: 30 }, (_, i) => getDailyListening(i + 1)?.drillId);
    for (const id of ids) expect(published.has(id ?? "")).toBe(true);
    expect(new Set(ids).size).toBe(30);
  });

  it("gives every day three to five sentences, in the order they are heard", () => {
    for (let day = 1; day <= 30; day++) {
      const { sentences } = getDailyListening(day)!;
      expect(sentences.length).toBeGreaterThanOrEqual(3);
      expect(sentences.length).toBeLessThanOrEqual(5);
      for (let i = 1; i < sentences.length; i++) {
        expect(sentences[i].start).toBeGreaterThanOrEqual(sentences[i - 1].end - 0.5);
      }
      for (const s of sentences) expect(s.end).toBeGreaterThan(s.start);
    }
  });
});
