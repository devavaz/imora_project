import { describe, expect, it } from "vitest";

import {
  ESSAY_ID_RE,
  ESSAY_WORDS,
  essayReviewTelegramMessage,
  lengthVerdict,
  wordCount,
} from "./essay";

describe("wordCount", () => {
  it("counts words across spaces, tabs and newlines", () => {
    expect(wordCount("  one two\tthree\n\nfour  ")).toBe(4);
  });
  it("is zero for blank text", () => {
    expect(wordCount("")).toBe(0);
    expect(wordCount("  \n ")).toBe(0);
  });
});

describe("lengthVerdict", () => {
  it("reads the range boundaries as good", () => {
    expect(lengthVerdict(0)).toBe("empty");
    expect(lengthVerdict(ESSAY_WORDS.min - 1)).toBe("short");
    expect(lengthVerdict(ESSAY_WORDS.min)).toBe("good");
    expect(lengthVerdict(ESSAY_WORDS.max)).toBe("good");
    expect(lengthVerdict(ESSAY_WORDS.max + 1)).toBe("long");
  });
});

describe("ESSAY_ID_RE", () => {
  it("accepts corpus ids and rejects path characters", () => {
    expect(ESSAY_ID_RE.test("kku-ma")).toBe(true);
    expect(ESSAY_ID_RE.test("ncku-ba")).toBe(true);
    expect(ESSAY_ID_RE.test("a/b")).toBe(false);
    expect(ESSAY_ID_RE.test("../x")).toBe(false);
    expect(ESSAY_ID_RE.test("")).toBe(false);
  });
});

describe("essayReviewTelegramMessage", () => {
  it("names the university and never carries the draft", () => {
    const msg = essayReviewTelegramMessage({ university: "KKU", words: 512, deadlineLabel: "1 Mar 2027" });
    expect(msg).toContain("KKU");
    expect(msg).toContain("512");
    expect(msg).toContain("1 Mar 2027");
    expect(msg.length).toBeLessThan(400);
  });
  it("omits the deadline line when there is none", () => {
    expect(essayReviewTelegramMessage({ university: "KKU", words: 1 })).not.toContain("Deadline");
  });
});
