import { describe, expect, it } from "vitest";
import { validateTest } from "./validate.mjs";

function baseTest(overrides = {}) {
  const reading = [1, 2, 3].map((n) => ({
    number: n,
    title: `Real Title ${n}`,
    questionRange: n === 1 ? [1, 13] : n === 2 ? [14, 26] : [27, 40],
    paragraphs: [
      {
        text:
          "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ".repeat(30) +
          "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ".repeat(10),
      },
    ],
    groups: [
      {
        range: n === 1 ? [1, 13] : n === 2 ? [14, 26] : [27, 40],
        type: "short_answer",
        instructions: "Answer the questions.",
        items: Array.from({ length: n === 3 ? 14 : 13 }, (_, i) => ({
          number: (n === 1 ? 1 : n === 2 ? 14 : 27) + i,
          prompt: `What is the main idea of paragraph ${i + 1}?`,
        })),
      },
    ],
  }));
  const listening = [1, 2, 3, 4].map((n) => ({
    number: n,
    audioUrl: `/cambridge/x/test-1/listening-section-${n}.mp3`,
    transcript: "",
    groups: [
      {
        range: [(n - 1) * 10 + 1, n * 10],
        type: "short_answer",
        items: Array.from({ length: 10 }, (_, i) => ({
          number: (n - 1) * 10 + 1 + i,
          prompt: `Listening stem ${i + 1}`,
        })),
      },
    ],
  }));
  return {
    bookId: "x",
    testNumber: 1,
    reading,
    listening,
    writing: [
      { number: 1, prompt: "Task 1" },
      { number: 2, prompt: "Task 2" },
    ],
    speaking: [
      { number: 1, topic: "a", questions: [] },
      { number: 2, topic: "b", questions: [] },
      { number: 3, topic: "c", questions: [] },
    ],
    answerKey: {
      reading: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [String(i + 1), "A"])),
      listening: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [String(i + 1), "A"])),
    },
    ...overrides,
  };
}

describe("validateTest production reading gate", () => {
  it("accepts full passages", () => {
    const r = validateTest(baseTest());
    expect(r.errors).toBe(0);
    expect(r.ok).toBe(true);
  });

  it("errors on placeholder passage prose", () => {
    const t = baseTest();
    t.reading[0].paragraphs = [
      {
        text: "Reading Passage 1. Full academic passage text is being extracted from the Exam Essentials PDF (scanned pages).",
      },
    ];
    const r = validateTest(t);
    const codes = r.issues.filter((i) => i.severity === "error").map((i) => i.code);
    expect(codes).toContain("passage_placeholder");
    expect(codes).toContain("thin_passage");
    expect(r.ok).toBe(false);
  });

  it("errors on stub Reading question prompts", () => {
    const t = baseTest();
    t.reading[0].groups[0].items[0].prompt = "Reading question 1 (see Exam Essentials book)";
    const r = validateTest(t);
    expect(r.issues.some((i) => i.code === "stub_prompt" && i.severity === "error")).toBe(true);
  });
});
