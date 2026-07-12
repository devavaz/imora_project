import { describe, expect, it } from "vitest";
import {
  normalizeAnswers,
  scoreListeningExam,
  scoreReadingExam,
} from "./exam-score";
import type { CambridgeTest } from "@/data/cambridge/types";

const miniTest = {
  bookId: "cambridge-18",
  testNumber: 1,
  reading: [
    {
      number: 1 as const,
      title: "P1",
      questionRange: [1, 2] as [number, number],
      paragraphs: [],
      groups: [
        {
          range: [1, 2] as [number, number],
          type: "true_false_not_given" as const,
          instructions: "Do the following statements agree…",
          items: [
            { number: 1, prompt: "Q1" },
            { number: 2, prompt: "Q2" },
          ],
        },
      ],
    },
  ],
  listening: [],
  writing: [],
  speaking: [],
  answerKey: {
    reading: { 1: "TRUE", 2: "FALSE" },
    listening: {},
  },
} as unknown as CambridgeTest;

describe("exam-score", () => {
  it("normalizes answer maps", () => {
    const a = normalizeAnswers({ "1": "TRUE", "2": ["A", "B"], x: "nope" });
    expect(a?.[1]).toBe("TRUE");
    expect(a?.[2]).toEqual(["A", "B"]);
  });

  it("scores reading against the key", () => {
    const r = scoreReadingExam(miniTest, { 1: "true", 2: "YES" }, 1);
    expect(r.correct).toBe(1);
    expect(r.total).toBe(2);
    expect(r.activityType).toBe("passage-1");
    expect(r.band).toBeNull();
  });

  it("includes listening transcripts after scoring", () => {
    const listeningTest = {
      ...miniTest,
      listening: [
        {
          number: 1 as const,
          context: "Convo",
          audioUrl: "/a.mp3",
          transcript: "Hello from section 1",
          questionRange: [1, 1] as [number, number],
          groups: [
            {
              range: [1, 1] as [number, number],
              type: "short_answer" as const,
              instructions: "Write one word",
              items: [{ number: 1, prompt: "Name" }],
            },
          ],
        },
      ],
      answerKey: {
        reading: {},
        listening: { 1: "Sam" },
      },
    } as unknown as CambridgeTest;

    const r = scoreListeningExam(listeningTest, { 1: "sam" }, 1);
    expect(r.correct).toBe(1);
    expect(r.transcripts).toEqual({ "1": "Hello from section 1" });
  });
});
