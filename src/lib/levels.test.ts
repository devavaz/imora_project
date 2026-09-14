/**
 * The level curve is hand-authored, so the properties it was authored *for*
 * are what a test can hold — not the numbers themselves, which are allowed to
 * be tuned. The two endpoints are the exception: "cheap to level early" and
 * "20,000 for the last one" are the product decisions the table exists to
 * express, so both are pinned.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import {
  MAX_LEVEL,
  MAX_LEVEL_XP,
  levelFromXp,
  levelThreshold,
  levelTitle,
} from "./levels";
import {
  MAX_TOTAL_BY_MODULE,
  MAX_XP_CLIENT_SCORED,
  MAX_XP_PER_SESSION,
  XP_PER_CORRECT_SERVER,
} from "./session-xp";
import { XP_PER_LESSON } from "./curriculum-core";

const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);

describe("level curve", () => {
  it("has fifteen levels, the last at 20,000 XP", () => {
    expect(MAX_LEVEL).toBe(15);
    expect(MAX_LEVEL_XP).toBe(20_000);
    expect(levelThreshold(MAX_LEVEL)).toBe(20_000);
  });

  it("every level is titled, and no title is used twice", () => {
    const titles = LEVELS.map(levelTitle);
    expect(titles.filter(Boolean)).toHaveLength(MAX_LEVEL);
    expect(new Set(titles).size).toBe(MAX_LEVEL);
  });

  it("climbs, and each level is wider than the last", () => {
    const gaps = LEVELS.slice(0, -1).map((l) => levelThreshold(l + 1) - levelThreshold(l));
    for (let i = 0; i < gaps.length; i++) {
      expect(gaps[i]).toBeGreaterThan(0);
      // Widening is the claim the landing page makes in words and in columns.
      if (i > 0) expect(`gap ${i + 1}: ${gaps[i]}`).toBe(`gap ${i + 1}: ${Math.max(gaps[i], gaps[i - 1])}`);
    }
  });

  it("puts the first levels inside a first session", () => {
    // Level 2 must be reachable by a reader who has done one small thing —
    // two lessons, or one drill. A first level that takes a week is a first
    // level nobody sees.
    expect(levelThreshold(2)).toBeLessThanOrEqual(XP_PER_LESSON * 2);
    // And it must stay within one sitting of a single drill. The drill cap was
    // 50 — exactly level 2 — until it was lowered to 40 to limit farming, and
    // nothing connected the two numbers, so the first level quietly moved out
    // of reach of a first drill. Two activities is the promise; more is not.
    expect(levelThreshold(2)).toBeLessThanOrEqual(MAX_XP_CLIENT_SCORED * 2);
    expect(levelThreshold(2)).toBeGreaterThan(MAX_XP_CLIENT_SCORED / 2);
    // One finished exam paper is MAX_XP_PER_SESSION, and it should be worth
    // more than one level.
    expect(levelFromXp(MAX_XP_PER_SESSION).level).toBeGreaterThanOrEqual(3);
    // Level 5 is the "easy" ceiling — a handful of sittings, not a season.
    expect(levelThreshold(5)).toBeLessThanOrEqual(MAX_XP_PER_SESSION * 3);
    // And the back half must be the opposite: the last level is a season.
    expect(MAX_LEVEL_XP).toBeGreaterThan(MAX_XP_PER_SESSION * 50);
  });

  it("reports the right level, title and progress at each threshold", () => {
    for (const level of LEVELS) {
      const at = levelFromXp(levelThreshold(level));
      expect(`L${level} @ threshold`).toBe(`L${at.level} @ threshold`);
      expect(at.title).toBe(levelTitle(level));
      expect(at.intoLevel).toBe(0);
      // One XP short of a threshold must still be the level below it.
      if (level > 1) expect(levelFromXp(levelThreshold(level) - 1).level).toBe(level - 1);
    }
  });

  it("caps at the top level instead of running off the table", () => {
    const top = levelFromXp(MAX_LEVEL_XP * 4);
    expect(top.level).toBe(MAX_LEVEL);
    expect(top.isMax).toBe(true);
    expect(top.pct).toBe(100);
    expect(top.title).toBe("IELTS Legend");
    // `span` is 0 at the cap, so nothing may divide by it unguarded.
    expect(top.span).toBe(0);
    expect(Number.isFinite(top.pct)).toBe(true);
  });

  it("handles junk XP the way a placeholder client-side counter must", () => {
    for (const junk of [0, -1, -9999, Number.NaN, 0.4]) {
      const info = levelFromXp(junk as number);
      expect(`${junk} → L${info.level}`).toBe(`${junk} → L1`);
      expect(info.pct).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("exam XP", () => {
  it("pays for every correct answer on the paper, not just the first half", () => {
    // The defect this rate was changed to fix: with a rate of 10 against a cap
    // of 200, the cap bound at 20 of 40 and a band 5.5 paper paid what a band
    // 9 paper did. The cap must not bind before a perfect paper.
    const questions = MAX_TOTAL_BY_MODULE.reading;
    expect(XP_PER_CORRECT_SERVER * questions).toBeLessThanOrEqual(MAX_XP_PER_SESSION);
    expect(XP_PER_CORRECT_SERVER * (questions - 1)).toBeLessThan(MAX_XP_PER_SESSION);
  });
});

describe("the landing page's XP columns", () => {
  it("draws levelThreshold's own first five gaps", () => {
    const src = readFileSync("src/components/landing/habit.tsx", "utf8");
    const drawn = src.match(/const gaps = \[([^\]]+)\]/)?.[1];
    const real = [1, 2, 3, 4, 5].map((l) => levelThreshold(l + 1) - levelThreshold(l));
    expect(drawn?.split(",").map((n) => Number(n.trim()))).toEqual(real);
  });
});
