import { describe, expect, it } from "vitest";

import {
  MAX_INTENTS,
  mergeIntents,
  sameIntents,
  sanitizeIntentMap,
  shortlistIds,
  type IntentMap,
} from "./intent-core";

describe("sanitizeIntentMap", () => {
  it("keeps the three valid marks and drops everything else", () => {
    expect(
      sanitizeIntentMap({
        "qa-tester": "goal",
        "backend-dev": "interested",
        "data-entry": "no",
        "made-up": "maybe",
        "also-made-up": 3,
      }),
    ).toEqual({ "qa-tester": "goal", "backend-dev": "interested", "data-entry": "no" });
  });

  it("refuses anything that is not a job id", () => {
    expect(
      sanitizeIntentMap({
        "Qa-Tester": "goal",
        "path/traversal": "goal",
        "-leading": "goal",
        "": "goal",
        [`${"x".repeat(200)}`]: "goal",
      }),
    ).toEqual({});
  });

  it("is empty for junk, not a throw", () => {
    for (const raw of [null, undefined, 7, "goal", [], ["goal"]]) {
      expect(sanitizeIntentMap(raw)).toEqual({});
    }
  });

  it("caps the map, dropping dismissals before choices", () => {
    const raw: Record<string, string> = {};
    for (let i = 0; i < MAX_INTENTS; i += 1) raw[`no-job-${i}`] = "no";
    for (let i = 0; i < 5; i += 1) raw[`goal-job-${i}`] = "goal";

    const out = sanitizeIntentMap(raw);
    expect(Object.keys(out)).toHaveLength(MAX_INTENTS);
    // Every goal survives; the overflow came out of the "no" pile.
    for (let i = 0; i < 5; i += 1) expect(out[`goal-job-${i}`]).toBe("goal");
  });

  it("leaves order alone when the map is under the cap", () => {
    const out = sanitizeIntentMap({ b: "no", a: "goal", c: "interested" });
    expect(Object.keys(out)).toEqual(["b", "a", "c"]);
  });
});

describe("mergeIntents", () => {
  it("takes the union of both sides", () => {
    expect(mergeIntents({ a: "goal" }, { b: "interested" })).toEqual({
      a: "goal",
      b: "interested",
    });
  });

  it("lets the device win a disagreement", () => {
    // The reader just tapped "no" on a job the account still calls a goal.
    expect(mergeIntents({ a: "goal" }, { a: "no" })).toEqual({ a: "no" });
  });

  it("sanitises what it merges", () => {
    expect(mergeIntents({ a: "bogus" } as unknown as IntentMap, { b: "goal" })).toEqual({
      b: "goal",
    });
  });
});

describe("sameIntents", () => {
  it("compares by value, not reference", () => {
    expect(sameIntents({ a: "goal" }, { a: "goal" })).toBe(true);
    expect(sameIntents({ a: "goal" }, { a: "no" })).toBe(false);
    expect(sameIntents({ a: "goal" }, { a: "goal", b: "no" })).toBe(false);
    expect(sameIntents({}, {})).toBe(true);
  });
});

describe("shortlistIds", () => {
  it("puts goals first and never lists a dismissal", () => {
    expect(
      shortlistIds({
        "interested-1": "interested",
        "dismissed-1": "no",
        "goal-1": "goal",
        "interested-2": "interested",
        "goal-2": "goal",
      }),
    ).toEqual(["goal-1", "goal-2", "interested-1", "interested-2"]);
  });

  it("is empty when the reader has only dismissed things", () => {
    expect(shortlistIds({ a: "no", b: "no" })).toEqual([]);
  });
});
