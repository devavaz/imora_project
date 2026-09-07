import { describe, expect, it } from "vitest";

import { locateAnswers, splitSentences, termPatterns } from "./answer-locate";

const TRANSCRIPT = [
  "Receptionist: Good morning, Riverside Leisure Centre. How can I help you?",
  "Caller: I'd like to book lessons. My surname is Fairchild.",
  "Receptionist: And the reference is L, X, 4, 8, 2, B.",
  "Caller: My number is zero, seven, seven, zero, zero, nine, zero, zero, five, four, one.",
  "Receptionist: The class finishes at half past seven.",
].join("\n");

describe("splitSentences", () => {
  it("keeps the speaker label with the sentence it introduces", () => {
    const [first] = splitSentences(TRANSCRIPT);
    expect(first.text).toBe("Receptionist: Good morning, Riverside Leisure Centre.");
  });

  it("returns offsets that index back into the original text", () => {
    for (const s of splitSentences(TRANSCRIPT)) {
      expect(TRANSCRIPT.slice(s.start, s.end).trim()).toBe(s.text);
    }
  });
});

describe("spoken forms", () => {
  it("matches a reference code read out letter by letter", () => {
    const [anchor] = locateAnswers({ transcript: TRANSCRIPT, answers: { 1: "LX482B" } });
    expect(anchor.text).toContain("reference");
  });

  it("matches a phone number read as words", () => {
    const [anchor] = locateAnswers({ transcript: TRANSCRIPT, answers: { 1: "07700900541" } });
    expect(anchor.text).toContain("My number is");
  });

  it("matches a time said as 'half past'", () => {
    const [anchor] = locateAnswers({ transcript: TRANSCRIPT, answers: { 1: "7.30" } });
    expect(anchor.text).toContain("half past seven");
  });

  it("builds no pattern for an empty key", () => {
    expect(termPatterns("")).toEqual([]);
  });
});

describe("locateAnswers", () => {
  it("highlights the exact spoken words, not the whole line", () => {
    const [anchor] = locateAnswers({ transcript: TRANSCRIPT, answers: { 1: "Fairchild" } });
    expect(anchor.term).toBe("Fairchild");
    expect(TRANSCRIPT.slice(anchor.start, anchor.end)).toBe("Fairchild");
  });

  it("skips letter answers, which have nothing to search for", () => {
    expect(locateAnswers({ transcript: TRANSCRIPT, answers: { 1: "B" } })).toEqual([]);
    expect(locateAnswers({ transcript: TRANSCRIPT, answers: { 1: ["A", "C"] } })).toEqual([]);
  });

  it("falls back to authored evidence for a letter answer", () => {
    const anchors = locateAnswers({
      transcript: TRANSCRIPT,
      answers: { 1: "B" },
      evidence: { 1: "The class finishes at half past seven" },
    });
    expect(anchors[0].via).toBe("evidence");
  });

  it("walks forward through the recording rather than re-finding the first mention", () => {
    const repeated = "Tutor: The deadline is Monday.\nTutor: Actually the deadline is Friday.";
    const anchors = locateAnswers({ transcript: repeated, answers: { 1: "Monday", 2: "Friday" } });
    expect(anchors.map((a) => a.question)).toEqual([1, 2]);
    expect(anchors[1].start).toBeGreaterThan(anchors[0].start);
  });
});
