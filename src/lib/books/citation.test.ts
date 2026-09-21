import { describe, expect, it } from "vitest";
import {
  flattenTypography,
  formatCitation,
  markSpan,
  parseCitation,
  spanIsVerbatim,
} from "./citation";

describe("parseCitation", () => {
  it("reads an item citation", () => {
    expect(parseCitation("drill:rd-tfng-immune-system#5")).toEqual({
      kind: "item",
      drillId: "rd-tfng-immune-system",
      number: 5,
    });
  });

  it("reads a set citation", () => {
    expect(parseCitation("drill:rd-tfng-immune-system")).toEqual({
      kind: "set",
      drillId: "rd-tfng-immune-system",
    });
  });

  it("rejects a question number outside a paper", () => {
    expect(parseCitation("drill:x#0")).toBeNull();
    expect(parseCitation("drill:x#41")).toBeNull();
  });

  it("rejects anything that is not a citation", () => {
    expect(parseCitation("rd-tfng-immune-system#5")).toBeNull();
    expect(parseCitation("drill:has spaces#1")).toBeNull();
    expect(parseCitation("")).toBeNull();
  });

  it("round-trips through formatCitation", () => {
    expect(parseCitation(formatCitation("abc", 3))).toEqual({
      kind: "item",
      drillId: "abc",
      number: 3,
    });
    expect(parseCitation(formatCitation("abc"))).toEqual({ kind: "set", drillId: "abc" });
  });
});

describe("flattenTypography", () => {
  it("folds quotes, dashes and whitespace but not words", () => {
    expect(flattenTypography("“the’s—run on\n  here”")).toBe(
      '"the\'s-run on here"',
    );
  });
});

describe("spanIsVerbatim", () => {
  const passage =
    "The innate immune system, which provides immediate defense against infection, is first.";

  it("accepts a span copied exactly", () => {
    expect(
      spanIsVerbatim("which provides immediate defense against infection", passage),
    ).toBe(true);
  });

  it("accepts a span that differs only in typography", () => {
    expect(
      spanIsVerbatim("which provides   immediate\ndefense against infection", passage),
    ).toBe(true);
  });

  it("rejects a span that was tidied", () => {
    // "immediate" dropped — the kind of paraphrase a model produces when asked
    // to quote, and the exact failure this check exists to catch.
    expect(spanIsVerbatim("which provides defense against infection", passage)).toBe(false);
  });

  it("rejects an empty span rather than matching everything", () => {
    expect(spanIsVerbatim("   ", passage)).toBe(false);
  });
});

describe("markSpan", () => {
  it("cuts the paragraph into three around the evidence", () => {
    const got = markSpan("A B C", "B");
    expect(got).toEqual({ before: "A ", match: "B", after: " C" });
  });

  it("returns null rather than throwing when the quotation has drifted", () => {
    expect(markSpan("A B C", "Z")).toBeNull();
  });
});
