import { describe, expect, it } from "vitest";
import { isAnswerCorrect, normalize, scoreGroup } from "./scoring";
import type { QuestionGroup } from "@/data/cambridge/types";

describe("normalize", () => {
  it("trims, lowercases, and collapses inner whitespace", () => {
    expect(normalize("  The  Water   Cycle ")).toBe("the water cycle");
  });

  it("keeps punctuation and digits intact", () => {
    expect(normalize("19th century")).toBe("19th century");
    expect(normalize("co-operate")).toBe("co-operate");
  });
});

describe("isAnswerCorrect", () => {
  it("rejects missing answers", () => {
    expect(isAnswerCorrect(undefined, "TRUE")).toBe(false);
    expect(isAnswerCorrect("TRUE", undefined)).toBe(false);
  });

  it("matches strings case- and whitespace-insensitively", () => {
    expect(isAnswerCorrect("not given", "NOT GIVEN")).toBe(true);
    expect(isAnswerCorrect("  water   cycle ", "water cycle")).toBe(true);
    expect(isAnswerCorrect("false", "TRUE")).toBe(false);
  });

  it("accepts any listed alternative when the key is an array", () => {
    expect(isAnswerCorrect("colour", ["color", "colour"])).toBe(true);
    expect(isAnswerCorrect("COLOR", ["color", "colour"])).toBe(true);
    expect(isAnswerCorrect("shade", ["color", "colour"])).toBe(false);
  });

  it("compares equal-length multi-selections as sets", () => {
    expect(isAnswerCorrect(["B", "A"], ["A", "B"])).toBe(true);
    expect(isAnswerCorrect(["a", "c"], ["A", "B"])).toBe(false);
  });

  it("scores multi-part form blanks (e.g. three working days) as a set", () => {
    // zim-1 T5 Q5: 5_____ , _____ and _____ → one mark if all three days match any order
    const key = ["Saturdays", "Tuesdays", "Fridays"];
    expect(isAnswerCorrect(["Tuesdays", "Fridays", "Saturdays"], key)).toBe(true);
    expect(isAnswerCorrect(["Saturdays", "Tuesdays", "Fridays"], key)).toBe(true);
    expect(isAnswerCorrect(["Saturdays", "Tuesdays", ""], key)).toBe(false);
    expect(isAnswerCorrect(["Saturdays", "Wednesdays", "Fridays"], key)).toBe(false);
  });

  it("falls back to alt-answer mode for mismatched lengths", () => {
    // Key lists two accepted alternates; user typed one of them.
    expect(isAnswerCorrect(["colour"], ["color", "colour"])).toBe(true);
    expect(isAnswerCorrect(["shade"], ["color", "colour"])).toBe(false);
  });

  it("accepts an array user answer against a single-string key", () => {
    expect(isAnswerCorrect(["TRUE"], "true")).toBe(true);
    expect(isAnswerCorrect(["FALSE"], "true")).toBe(false);
  });
});

function group(overrides: Partial<QuestionGroup>): QuestionGroup {
  return {
    range: [1, 3],
    type: "sentence_completion",
    instructions: "",
    items: [],
    ...overrides,
  };
}

describe("scoreGroup", () => {
  it("awards one mark per correct answer for standard groups", () => {
    const g = group({ range: [1, 3] });
    const user = { 1: "harbour", 2: "wrong", 3: "1912" };
    const key = { 1: "HARBOUR", 2: "granite", 3: "1912" };
    expect(scoreGroup(g, user, key)).toBe(2);
  });

  it("awards intersection marks for multiple_choice_multi", () => {
    const g = group({ range: [21, 22], type: "multiple_choice_multi" });
    // Selection is mirrored across the range and stored at the first qNum.
    const user = { 21: ["A", "C"], 22: ["A", "C"] };
    const key = { 21: ["A", "B"], 22: ["A", "B"] };
    expect(scoreGroup(g, user, key)).toBe(1);
  });

  it("ignores duplicate picks and caps marks at the group size", () => {
    const g = group({ range: [21, 22], type: "multiple_choice_multi" });
    const user = { 21: ["a", "A", "B", "b"] };
    const key = { 21: ["A", "B"] };
    expect(scoreGroup(g, user, key)).toBe(2);
  });

  it("scores zero when nothing was answered", () => {
    const g = group({ range: [1, 3] });
    expect(scoreGroup(g, {}, { 1: "x", 2: "y", 3: "z" })).toBe(0);
  });
});
