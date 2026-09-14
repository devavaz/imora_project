import { describe, expect, it } from "vitest";
import { forClientExam } from "./exam-client";
import type { CambridgeTest } from "@/data/cambridge/types";

function minimalTest(): CambridgeTest {
  return {
    bookId: "cambridge-18",
    testNumber: 1,
    reading: [
      {
        number: 1,
        title: "P1",
        paragraphs: [{ text: "hello" }],
        questionRange: [1, 1],
        groups: [
          {
            range: [1, 1],
            type: "short_answer",
            instructions: "Answer",
            items: [{ number: 1, prompt: "Q1" }],
          },
        ],
      },
      {
        number: 2,
        title: "P2",
        paragraphs: [{ text: "x" }],
        questionRange: [2, 2],
        groups: [],
      },
      {
        number: 3,
        title: "P3",
        paragraphs: [{ text: "x" }],
        questionRange: [3, 3],
        groups: [],
      },
    ],
    listening: [
      {
        number: 1,
        context: "Convo",
        audioUrl: "/cambridge/cambridge-18/test-1/listening-section-1.mp3",
        transcript: "SECRET TRANSCRIPT SECTION 1",
        questionRange: [1, 10],
        groups: [],
      },
      {
        number: 2,
        context: "Talk",
        audioUrl: "/cambridge/cambridge-18/test-1/listening-section-2.mp3",
        transcript: "SECRET TRANSCRIPT SECTION 2",
        questionRange: [11, 20],
        groups: [],
      },
      {
        number: 3,
        context: "Discussion",
        audioUrl: "/cambridge/cambridge-18/test-1/listening-section-3.mp3",
        transcript: "SECRET TRANSCRIPT SECTION 3",
        questionRange: [21, 30],
        groups: [],
      },
      {
        number: 4,
        context: "Lecture",
        audioUrl: "/cambridge/cambridge-18/test-1/listening-section-4.mp3",
        transcript: "SECRET TRANSCRIPT SECTION 4",
        questionRange: [31, 40],
        groups: [],
      },
    ],
    writing: [
      {
        number: 1,
        recommendedTime: "20 minutes",
        wordCount: "at least 150 words",
        prompt: "Describe the chart",
        sampleAnswer: "Model answer kept for practice",
      },
      {
        number: 2,
        recommendedTime: "40 minutes",
        wordCount: "at least 250 words",
        prompt: "Discuss both views",
      },
    ],
    speaking: [
      { number: 1, topic: "Home", questions: ["Where do you live?"] },
      { number: 2, topic: "Hobby", questions: ["Describe a hobby"] },
      { number: 3, topic: "Society", questions: ["Why is it important?"] },
    ],
    answerKey: {
      reading: { 1: "TRUE", 2: "FALSE" },
      listening: { 1: "library", 2: "Monday" },
    },
  };
}

describe("forClientExam", () => {
  it("strips answer keys", () => {
    const client = forClientExam(minimalTest());
    expect(client.answerKey.reading).toEqual({});
    expect(client.answerKey.listening).toEqual({});
  });

  it("strips listening transcripts", () => {
    const client = forClientExam(minimalTest());
    for (const section of client.listening) {
      expect(section.transcript).toBe("");
    }
  });

  it("keeps passages, questions, audio paths, and sample writing answers", () => {
    const src = minimalTest();
    const client = forClientExam(src);
    expect(client.reading[0].paragraphs[0].text).toBe("hello");
    expect(client.listening[0].audioUrl).toContain("listening-section-1");
    expect(client.writing[0].sampleAnswer).toBe("Model answer kept for practice");
    expect(client.bookId).toBe("cambridge-18");
  });

  it("strips embedded per-item answer fields (legacy seed data)", () => {
    const src = minimalTest();
    (src.reading[0].groups[0].items[0] as { answer?: string }).answer = "SECRET";
    src.listening[0].groups = [
      {
        range: [1, 1],
        type: "short_answer",
        instructions: "Write",
        items: [{ number: 1, prompt: "Q", answer: "leaked" } as never],
      },
    ];
    const client = forClientExam(src);
    expect(
      (client.reading[0].groups[0].items[0] as { answer?: string }).answer,
    ).toBeUndefined();
    expect(
      (client.listening[0].groups[0].items[0] as { answer?: string }).answer,
    ).toBeUndefined();
    expect(client.reading[0].groups[0].items[0].prompt).toBe("Q1");
  });

  it("strips per-item evidence from both papers", () => {
    // The excerpt an answer turns on settles the question for the matching
    // types. /api/exams/submit returns it with the key instead.
    const src = minimalTest();
    src.reading[0].groups[0].items[0].evidence = "READING PROOF";
    src.listening[0].groups = [
      {
        range: [1, 1],
        type: "short_answer",
        instructions: "Write",
        items: [{ number: 1, prompt: "Q", evidence: ["LISTENING PROOF"] }],
      },
    ];

    const client = forClientExam(src);

    expect(client.reading[0].groups[0].items[0].evidence).toBeUndefined();
    expect(client.listening[0].groups[0].items[0].evidence).toBeUndefined();
    expect(JSON.stringify(client)).not.toContain("PROOF");
    // …and the question itself is untouched.
    expect(client.reading[0].groups[0].items[0].prompt).toBe("Q1");
  });

  it("does not mutate the cached server-side test", () => {
    const src = minimalTest();
    src.reading[0].groups[0].items[0].evidence = "READING PROOF";

    forClientExam(src);

    expect(src.reading[0].groups[0].items[0].evidence).toBe("READING PROOF");
    expect(src.answerKey.reading).not.toEqual({});
  });
});
