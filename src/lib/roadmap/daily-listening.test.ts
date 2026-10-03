import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { dailyListeningDays, getDailyListening, parsePlan } from "./daily-listening";

const TABLES = join(process.cwd(), "content/podcast/tables");

describe("the daily Listening plan", () => {
  it("parses, and covers the longest road", () => {
    expect(() => parsePlan()).not.toThrow();
    expect(dailyListeningDays()).toBe(30);
  });

  it("plays a podcast episode with a table every day, never the same one twice", () => {
    const ids = Array.from({ length: 30 }, (_, i) => getDailyListening(i + 1)?.episodeId);
    for (const id of ids) expect(existsSync(join(TABLES, `${id}.json`)), `${id} has a table`).toBe(true);
    expect(new Set(ids).size).toBe(30);
  });

  it("starts beginners on Section 1 tables", () => {
    for (let day = 1; day <= 10; day++) expect(getDailyListening(day)?.section).toBe(1);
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

  it("never asks the player to sound what it skips", () => {
    // The player jumps anything before `startAt - 0.5` and over each skip, so
    // a dictation line or a "Hear it again" clip there would never play.
    for (let day = 1; day <= 30; day++) {
      const { startAt, skips, sentences, clips } = getDailyListening(day)!;
      const starts = [...sentences.map((s) => s.start), ...Object.values(clips).map((c) => c.from)];
      for (const t of starts) {
        expect(t, `day ${day}`).toBeGreaterThanOrEqual(startAt - 0.5);
        for (const r of skips) expect(t >= r.start && t < r.end, `day ${day}: ${t} in a skip`).toBe(false);
      }
      for (const r of skips) expect(r.start).toBeGreaterThanOrEqual(startAt);
    }
  });

  it("can replay every question's answer", async () => {
    for (let day = 1; day <= 30; day++) {
      const { episodeId, clips } = getDailyListening(day)!;
      const { default: table } = await import(`@content/podcast/tables/${episodeId}.json`);
      expect(Object.keys(clips).sort()).toEqual(Object.keys(table.answers).sort());
      for (const c of Object.values(clips)) expect(c.to).toBeGreaterThan(c.from);
    }
  });
});
