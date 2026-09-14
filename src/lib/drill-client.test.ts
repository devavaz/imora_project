import { describe, expect, it } from "vitest";
import { forClientDrill } from "./drill-client";
import { collectEvidence } from "./drills-wire";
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

/** A reading drill: the passage repeats the group, so secrets live twice. */
const reading: Drill = {
  id: "rd-matching-info",
  skill: "reading",
  questionType: "matching_information",
  source: "drills/rd-matching-info",
  group: {
    range: [1, 2],
    type: "matching_information",
    instructions: "Which paragraph contains the following information?",
    items: [
      { number: 1, prompt: "a description of the process", evidence: "PROOF ONE" },
      { number: 2, prompt: "a reference to cost", evidence: ["PROOF TWO", "PROOF THREE"] },
    ],
  },
  answers: { 1: "B", 2: "D" },
  passage: {
    number: 1,
    title: "T",
    questionRange: [1, 2],
    paragraphs: [{ label: "A", text: "…" }],
    groups: [
      {
        range: [1, 2],
        type: "matching_information",
        instructions: "Which paragraph contains the following information?",
        items: [
          { number: 1, prompt: "a description of the process", evidence: "PROOF ONE" },
          { number: 2, prompt: "a reference to cost", evidence: ["PROOF TWO", "PROOF THREE"] },
        ],
      },
    ],
  },
} as Drill;

/** Every string anywhere in the client payload — nothing may hide in a nest. */
function allStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => allStrings(v, out));
  else if (value && typeof value === "object")
    Object.values(value).forEach((v) => allStrings(v, out));
  return out;
}

describe("forClientDrill", () => {
  it("strips answers and transcript", () => {
    const client = forClientDrill(sample);
    expect(client.answers).toEqual({});
    expect(client.listening?.transcript).toBeUndefined();
    expect(client.listening?.audioUrl).toBe("/tts-free/x.mp3");
    expect(client.id).toBe(sample.id);
  });

  it("strips evidence — the excerpt IS the answer for the matching types", () => {
    // "Which paragraph mentions X" plus the verbatim line that mentions it is
    // the key, one Ctrl-F away. It travels back with `correctAnswers` instead.
    const client = forClientDrill(reading);

    expect(client.group.items?.every((i) => i.evidence === undefined)).toBe(true);
    expect(
      client.passage?.groups?.every((g) => g.items.every((i) => i.evidence === undefined)),
    ).toBe(true);
  });

  it("leaves no proof string anywhere in the payload", () => {
    // The passage carries its own copy of every group, so stripping only
    // `drill.group` would look right and ship the evidence on the other copy.
    const strings = allStrings(forClientDrill(reading));

    for (const proof of ["PROOF ONE", "PROOF TWO", "PROOF THREE"]) {
      expect(strings, `${proof} survived`).not.toContain(proof);
    }
  });

  it("keeps everything the reader needs to answer", () => {
    const client = forClientDrill(reading);
    expect(client.group.items?.map((i) => i.prompt)).toEqual([
      "a description of the process",
      "a reference to cost",
    ]);
    expect(client.group.instructions).toBe(reading.group.instructions);
    expect(client.passage?.paragraphs).toEqual(reading.passage?.paragraphs);
  });

  it("does not mutate the server-side drill it was handed", () => {
    // The loader caches these; a stripper that edited in place would empty the
    // cached copy and take the evidence out of the submit reply as well.
    forClientDrill(reading);

    expect(reading.group.items?.[0].evidence).toBe("PROOF ONE");
    expect(reading.answers).toEqual({ 1: "B", 2: "D" });
  });
});

describe("collectEvidence", () => {
  it("puts back exactly what the stripper took off", () => {
    expect(collectEvidence([reading.group, ...(reading.passage?.groups ?? [])])).toEqual({
      "1": "PROOF ONE",
      "2": ["PROOF TWO", "PROOF THREE"],
    });
  });

  it("is empty for a drill that authored none", () => {
    expect(collectEvidence([sample.group])).toEqual({});
  });

  it("survives a missing group or missing items", () => {
    expect(collectEvidence([undefined, { items: undefined }])).toEqual({});
  });
});
