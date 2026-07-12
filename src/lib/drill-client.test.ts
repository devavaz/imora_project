import { describe, expect, it } from "vitest";
import { forClientDrill } from "./drill-client";
import type { Drill } from "@/data/drills/types";

const sample: Drill = {
  id: "tts-section1-language-course",
  skill: "listening",
  questionType: "note_completion",
  source: "tts/s1",
  group: {
    range: [1, 2],
    type: "note_completion",
    instructions: "Complete the notes",
    items: [
      { number: 1, prompt: "Q1" },
      { number: 2, prompt: "Q2" },
    ],
  },
  answers: { 1: "library", 2: "Monday" },
  listening: {
    audioUrl: "/tts-free/x.mp3",
    transcript: "SECRET SCRIPT",
    context: "A conversation",
  },
};

describe("forClientDrill", () => {
  it("strips answers and transcript", () => {
    const client = forClientDrill(sample);
    expect(client.answers).toEqual({});
    expect(client.listening?.transcript).toBeUndefined();
    expect(client.listening?.audioUrl).toBe("/tts-free/x.mp3");
    expect(client.id).toBe(sample.id);
  });
});
