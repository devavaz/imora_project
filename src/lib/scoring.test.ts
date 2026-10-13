import { describe, expect, it } from "vitest";
import { expandKey, isAnswerCorrect, normalize, scoreGroup } from "./scoring";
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

describe("expandKey — answer-key notation", () => {
  it("is the identity on a plain key", () => {
    expect(expandKey("Not Given")).toEqual(["not given"]);
  });

  it("treats (word) as optional and // or ' / ' as whole alternatives", () => {
    expect(expandKey("(the) harbour / harbor")).toEqual(["the harbour", "harbour", "harbor"]);
    expect(expandKey("door broken // broken door")).toEqual(["door broken", "broken door"]);
  });

  it("expands an attached optional suffix and a hyphen as a space", () => {
    expect(expandKey("waterfall(s) // water fall(s) // water-fall(s)")).toEqual([
      "waterfalls",
      "waterfall",
      "water falls",
      "water fall",
    ]);
  });

  it("alternates one word at a time on an inline slash", () => {
    expect(expandKey("4/four sides")).toEqual(["4 sides", "four sides"]);
    expect(expandKey("(£)115")).toEqual(["£115", "115"]);
    expect(expandKey("two/2 weeks'/wks'")).toEqual(["two weeks'", "two wks'", "2 weeks'", "2 wks'"]);
  });

  /**
   * A bracket beside a bracket is a word boundary, not an attachment.
   * `(overseas)(student(s'))(tuition) fees` is cambridge-3 test-2's real key;
   * gluing the groups produced "overseasstudents'tuition fees" and marked a
   * candidate who wrote the phrase out in full wrong.
   */
  it("keeps adjacent optional groups as separate words", () => {
    const v = expandKey("(overseas)(student(s'))(tuition) fees");
    expect(v).toContain("overseas students' tuition fees");
    expect(v).toContain("fees");
    expect(v.some((x) => x.includes("overseasstudent"))).toBe(false);
  });

  it("binds a currency symbol to its amount however the key spaces it", () => {
    // cambridge-3 test-1 writes the symbol as its own optional group.
    const v = expandKey("(£) 250 (pounds) (to) (£) (about) 500 (pounds)");
    expect(v).toContain("£250 to £500");
    expect(v).toContain("250 to 500");
  });
});

describe("isAnswerCorrect", () => {
  it("accepts every spelling a notated string key allows", () => {
    expect(isAnswerCorrect("harbour", "(the) harbour / harbor")).toBe(true);
    expect(isAnswerCorrect("the harbor", "(the) harbour / harbor")).toBe(false);
    expect(isAnswerCorrect("Harbor", "(the) harbour / harbor")).toBe(true);
    expect(isAnswerCorrect("broken door", "door broken // broken door")).toBe(true);
    expect(isAnswerCorrect("water-falls", "waterfall(s) // water fall(s)")).toBe(true);
    expect(isAnswerCorrect("115", "(£)115")).toBe(true);
    expect(isAnswerCorrect("port", "(the) harbour / harbor")).toBe(false);
  });

  it("marks the real corpus keys that once failed", () => {
    expect(isAnswerCorrect("overseas students' tuition fees", "(overseas)(student(s')) (tuition) fees")).toBe(true);
    expect(isAnswerCorrect("£250 to £500", "(£) 250 (pounds) (to) (£) (about) 500 (pounds)")).toBe(true);
    expect(isAnswerCorrect("the student noticeboards", "(the) (student) noticeboard(s)")).toBe(true);
    expect(isAnswerCorrect("cooperative", "rural co(-)operative")).toBe(false);
    expect(isAnswerCorrect("rural cooperative", "rural co(-)operative")).toBe(true);
    expect(isAnswerCorrect("answering the phone", "answer(ing) (the) phone")).toBe(true);
  });

  it("still matches a key in an array that carries notation", () => {
    expect(isAnswerCorrect("musical instruments", ["(musical) instruments"])).toBe(true);
    expect(isAnswerCorrect("water.", "water")).toBe(true);
  });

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

  it("gives typed parts the latitude of a single box", () => {
    // cambridge-6 T1 Q7: from 7_____ to _____
    const key = ["10(am)", "4.30(pm)"];
    expect(isAnswerCorrect(["10", "4.30"], key)).toBe(true);
    expect(isAnswerCorrect(["4.30pm", "10am"], key)).toBe(true);
    expect(isAnswerCorrect(["10", "10"], key)).toBe(false);
    expect(isAnswerCorrect(["10", "5"], key)).toBe(false);
  });

  it("accepts parts typed against a key written as one phrase", () => {
    expect(isAnswerCorrect(["March", "May"], "March to May")).toBe(true);
    expect(isAnswerCorrect(["March", "June"], "March to May")).toBe(false);
    expect(isAnswerCorrect(["250", "500"], ["250-500", "250 to 500", "£250 to £500"])).toBe(true);
    expect(isAnswerCorrect(["250", ""], ["250-500", "250 to 500", "£250 to £500"])).toBe(false);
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

  it("reads a multiple_choice_multi key stored one letter per question", () => {
    // barrons-3 test-3 reading 8-10 stores { 8: "B", 9: "D", 10: "E" };
    // only reading key[8] scored a perfect selection 1 of 3.
    const g = group({ range: [8, 10], type: "multiple_choice_multi" });
    const user = { 8: ["E", "B", "D"], 9: ["E", "B", "D"], 10: ["E", "B", "D"] };
    expect(scoreGroup(g, user, { 8: "B", 9: "D", 10: "E" })).toBe(3);
    expect(scoreGroup(g, { 8: ["B", "A", "C"] }, { 8: "B", 9: "D", 10: "E" })).toBe(1);
  });

  it("scores zero when nothing was answered", () => {
    const g = group({ range: [1, 3] });
    expect(scoreGroup(g, {}, { 1: "x", 2: "y", 3: "z" })).toBe(0);
  });
});

describe("punctuation the candidate is not required to reproduce", () => {
  // Every case here is a real stored key. The comma ones were marked wrong
  // until `comparable` stopped demanding the mark: a key of "continuous,
  // stable electrical current" required the comma, and "30,000" required the
  // separator, so the same words typed plainly scored nothing.
  it("accepts a comma between words, present or absent, on either side", () => {
    expect(isAnswerCorrect("continuous stable electrical current", "continuous, stable electrical current")).toBe(true);
    expect(isAnswerCorrect("continuous, stable electrical current", "continuous stable electrical current")).toBe(true);
    expect(isAnswerCorrect("centuries if not millennia", "centuries, if not millennia")).toBe(true);
    expect(isAnswerCorrect("large sensitive ears", "large, sensitive ears")).toBe(true);
    expect(isAnswerCorrect("nine zero four six two", "nine, zero, four, six, two")).toBe(true);
  });

  it("closes a thousands separator rather than splitting the number", () => {
    expect(isAnswerCorrect("30000 degrees Fahrenheit", "30,000 degrees Fahrenheit")).toBe(true);
    expect(isAnswerCorrect("30,000 degrees Fahrenheit", "30000 degrees Fahrenheit")).toBe(true);
    // …and does not quietly equate two different numbers.
    expect(isAnswerCorrect("30 000 degrees Fahrenheit", "31,000 degrees Fahrenheit")).toBe(false);
  });

  it("treats an en dash as the hyphen a keyboard actually produces", () => {
    expect(isAnswerCorrect("Tim Berners-Lee 1989-90", "Tim Berners-Lee 1989–90")).toBe(true);
    expect(isAnswerCorrect("1989–90", "1989-90")).toBe(true);
  });

  it("still tells different answers apart", () => {
    expect(isAnswerCorrect("stable electrical current", "continuous, stable electrical current")).toBe(false);
    expect(isAnswerCorrect("centuries", "centuries, if not millennia")).toBe(false);
  });
});

describe("curly and straight apostrophes", () => {
  it("treats a phone keyboard's smart apostrophe as the straight one", () => {
    // mcgraw-ielts-6 test-4 stores this key curly; a laptop types straight.
    expect(isAnswerCorrect("island's stamps", "island’s stamps")).toBe(true);
    // barrons-3 test-6 stores it straight; iOS smart punctuation types curly.
    expect(isAnswerCorrect("children’s books", "children's books")).toBe(true);
    expect(isAnswerCorrect("the architect's name", "(the) architect(’s) (name)")).toBe(true);
  });
});
