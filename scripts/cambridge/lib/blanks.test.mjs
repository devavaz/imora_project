import { describe, expect, it } from "vitest";
import {
  normalizeBlanks,
  numberedBlankSet,
  coverageReport,
  blankTokenCount,
} from "./blanks.mjs";
import { canonicalizeType, VALID_QUESTION_TYPES } from "./schema.mjs";
import { validateTest } from "./validate.mjs";
import { normalizeTest } from "./normalize.mjs";
import { scaffoldTest } from "./scaffold.mjs";

describe("normalizeBlanks", () => {
  it("canonicalizes numbered gaps", () => {
    expect(normalizeBlanks("Level: 2 _____")).toBe("Level: 2_____");
    expect(normalizeBlanks("(3).....")).toBe("3_____");
    expect(normalizeBlanks("_____ (4)")).toBe("4_____");
    expect(normalizeBlanks("1 O _____")).toBe("10_____");
  });

  it("preserves stem ellipses (not MCQ fill-in blanks)", () => {
    // Incomplete MCQ / matching stems use "..." — must NOT become _____
    // or the reading UI swaps A–D radios for a word-bank fill-in.
    expect(normalizeBlanks("the human brain has ...")).toBe("the human brain has ...");
    expect(normalizeBlanks("the purpose of the author is …")).toBe(
      "the purpose of the author is …",
    );
    expect(normalizeBlanks("is becoming ...")).toBe("is becoming ...");
  });

  it("does not treat years as question-number blanks", () => {
    // "In 2006 _____" must stay year + unnumbered blank (answer is a law name),
    // not "In 2006_____" which the UI binds as question 2006.
    expect(normalizeBlanks("In 2006 _____ has set a hard target")).toBe(
      "In 2006 _____ has set a hard target",
    );
    expect(normalizeBlanks("In 2006_____ has set a hard target")).toBe(
      "In 2006 _____ has set a hard target",
    );
  });
});

describe("coverageReport", () => {
  it("detects full numbered coverage", () => {
    const ctx = "A 1_____ B 2_____ C 3_____";
    const r = coverageReport(ctx, [1, 3]);
    expect(r.ok).toBe(true);
    expect(r.fullNumbered).toBe(true);
    expect(r.missing).toEqual([]);
  });

  it("flags missing numbers", () => {
    const ctx = "only 1_____ here";
    const r = coverageReport(ctx, [1, 3]);
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual([2, 3]);
  });
});

describe("canonicalizeType", () => {
  it("maps aliases", () => {
    expect(canonicalizeType("classification")).toBe("matching_features");
    expect(canonicalizeType("matching")).toBe("matching_features");
    expect(canonicalizeType("sentence_endings")).toBe("matching_sentence_endings");
    expect(canonicalizeType("form")).toBe("form_completion");
    expect(canonicalizeType("form_completion")).toBe("form_completion");
    expect(VALID_QUESTION_TYPES.has(canonicalizeType("tfng"))).toBe(true);
  });
});

describe("validate + normalize scaffold", () => {
  it("scaffold fails validation until filled", () => {
    const t = scaffoldTest("cambridge-99", 1);
    const r = validateTest(t);
    expect(r.ok).toBe(false);
    expect(r.errors).toBeGreaterThan(0);
  });

  it("normalize rewrites type aliases", () => {
    const t = scaffoldTest("cambridge-99", 1);
    t.reading[0].groups[0].type = "classification";
    t.reading[0].groups[0].context = "x 1_____ y 2_____";
    // fake range items still stub
    const { test: next, changes } = normalizeTest(t);
    expect(next.reading[0].groups[0].type).toBe("matching_features");
    expect(changes.some((c) => c.includes("type"))).toBe(true);
  });
});

describe("numberedBlankSet", () => {
  it("finds blanks", () => {
    expect([...numberedBlankSet("7_____ and 8_____", 1, 40)].sort()).toEqual([7, 8]);
    expect(blankTokenCount("a _____ b _____")).toBe(2);
  });
});
