import { describe, expect, it } from "vitest";
import { spokenNumbers, digitsOf, hasDigit } from "./spoken-numbers.mjs";

describe("spokenNumbers — digit-by-digit dictation", () => {
  // The regression: a Section 1 phone number spelled one digit at a time was
  // read by the cardinal pass and *summed* (0+7+7+0+0+9+0+0+4+2+1 = 30), so
  // `s1-community-choir` hard-failed with "answer 07700900421 is never spoken"
  // on a script that dictates it perfectly.
  it("concatenates a dictated phone number instead of summing it", () => {
    const got = spokenNumbers(
      "My mobile number is zero, seven, seven, zero, zero, nine, zero, zero, four, two, one.",
    );
    expect(got.has("07700900421")).toBe(true);
    // The cardinal pass still contributes its (meaningless) sum of the same
    // tokens. Harmless: the set is only ever consulted with `has`, so an extra
    // member can make the check more permissive, never falsely fail a script.
    expect(got.has("30")).toBe(true);
  });

  it("expands 'double' and 'triple' inside a run, as IELTS says them", () => {
    // zero + double four + one + two → "0" "44" "1" "2"
    expect(spokenNumbers("Ring zero, double four, one, two.").has("04412")).toBe(true);
    expect(spokenNumbers("The code is triple eight, five, one.").has("88851")).toBe(true);
  });

  it("accepts 'oh' and 'nought' as zero", () => {
    expect(spokenNumbers("oh, seven, nine, nought, one, two").has("079012")).toBe(true);
  });

  it("breaks the run on a non-digit word, so two codes stay separate", () => {
    const got = spokenNumbers("one, two, three and then later four, five, six");
    expect(got.has("123")).toBe(true);
    expect(got.has("456")).toBe(true);
    expect(got.has("123456")).toBe(false);
  });

  it("does not treat a cardinal above nine as a dictated digit", () => {
    // "twelve, West Road" is an address, not a code — joining it into a run
    // would invent numbers the transcript never says.
    const got = spokenNumbers("I live at twelve, West Road.");
    expect(got.has("12")).toBe(true);
    expect([...got].some((n) => n.length > 2)).toBe(false);
  });

  it("ignores runs shorter than three digits", () => {
    // "four, two" is far likelier to be prose than a dictation.
    expect(spokenNumbers("I need four, two of them.").has("42")).toBe(false);
  });

  it("still reads the forms it always did", () => {
    expect(spokenNumbers("The class costs 180 pounds.").has("180")).toBe(true);
    expect(spokenNumbers("We meet at half past six.").has("630")).toBe(true);
    expect(spokenNumbers("It starts at six thirty.").has("630")).toBe(true);
    expect(spokenNumbers("There were forty-eight people.").has("48")).toBe(true);
    expect(spokenNumbers("Two hundred and fifty.").has("250")).toBe(true);
  });
});

describe("digit helpers", () => {
  it("canonicalises an answer to its digits", () => {
    expect(digitsOf("6.30")).toBe("630");
    expect(digitsOf("£180")).toBe("180");
    expect(digitsOf("07700 900421")).toBe("07700900421");
    expect(digitsOf("tenor")).toBe("");
  });

  it("detects a digit-bearing answer", () => {
    expect(hasDigit("48")).toBe(true);
    expect(hasDigit("forty-eight")).toBe(false);
  });
});
