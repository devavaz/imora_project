import { describe, expect, it } from "vitest";

import {
  gradeWordCeiling,
  CALIBRATION,
  assertCompleteRubric,
  clampBandValue,
  countWords,
  descriptorsFor,
  isTask2,
  overallFromCriteria,
  rubricBlock,
  speakingCriteria,
  writingCriteria,
  writingLength,
  writingWordMinimum,
  isIntroduction,
} from "@/lib/ielts-rubric";
import { parseGradeJson } from "@/lib/grade";

describe("overallFromCriteria", () => {
  it("averages the criteria and rounds the IELTS way", () => {
    // .25 rounds up to the next half band, .75 up to the next whole one.
    expect(overallFromCriteria([6, 6, 6, 7])).toBe(6.5); // 6.25
    expect(overallFromCriteria([7, 7, 7, 6])).toBe(7); // 6.75
    expect(overallFromCriteria([6, 6, 6, 6])).toBe(6);
    expect(overallFromCriteria([5, 6, 6, 6])).toBe(6); // 5.75 -> 6
    expect(overallFromCriteria([5, 5, 6, 6])).toBe(5.5);
  });

  it("is the mean, not whatever the model claimed", () => {
    // The regression this guards: criteria of 6/6/6/6 reported under an
    // overall of 7. The overall is derived, so it cannot disagree.
    expect(overallFromCriteria([6, 6, 6, 6])).not.toBe(7);
  });

  it("scores a three-criterion report (transcript speaking, no Pronunciation)", () => {
    expect(overallFromCriteria([6, 6.5, 6])).toBe(6);
    expect(overallFromCriteria([7, 7, 6.5])).toBe(7); // 6.83 -> 7
  });

  it("ignores zeros and non-finite values rather than dragging the mean down", () => {
    expect(overallFromCriteria([7, 7, 0, Number.NaN])).toBe(7);
    expect(overallFromCriteria([])).toBe(0);
    expect(overallFromCriteria([0, 0])).toBe(0);
  });
});

describe("clampBandValue", () => {
  it("snaps to real IELTS bands", () => {
    expect(clampBandValue(6.3)).toBe(6.5);
    expect(clampBandValue(6.2)).toBe(6);
    expect(clampBandValue(12)).toBe(9);
    expect(clampBandValue(-3)).toBe(0);
    expect(clampBandValue(Number.NaN)).toBe(0);
  });
});

describe("countWords", () => {
  it("counts words the way an examiner does", () => {
    expect(countWords("The quick brown fox")).toBe(4);
    expect(countWords("  spaced   out \n text ")).toBe(3);
    // Bare punctuation is not a word; a hyphenated compound is one token.
    expect(countWords("Yes — really, it is well-known.")).toBe(5);
    expect(countWords("")).toBe(0);
    expect(countWords("   ")).toBe(0);
  });
});

describe("task shape", () => {
  it("knows Task 2 from Task 1", () => {
    expect(isTask2("Academic Writing Task 2")).toBe(true);
    expect(isTask2("Writing task2")).toBe(true);
    expect(isTask2("Academic Writing Task 1")).toBe(false);
    expect(isTask2(undefined)).toBe(false);
  });

  it("uses the minimum printed on the real task", () => {
    expect(writingWordMinimum("Academic Writing Task 2")).toBe(250);
    expect(writingWordMinimum("Academic Writing Task 1")).toBe(150);
    expect(writingWordMinimum(undefined)).toBe(150);
  });

  it("names the first criterion after the task", () => {
    expect(writingCriteria("Academic Writing Task 2")[0]).toBe("Task Response");
    expect(writingCriteria("Academic Writing Task 1")[0]).toBe("Task Achievement");
    expect(writingCriteria("Task 2")).toHaveLength(4);
  });

  it("reads an introduction as its own task, not as a short Task 2", () => {
    // The sprint drill's task string says "Task 2" as well, and the order the
    // two are tested in is the whole difference between marking a 55-word
    // introduction on what it is and marking it 195 words short of an essay.
    const intro = "Academic Writing Task 2 — introduction only";
    expect(isIntroduction(intro)).toBe(true);
    expect(isIntroduction("Academic Writing Task 2")).toBe(false);
    expect(writingWordMinimum(intro)).toBe(40);
    expect(writingLength(intro)).toEqual({ min: 40, max: 70 });
    expect(writingLength("Academic Writing Task 2").max).toBeUndefined();
  });

  it("marks an introduction on the one criterion a paragraph can evidence", () => {
    const intro = "Academic Writing Task 2 — introduction only";
    expect(writingCriteria(intro)).toEqual(["Task Response"]);
  });
});

describe("speakingCriteria", () => {
  it("scores Pronunciation only when the model can hear the candidate", () => {
    expect(speakingCriteria(true)).toContain("Pronunciation");
    expect(speakingCriteria(true)).toHaveLength(4);
    // The transcript path cannot evidence pronunciation, so it does not
    // report a number for it — this is the fabricated-band regression.
    expect(speakingCriteria(false)).not.toContain("Pronunciation");
    expect(speakingCriteria(false)).toHaveLength(3);
  });
});

describe("rubricBlock", () => {
  it("ships the descriptors that decide the band, for the criteria in play", () => {
    const block = rubricBlock(writingCriteria("Task 2"), "writing");
    expect(block).toContain("Task Response");
    expect(block).toContain("Grammatical Range & Accuracy");
    // The countable band-7 discriminator has to survive compression.
    expect(block).toContain("frequent error-free sentences");
    for (const band of ["8 —", "7 —", "6 —", "5 —"]) {
      expect(block).toContain(band);
    }
  });

  it("gives speaking its own wording for the shared criterion names", () => {
    const writing = descriptorsFor("Lexical Resource", "writing");
    const speaking = descriptorsFor("Lexical Resource", "speaking");
    expect(writing).not.toBeNull();
    expect(speaking).not.toBeNull();
    expect(speaking![7]).not.toBe(writing![7]);
    // Paraphrase is a speaking-only discriminator; spelling is writing-only.
    expect(speaking![7]).toMatch(/paraphrase/i);
    expect(writing![7]).toMatch(/spelling/i);
  });

  it("skips a criterion it has no descriptors for rather than emitting a blank", () => {
    expect(rubricBlock(["Handwriting"], "writing")).toBe("");
  });

  it("carries the anti-leniency anchor", () => {
    expect(CALIBRATION).toMatch(/award the lower one/i);
  });
});

describe("parseGradeJson", () => {
  const full = {
    criteria: [{ name: "Task Response", band: 6, comment: "ok" }],
    summary: "s",
    improvements: ["a", "b", "c"],
  };

  it("parses a clean response", () => {
    expect(parseGradeJson(JSON.stringify(full))).toMatchObject(full);
  });

  it("parses one wrapped in prose or a markdown fence", () => {
    const wrapped = "```json\n" + JSON.stringify(full) + "\n```";
    expect(parseGradeJson(wrapped)).toMatchObject(full);
  });

  it("recovers the criteria from a response truncated by the output cap", () => {
    // The old fallback looked for a closing `}` and threw when the cap landed
    // mid-object, costing the candidate one of six daily grades.
    const cut =
      '{"criteria":[{"name":"Task Response","band":6,"comment":"clear position"},' +
      '{"name":"Coherence & Cohesion","band":6,"comment":"para';
    const parsed = parseGradeJson(cut);
    const criteria = parsed.criteria as Array<Record<string, unknown>>;
    expect(Array.isArray(criteria)).toBe(true);
    expect(criteria[0]).toMatchObject({ name: "Task Response", band: 6 });
    expect(criteria).toHaveLength(2);
  });

  it("recovers when the cut lands on a dangling key", () => {
    const cut =
      '{"criteria":[{"name":"Task Response","band":7,"comment":"good"}],"summary"';
    const parsed = parseGradeJson(cut);
    expect((parsed.criteria as unknown[]).length).toBe(1);
  });

  it("throws when there is no JSON at all", () => {
    expect(() => parseGradeJson("I cannot grade this.")).toThrow();
  });
});

/**
 * The guard that stops a failed parse becoming a cached "Band 0.0" — see
 * `assertCompleteRubric`. The route caches whatever it returns and the
 * candidate's quota is already spent, so anything that gets past this is the
 * permanent answer for that essay.
 */
describe("assertCompleteRubric", () => {
  const four = [
    { name: "Task Response", band: 6 },
    { name: "Coherence & Cohesion", band: 6.5 },
    { name: "Lexical Resource", band: 6 },
    { name: "Grammatical Range & Accuracy", band: 6 },
  ];

  it("passes a full rubric", () => {
    expect(() => assertCompleteRubric(four, 4)).not.toThrow();
  });

  it("rejects an empty criteria array — the 'Band 0.0' case", () => {
    expect(() => assertCompleteRubric([], 4)).toThrow(/expected 4/);
  });

  it("rejects a short rubric rather than averaging what arrived", () => {
    expect(() => assertCompleteRubric(four.slice(0, 3), 4)).toThrow(/expected 4/);
  });

  it("rejects a criterion whose band did not parse", () => {
    // `clampBandValue(NaN)` is 0, which `overallFromCriteria` silently drops
    // from the mean while the UI still prints "0.0" under it.
    const broken = [...four.slice(0, 3), { name: "Grammatical Range & Accuracy", band: 0 }];
    expect(() => assertCompleteRubric(broken, 4)).toThrow(/Grammatical Range/);
  });
});

describe("gradeWordCeiling", () => {
  it("sits far above a real answer and below a pasted book", () => {
    expect(gradeWordCeiling("writing", "Writing Task 1")).toBe(400);
    expect(gradeWordCeiling("writing", "Writing Task 2")).toBe(600);
    expect(gradeWordCeiling("writing", "Task 2 introduction")).toBe(150);
    expect(gradeWordCeiling("speaking", "Speaking Part 2 (long turn)")).toBe(500);
  });
});
