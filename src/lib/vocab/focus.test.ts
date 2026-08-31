// @vitest-environment jsdom
/**
 * The focus: the policy both apps share, and the web's half of the storage.
 *
 * Runs under jsdom (this file only) because the setting lives in
 * localStorage, like the daily allowance and the rotation log.
 */
import { beforeEach, describe, expect, it } from "vitest";

import {
  DEFAULT_FOCUS,
  LENGTHS,
  LENGTH_COST,
  LENGTH_LABEL,
  ROUND,
  focusSnapshot,
  isDynamicFocus,
  isInFlight,
  isWeak,
  markIntroDone,
  roundWords,
  setFocusId,
  setRoundLength,
} from "./focus";
import { MASTERED_BOX, type VocabProgressEntry } from "./srs";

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

const entry = (over: Partial<VocabProgressEntry> = {}): VocabProgressEntry => ({
  box: 1,
  dueAt: 0,
  lapses: 0,
  state: "learning",
  updatedAt: 0,
  ...over,
});

describe("round sizes", () => {
  const GAMES = ["match", "memory", "speed", "true-false", "collocations"] as const;

  it("gives every game a dealable number at every length", () => {
    for (const l of LENGTHS) {
      // Match and Memory deal boards of five; half a board is not a thing.
      expect(ROUND.match[l]).toBeGreaterThanOrEqual(1);
      expect(ROUND.memory[l]).toBeGreaterThanOrEqual(1);
      expect(Number.isInteger(ROUND.match[l])).toBe(true);
      expect(Number.isInteger(ROUND.memory[l])).toBe(true);
      // A lie needs a borrowed meaning, and `buildVerdictItems` alternates —
      // an odd count comes out lopsided.
      expect(ROUND["true-false"][l] % 2).toBe(0);
      expect(ROUND.speed[l]).toBeGreaterThanOrEqual(30);
      for (const g of GAMES) expect(roundWords(g, l)).toBeGreaterThanOrEqual(4);
    }
  });

  it("makes longer mean more, in every game", () => {
    for (const g of GAMES) {
      expect(ROUND[g].short).toBeLessThan(ROUND[g].standard);
      expect(ROUND[g].standard).toBeLessThan(ROUND[g].long);
    }
  });

  it("labels and costs every length", () => {
    for (const l of LENGTHS) {
      expect(LENGTH_LABEL[l]).toBeTruthy();
      expect(LENGTH_COST[l]).toMatch(/min/);
    }
  });
});

describe("the two computed sets", () => {
  it("calls a lapsed word weak, and a mastered one not", () => {
    expect(isWeak(entry({ box: 3, lapses: 1 }))).toBe(true);
    // Box five is a thirty-day interval. A set called "weak" that deals words
    // the learner demonstrably owns stops being believed.
    expect(isWeak(entry({ box: MASTERED_BOX, lapses: 4 }))).toBe(false);
  });

  it("calls an early-box word weak even before it has lapsed", () => {
    expect(isWeak(entry({ box: 2, lapses: 0 }))).toBe(true);
    expect(isWeak(entry({ box: 4, lapses: 0 }))).toBe(false);
  });

  it("leaves words never met alone", () => {
    expect(isWeak(undefined)).toBe(false);
    expect(isWeak(entry({ box: 0 }))).toBe(false);
    expect(isInFlight(undefined)).toBe(false);
    expect(isInFlight(entry({ box: 0 }))).toBe(false);
  });

  it("counts everything short of mastered as in flight", () => {
    expect(isInFlight(entry({ box: 1 }))).toBe(true);
    expect(isInFlight(entry({ box: MASTERED_BOX }))).toBe(false);
  });

  it("knows which ids are computed", () => {
    expect(isDynamicFocus("weak")).toBe(true);
    expect(isDynamicFocus("flight")).toBe(true);
    expect(isDynamicFocus("all")).toBe(false);
    expect(isDynamicFocus("environment")).toBe(false);
  });
});

describe("storage", () => {
  it("starts on the whole corpus, with the intro unseen", () => {
    const s = focusSnapshot();
    expect(s.id).toBe(DEFAULT_FOCUS.id);
    expect(s.length).toBe(DEFAULT_FOCUS.length);
    expect(s.introDone).toBe(false);
  });

  it("keeps the intro flag when the focus or the length moves", () => {
    markIntroDone();
    setFocusId("environment");
    setRoundLength("long");
    const s = focusSnapshot();
    expect(s).toMatchObject({ id: "environment", length: "long", introDone: true });
  });

  it("shows the intro once, whether or not anything was picked", () => {
    markIntroDone();
    markIntroDone();
    expect(focusSnapshot().introDone).toBe(true);
  });

  it("refuses a stored length that is not one of the three", () => {
    // A bad value would index ROUND to undefined and deal a round of NaN
    // cards, which is a blank screen rather than an error.
    store.set(
      "imora:vocab_focus_v1",
      JSON.stringify({ id: "environment", length: "epic", introDone: true }),
    );
    expect(focusSnapshot().length).toBe(DEFAULT_FOCUS.length);
    expect(focusSnapshot().id).toBe("environment");
  });

  it("survives a corrupt row", () => {
    store.set("imora:vocab_focus_v1", "{not json");
    expect(focusSnapshot().id).toBe("all");
  });

  it("keeps a stable snapshot identity between writes", () => {
    // `useSyncExternalStore` re-renders on every changed reference; a fresh
    // object each read would be an infinite loop.
    expect(focusSnapshot()).toBe(focusSnapshot());
    setFocusId("health");
    expect(focusSnapshot().id).toBe("health");
    expect(focusSnapshot()).toBe(focusSnapshot());
  });
});
