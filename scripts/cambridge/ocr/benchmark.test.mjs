import { describe, expect, it } from "vitest";
import { scorePage, splitPages, tokenDistance } from "./benchmark.mjs";

describe("tokenDistance", () => {
  it("is 0 for identical sequences", () => {
    expect(tokenDistance(["a", "b", "c"], ["a", "b", "c"])).toBe(0);
  });

  it("counts one edit per differing token", () => {
    expect(tokenDistance(["a", "b", "c"], ["a", "x", "c"])).toBe(1);
    expect(tokenDistance(["a", "b"], [])).toBe(2);
  });
});

describe("scorePage", () => {
  const truth = "the fuel cell represents the future of automotive transport says peter brewer";

  it("scores a perfect reading as 1 on both metrics", () => {
    const s = scorePage(truth, truth);
    expect(s.wordF1).toBe(1);
    expect(s.sequence).toBe(1);
  });

  it("separates word accuracy from reading order", () => {
    // This is the whole reason two metrics exist: a pipeline that crops columns
    // at width/2 recovers every word and puts them in an order that means
    // nothing. wordF1 alone would call that a success.
    const shuffled = truth.split(" ").reverse().join(" ");
    const s = scorePage(truth, shuffled);
    expect(s.wordF1).toBe(1);
    expect(s.sequence).toBeLessThan(0.4);
  });

  it("penalises text the candidate never read", () => {
    expect(scorePage(truth, "the fuel cell").recall).toBeLessThan(0.5);
  });

  it("handles an empty candidate", () => {
    expect(scorePage(truth, "").sequence).toBe(0);
  });
});

describe("splitPages", () => {
  it("splits on the page markers the pipeline writes", () => {
    const pages = splitPages("\n\n===== PAGE 7 =====\nalpha\n\n\n===== PAGE 8 =====\nbravo\n");
    expect(pages.map((p) => p.page)).toEqual(["7", "8"]);
    expect(pages[0].text.trim()).toBe("alpha");
  });

  it("neutralises the legacy column marker so old runs stay comparable", () => {
    expect(splitPages("===== PAGE 1 =====\nleft\n---COL---\nright")[0].text).not.toMatch(/---COL---/);
  });
});
