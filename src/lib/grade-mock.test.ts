import { describe, expect, it } from "vitest";

import { gradeMock, gradeMockEnabled } from "./grade-mock";
import { GRAMMAR_TAG_TITLES } from "./grammar/tags";
import { overallFromCriteria, speakingCriteria, writingCriteria } from "./ielts-rubric";

const essay = "The chart shows the number of visitors to three museums between 2009 and 2012.";

describe("the stand-in examiner", () => {
  it("is off unless the flag says otherwise", () => {
    const prev = process.env.GRADE_MOCK;
    try {
      delete process.env.GRADE_MOCK;
      expect(gradeMockEnabled()).toBe(false);
      process.env.GRADE_MOCK = "0";
      expect(gradeMockEnabled()).toBe(false);
      process.env.GRADE_MOCK = "1";
      expect(gradeMockEnabled()).toBe(true);
      process.env.GRADE_MOCK = "true";
      expect(gradeMockEnabled()).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.GRADE_MOCK;
      else process.env.GRADE_MOCK = prev;
    }
  });

  it("scores the real rubric for the module it was asked about", () => {
    const t1 = gradeMock({ module: "writing", taskType: "Academic Writing Task 1", text: essay });
    expect(t1.criteria.map((c) => c.name)).toEqual(writingCriteria("Academic Writing Task 1"));

    const t2 = gradeMock({ module: "writing", taskType: "Academic Writing Task 2", text: essay });
    expect(t2.criteria.map((c) => c.name)).toEqual(writingCriteria("Academic Writing Task 2"));

    const sp = gradeMock({ module: "speaking", taskType: "Speaking Part 2", text: essay });
    // No audio on this path, so no Pronunciation — same rule as the real grader.
    expect(sp.criteria.map((c) => c.name)).toEqual(speakingCriteria(false));
  });

  it("derives the overall the way IELTS does, never picks it", () => {
    const g = gradeMock({ module: "writing", taskType: "Academic Writing Task 1", text: essay });
    expect(g.band).toBe(overallFromCriteria(g.criteria.map((c) => c.band)));
  });

  it("only ever prints a real band", () => {
    // Every criterion on a spread of inputs — a fake 9.5 or a 6.3 would read
    // as a bug in the report rather than as a placeholder.
    for (let i = 0; i < 60; i++) {
      const g = gradeMock({ module: "writing", taskType: "Academic Writing Task 2", text: `${essay} ${i}` });
      for (const c of [...g.criteria, { band: g.band }]) {
        expect(c.band).toBeGreaterThanOrEqual(0);
        expect(c.band).toBeLessThanOrEqual(9);
        expect(c.band * 2).toBe(Math.round(c.band * 2));
      }
    }
  });

  it("gives the same response the same score twice, and different ones different scores", () => {
    const a = gradeMock({ module: "writing", taskType: "Academic Writing Task 1", text: essay });
    const b = gradeMock({ module: "writing", taskType: "Academic Writing Task 1", text: essay });
    expect(b).toEqual(a);

    const bands = new Set(
      Array.from({ length: 40 }, (_, i) =>
        gradeMock({ module: "writing", taskType: "Academic Writing Task 1", text: `${essay} ${i}` }).band,
      ),
    );
    expect(bands.size).toBeGreaterThan(1);
  });

  it("counts writing length for real, and leaves speaking without one", () => {
    const g = gradeMock({ module: "writing", taskType: "Academic Writing Task 1", text: essay });
    expect(g.wordCount).toBe(14);
    expect(g.wordMinimum).toBe(150);

    const t2 = gradeMock({ module: "writing", taskType: "Academic Writing Task 2", text: essay });
    expect(t2.wordMinimum).toBe(250);

    const sp = gradeMock({ module: "speaking", taskType: "Speaking Part 2", text: essay });
    expect(sp.wordCount).toBeUndefined();
    expect(sp.wordMinimum).toBeUndefined();
  });

  it("links only at grammar lessons that exist", () => {
    const g = gradeMock({ module: "writing", taskType: "Academic Writing Task 1", text: essay });
    expect(g.grammarLinks?.length).toBeGreaterThan(0);
    for (const link of g.grammarLinks ?? []) {
      expect(GRAMMAR_TAG_TITLES[link.id]).toBe(link.title);
    }
  });

  it("never carries grammarTags — the field the route acts on", () => {
    // `flagGrammarNodes` reads this one. A mocked grade putting lessons in a
    // reader's review deck would be teaching them fiction.
    const g = gradeMock({ module: "writing", taskType: "Academic Writing Task 2", text: essay });
    expect(g.grammarTags).toBeUndefined();
  });

  it("says on the card that nobody read it", () => {
    const g = gradeMock({ module: "writing", taskType: "Academic Writing Task 1", text: essay });
    expect(g.summary.toLowerCase()).toContain("switched off");
    expect(g.criteria.every((c) => c.comment.startsWith("Sample"))).toBe(true);
    expect(g.improvements.every((s) => s.startsWith("Sample"))).toBe(true);
  });
});
