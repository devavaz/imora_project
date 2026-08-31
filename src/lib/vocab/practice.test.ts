// @vitest-environment jsdom
/**
 * What the games record. Runs under jsdom because the log lives in
 * localStorage, beside the daily allowance and the rotation log.
 */
import { beforeEach, describe, expect, it } from "vitest";

import {
  bestFrom,
  noteStudied,
  practiceRound,
  practiceSnapshot,
  streakFrom,
  todayFrom,
  trendFrom,
} from "./practice";
import { dayStamp } from "./daily";
import { wordKey } from "./srs";

const store = new Map<string, string>();
Object.defineProperty(window, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
});

beforeEach(() => store.clear());

const round = (over: Partial<Parameters<typeof practiceRound>[0]> = {}) =>
  practiceRound({
    game: "true-false",
    focus: "all",
    length: "standard",
    asked: 10,
    attempts: 10,
    right: 6,
    correct: [],
    entries: {},
    ...over,
  });

/** Write a day directly, for the days a test cannot play through. */
function seedDay(daysAgo: number, row: Record<string, number>) {
  const raw = store.get("imora:vocab_practice_v1");
  const s = raw ? JSON.parse(raw) : { v: 1, log: {}, met: {}, best: {} };
  s.log[dayStamp(Date.now() - daysAgo * 86_400_000)] = row;
  store.set("imora:vocab_practice_v1", JSON.stringify(s));
}

describe("recording a round", () => {
  it("counts the round and the words", () => {
    const r = round();
    expect(r.rounds).toBe(1);
    expect(r.drilled).toBe(10);
    expect(todayFrom(practiceSnapshot())).toEqual({ rounds: 1, drilled: 10 });
  });

  it("accumulates across rounds", () => {
    round();
    const r = round({ asked: 12, attempts: 12, right: 12 });
    expect(r.rounds).toBe(2);
    expect(r.drilled).toBe(22);
  });

  it("keeps words drilled and answers given apart", () => {
    // A wrong pair in Match buys another go at a word already counted, so the
    // two numbers genuinely differ — and an accuracy on the wrong denominator
    // would report every Match round at 100%.
    round({ game: "match", asked: 10, attempts: 14, right: 10 });
    const t = trendFrom(practiceSnapshot());
    expect(t.drilled).toBe(10);
    expect(t.tried).toBe(14);
    expect(t.accuracy).toBeCloseTo(10 / 14);
  });
});

describe("the benchmark a round is measured against", () => {
  it("is null on a learner's first ever round", () => {
    // Read afterwards it would be the score benchmarking itself.
    expect(round().priorAccuracy).toBeNull();
  });

  it("is the week before this round, not including it", () => {
    round({ attempts: 10, right: 6 });
    expect(round({ attempts: 10, right: 10 }).priorAccuracy).toBeCloseTo(0.6);
    expect(trendFrom(practiceSnapshot()).accuracy).toBeCloseTo(16 / 20);
  });

  it("has nothing to report before anything is attempted", () => {
    expect(trendFrom(practiceSnapshot()).accuracy).toBeNull();
  });

  it("only looks back as far as it is asked to", () => {
    seedDay(9, { drilled: 10, tried: 10, right: 10 });
    expect(trendFrom(practiceSnapshot(), 7).accuracy).toBeNull();
    expect(trendFrom(practiceSnapshot(), 14).accuracy).toBe(1);
  });
});

describe("personal bests", () => {
  it("keeps the higher score", () => {
    expect(round({ right: 9, score: 9 }).isBest).toBe(true);
    const worse = round({ right: 4, score: 4 });
    expect(worse.isBest).toBe(false);
    expect(worse.best).toBe(9);
  });

  it("is kept per game, per focus and per length", () => {
    // A best is only a target while it is reachable: one global figure becomes
    // a wall the moment the learner narrows the corpus or shortens the clock.
    round({ game: "speed", focus: "all", length: "long", score: 21 });
    const s = practiceSnapshot();
    expect(bestFrom(s, "speed", "all", "long")).toBe(21);
    expect(bestFrom(s, "speed", "all", "short")).toBe(0);
    expect(bestFrom(s, "speed", "environment", "long")).toBe(0);
    expect(bestFrom(s, "match", "all", "long")).toBe(0);
  });
});

describe("met in play", () => {
  it("credits a word the schedule has never introduced", () => {
    round({ correct: ["ubiquitous"], entries: {} });
    round({ correct: ["ubiquitous"], entries: {} });
    expect(practiceSnapshot().met[wordKey("ubiquitous")]).toBe(2);
  });

  it("leaves a word already in a box alone", () => {
    // It has a real answer to "how well is this known"; a game's guess must
    // not sit beside it pretending to be a second one.
    round({
      correct: ["mitigate"],
      entries: { [wordKey("mitigate")]: { box: 3 } },
    });
    expect(practiceSnapshot().met[wordKey("mitigate")]).toBeUndefined();
  });
});

describe("the streak", () => {
  it("counts a day the learner only played games", () => {
    round();
    expect(streakFrom(practiceSnapshot())).toBe(1);
  });

  it("counts a day the learner only studied", () => {
    noteStudied();
    expect(streakFrom(practiceSnapshot())).toBe(1);
  });

  it("does not break just because today has not started", () => {
    // Otherwise the number reads zero every morning and reappears at
    // lunchtime, which teaches the learner not to trust it.
    seedDay(1, { seen: 4 });
    seedDay(2, { drilled: 20 });
    expect(streakFrom(practiceSnapshot())).toBe(2);
  });

  it("ends at the first missed day", () => {
    seedDay(1, { seen: 4 });
    seedDay(3, { seen: 4 });
    expect(streakFrom(practiceSnapshot())).toBe(1);
  });

  it("ignores a day with a row but no work in it", () => {
    seedDay(1, { rounds: 0, drilled: 0, seen: 0 });
    expect(streakFrom(practiceSnapshot())).toBe(0);
  });
});

describe("the day row", () => {
  it("keeps studying and drilling in separate columns", () => {
    // Retention is measured on scheduled reviews, and a matching game is not
    // one — but both count as turning up.
    noteStudied();
    round({ asked: 10 });
    const row = practiceSnapshot().log[dayStamp()];
    expect(row).toMatchObject({ seen: 1, drilled: 10, rounds: 1 });
  });

  it("does not lose the day's drilling when a card is graded", () => {
    // The phone learned this the expensive way: a rating path that rebuilt the
    // row from named keys erased a whole day of games every time.
    round({ asked: 10, attempts: 10, right: 7 });
    noteStudied();
    const row = practiceSnapshot().log[dayStamp()];
    expect(row).toMatchObject({ seen: 1, drilled: 10, rounds: 1, tried: 10, right: 7 });
  });

  it("drops days past the retention window", () => {
    seedDay(60, { seen: 4 });
    round();
    expect(
      practiceSnapshot().log[dayStamp(Date.now() - 60 * 86_400_000)],
    ).toBeUndefined();
  });
});

describe("reading", () => {
  it("survives a corrupt row", () => {
    store.set("imora:vocab_practice_v1", "{not json");
    expect(todayFrom(practiceSnapshot())).toEqual({ rounds: 0, drilled: 0 });
  });
});
