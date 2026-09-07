/**
 * Guards on the answer-key balance maths and, more importantly, on the corpus:
 * a drill set a student can beat by always answering B is a defect the build
 * should catch, the same way `validate-visual` catches a map keyed A B C D E.
 */
import { describe, expect, it } from "vitest";

import {
  balanceVerdict,
  chiSquare,
  isOrderedOptionSet,
  keyPositions,
  poolFor,
  tally,
} from "./key-balance.mjs";
import { listeningDrills } from "./drill-corpus.mjs";

const opts = (...texts) =>
  texts.map((t, i) => ({ label: String.fromCharCode(65 + i), text: t }));

describe("pool detection", () => {
  it("reads options off the item, then the shared group pool", () => {
    const item = { number: 1, options: opts("a", "b", "c") };
    expect(poolFor({ choices: opts("x", "y") }, item)).toEqual(["A", "B", "C"]);
    expect(poolFor({ choices: opts("x", "y") }, { number: 1 })).toEqual(["A", "B"]);
  });

  it("ignores completion answers and roman-numbered headings", () => {
    expect(poolFor({}, { number: 1 })).toBeNull();
    const headings = {
      type: "matching_headings",
      items: [{ number: 1 }],
      choices: [{ label: "i", text: "one" }, { label: "ii", text: "two" }],
    };
    expect(keyPositions(headings, { 1: "i" })).toEqual([]);
  });
});

describe("key positions", () => {
  it("counts one decision per multi group, not one per slot", () => {
    const group = {
      type: "multiple_choice_multi",
      items: [{ number: 1 }, { number: 2 }],
      choices: opts("a", "b", "c", "d", "e"),
    };
    // The same pair is stored against every slot in the range.
    const positions = keyPositions(group, { 1: ["B", "D"], 2: ["B", "D"] });
    expect(positions).toHaveLength(1);
    expect(positions[0].indexes).toEqual([1, 3]);
  });
});

describe("chi-square verdict", () => {
  it("passes a flat key and fails a lopsided one", () => {
    expect(balanceVerdict({ counts: [30, 30, 30], n: 90 }).level).toBe("ok");
    // The listening corpus as found: B on 45% of 267 three-option questions.
    const skewed = balanceVerdict({ counts: [85, 120, 62], n: 267 });
    expect(skewed.level).toBe("error");
    expect(chiSquare([85, 120, 62])).toBeGreaterThan(skewed.crit01);
  });

  it("will not call a small sample skewed", () => {
    expect(balanceVerdict({ counts: [8, 1, 1], n: 10 }).level).toBe("skip");
  });
});

describe("ordered option sets stay put", () => {
  it("recognises a clock or a price ladder", () => {
    expect(isOrderedOptionSet(opts("4.00 pm", "5.00 pm", "5.30 pm"))).toBe(true);
    expect(isOrderedOptionSet(opts("£10", "£15", "£20"))).toBe(true);
  });

  it("leaves ordinary prose reorderable", () => {
    expect(
      isOrderedOptionSet(opts("to save money", "to cut waste", "to teach repair")),
    ).toBe(false);
  });
});

describe("the shipped corpus", () => {
  // The listening manifest — the half of the corpus a test can read without a
  // database. The reading corpus lives only in Neon and is checked by
  // `npm run drills:validate-keys`, which needs DATABASE_URL. It used to be
  // judged here from a directory of authoring files, which said
  // `matching_sentence_endings` was flat while its last five options were
  // near-dead across the live set — a wrong answer, confidently.
  const buckets = [
    ...tally(listeningDrills().map((d) => ({ ...d, skill: "listening" }))).entries(),
  ];

  it("has no question type a student can beat by always picking one letter", () => {
    const skewed = buckets
      .filter(([, b]) => balanceVerdict(b).level === "error")
      .map(([k, b]) => `${k} → ${b.counts.join("/")}`);
    expect(skewed).toEqual([]);
  });
});
