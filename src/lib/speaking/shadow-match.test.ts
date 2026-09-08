import { describe, expect, it } from "vitest";
import { matchShadow, shadowVerdict, voicedMask, type LevelSample, type WordMark } from "./shadow-match";

/** A model reading `n` words at `spacing` seconds each. */
function model(n: number, spacing = 0.4): WordMark[] {
  return Array.from({ length: n }, (_, i) => ({ index: i, t: i * spacing }));
}

/**
 * A reader's microphone track, sampled at 50Hz, voicing during `spans`
 * (seconds) and quiet elsewhere. Room tone is never zero, which is exactly
 * why the gate has to be adaptive.
 */
function mic(endT: number, spans: readonly [number, number][]): LevelSample[] {
  const out: LevelSample[] = [];
  for (let t = 0; t <= endT; t += 0.02) {
    const on = spans.some(([a, b]) => t >= a && t < b);
    out.push({ t, v: (on ? 0.55 : 0.04) + (t * 977) % 0.01 });
  }
  return out;
}

describe("voicedMask", () => {
  it("separates voice from room tone at any recording level", () => {
    const loud = voicedMask(mic(4, [[1, 3]]));
    const quiet = voicedMask(mic(4, [[1, 3]]).map((s) => ({ ...s, v: s.v * 0.04 })));
    expect(loud.filter(Boolean).length).toBeGreaterThan(80);
    expect(quiet).toEqual(loud);
  });

  it("calls a silent clip silent rather than calling it all speech", () => {
    expect(voicedMask(mic(4, [])).some(Boolean)).toBe(false);
  });
});

describe("matchShadow", () => {
  const WORDS = 10;
  const SPACING = 0.4;
  const END = WORDS * SPACING;

  it("measures how late the reader joined in", () => {
    const m = matchShadow(model(WORDS, SPACING), mic(END + 2, [[0.9, END + 0.9]]), END);
    expect(m.startLag).toBeCloseTo(0.9, 1);
  });

  it("reports no delay when the reader started with the model", () => {
    const m = matchShadow(model(WORDS, SPACING), mic(END + 1, [[0, END]]), END);
    expect(m.startLag).toBeLessThan(0.1);
    expect(m.coverage).toBeGreaterThan(0.9);
  });

  // Being half a beat behind is the drill working, not failing — a
  // zero-tolerance comparison would mark a textbook shadow as a miss on every
  // word.
  it("does not punish a reader who trails the model by a normal amount", () => {
    const m = matchShadow(model(WORDS, SPACING), mic(END + 1, [[0.3, END + 0.3]]), END);
    expect(m.coverage).toBeGreaterThan(0.9);
  });

  // The whole reason this file exists: saying every word two seconds late is
  // a perfect transcript and a failed shadow.
  it("does not reward a reader who waited and then repeated", () => {
    const m = matchShadow(model(WORDS, SPACING), mic(END + 4, [[END, END * 2]]), END);
    expect(m.coverage).toBeLessThan(0.5);
  });

  it("marks the stretch the reader dropped out of", () => {
    // The gap has to be longer than `maxLag`, or the assertion is testing the
    // wrong thing: the matcher is free to slide the whole timeline, so a
    // silence shorter than the sweep can legitimately be filled by shifting,
    // and asserting which words miss at an unknown offset is a test of the
    // arithmetic rather than of the behaviour. Sixteen words at 0.4s with a
    // 2.8s hole is unambiguous at any lag the sweep can reach.
    const N = 16;
    const end = N * SPACING;
    const m = matchShadow(
      model(N, SPACING),
      mic(end + 1, [[0, 4 * SPACING], [11 * SPACING, end]]),
      end,
    );
    expect(m.words.slice(0, 3).every(Boolean)).toBe(true);
    expect(m.words.slice(5, 10).some(Boolean)).toBe(false);
    expect(m.coverage).toBeLessThan(0.8);
  });

  it("scores a silent run at zero rather than crashing or flattering it", () => {
    const m = matchShadow(model(WORDS, SPACING), mic(END + 1, []), END);
    expect(m.thin).toBe(false);
    expect(m.coverage).toBe(0);
    expect(m.startLag).toBeNull();
    expect(m.words.every((w) => !w)).toBe(true);
  });

  // Firefox fires no `onboundary`, so there is no model timeline at all.
  it("reports thin rather than guessing when the model has no timeline", () => {
    expect(matchShadow([], mic(4, [[0, 4]]), 4).thin).toBe(true);
    expect(matchShadow(model(2, SPACING), mic(4, [[0, 4]]), 4).thin).toBe(true);
  });

  it("returns one mark per model word", () => {
    const m = matchShadow(model(WORDS, SPACING), mic(END + 1, [[0.2, END]]), END);
    expect(m.words).toHaveLength(WORDS);
  });
});

describe("shadowVerdict", () => {
  const base = { startLag: 0.3, coverage: 0.9, words: [], thin: false };

  it("praises a close, complete run", () => {
    expect(shadowVerdict(base).tone).toBe("good");
  });

  it("calls out a reader who listened first and then repeated", () => {
    expect(shadowVerdict({ ...base, startLag: 1.6 }).title).toContain("late");
  });

  it("says nothing about the start when the reader never spoke", () => {
    expect(shadowVerdict({ ...base, startLag: null }).title).not.toContain("late");
  });

  // Coverage is checked first: a reader who barely spoke has no start worth
  // coaching, and "you joined in late" is the wrong note to leave them with.
  it("raises near-silence before it comments on timing", () => {
    expect(shadowVerdict({ ...base, coverage: 0.2, startLag: 2 }).title).toBe("Mostly listening");
  });

  it("says plainly when the browser gave it nothing to compare", () => {
    expect(shadowVerdict({ ...base, thin: true }).tone).toBe("warn");
  });
});
