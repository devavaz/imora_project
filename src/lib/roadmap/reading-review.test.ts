import { describe, expect, it } from "vitest";

import type { QuestionGroup } from "@/lib/drills-wire";
import { buildReadingReview, sentenceAt, shortRead, trimToShortRead } from "./reading-review";

const passage = {
  paragraphs: [
    { label: "A", text: "The tarnish on old coins tells a story. Most tarns in the Lake District formed after the last ice age." },
    { label: "B", text: "Rangers first counted the birds in 1998. The survey found that numbers had doubled within a decade." },
    { label: "C", text: "Volunteers now plant native trees every spring. Local schools join the planting as a science project." },
  ],
};

describe("buildReadingReview", () => {
  it("finds a completion answer as a whole word, and fills the blank for its pair", () => {
    const group = {
      type: "sentence_completion",
      range: [1, 3],
      items: [
        { number: 1, prompt: "Most _____ in the Lake District formed after the ice age." },
        { number: 2, prompt: "A survey showed bird numbers had _____ in ten years." },
        { number: 3, prompt: "Every spring, volunteers plant _____ trees across the area." },
      ],
    } as unknown as QuestionGroup;
    const r = buildReadingReview({ id: "t", group, answers: { 1: "tarns", 2: "doubled", 3: "native" }, passage });
    // "tarns" is found as a word, not inside "tarnish".
    expect(r.find[1]).toMatchObject({ paragraph: 0 });
    expect(passage.paragraphs[0].text.slice(r.find[1].from, r.find[1].to)).toBe("tarns");
    expect(r.pairs.map((p) => p.statement)).toContain("A survey showed bird numbers had doubled in ten years.");
    // The right option is the sentence that holds that question's answer.
    for (const p of r.pairs) {
      const span = r.find[p.question];
      const text = passage.paragraphs[span.paragraph].text;
      expect(p.options).toHaveLength(3);
      expect(p.options[p.answer]).toBe(sentenceAt(text, span.from, span.to));
      expect(new Set(p.options).size).toBe(3);
    }
  });

  it("marks a NOT GIVEN key's evidence as a near miss and never pairs it", () => {
    const group = {
      type: "true_false_not_given",
      range: [1, 2],
      items: [
        { number: 1, prompt: "Bird numbers had doubled within ten years of the first count.", evidence: "The survey found that numbers had doubled within a decade." },
        { number: 2, prompt: "Schools are paid to take part in the planting.", evidence: "Local schools join the planting as a science project." },
      ],
    } as unknown as QuestionGroup;
    const r = buildReadingReview({ id: "t", group, answers: { 1: "TRUE", 2: "NOT GIVEN" }, passage });
    expect(r.find[1].nearMiss).toBeUndefined();
    expect(r.find[2].nearMiss).toBe(true);
    expect(r.pairs.map((p) => p.question)).toEqual([1]);
  });

  it("leaves out a question whose proof is not in the passage", () => {
    const group = {
      type: "matching_features",
      range: [1, 1],
      items: [{ number: 1, prompt: "This group planted the first oak.", evidence: "A sentence the passage does not contain." }],
      choices: [{ label: "A", text: "Rangers" }],
    } as unknown as QuestionGroup;
    const r = buildReadingReview({ id: "t", group, answers: { 1: "A" }, passage });
    expect(r.find[1]).toBeUndefined();
  });
});

describe("sentenceAt", () => {
  it("returns the sentence around a span", () => {
    const text = passage.paragraphs[1].text;
    const at = text.indexOf("doubled");
    expect(sentenceAt(text, at, at + 7)).toBe("The survey found that numbers had doubled within a decade.");
  });
});

describe("shortRead", () => {
  const group = {
    type: "matching_sentence_endings",
    range: [1, 3],
    items: [
      { number: 1, prompt: "Rangers counted", evidence: "Rangers first counted the birds in 1998." },
      { number: 2, prompt: "The survey", evidence: "The survey found that numbers had doubled within a decade." },
      { number: 3, prompt: "Volunteers", evidence: "Volunteers now plant native trees every spring." },
    ],
    choices: "ABCDEFGHIJ".split("").map((label) => ({ label, text: `ending ${label}` })),
  } as unknown as QuestionGroup;
  const input = { id: "t", group, answers: { 1: "J", 2: "B", 3: "E" }, passage };

  it("takes the fewest paragraphs that hold the questions", () => {
    expect(shortRead(input, { count: 2 })).toEqual({ paragraphs: [1], questions: [1, 2] });
    expect(shortRead(input, { count: 3 })).toEqual({ paragraphs: [1, 2], questions: [1, 2, 3] });
  });

  it("keeps every right ending when it cuts a long list of them", () => {
    const trimmed = trimToShortRead(input, { paragraphs: [1, 2], questions: [1, 2, 3] });
    const labels = trimmed.group.choices!.map((c) => c.label);
    expect(labels).toHaveLength(6);
    for (const k of ["J", "B", "E"]) expect(labels).toContain(k);
    expect(trimmed.passage.paragraphs).toHaveLength(2);
  });
});
