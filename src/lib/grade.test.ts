import { describe, expect, it } from "vitest";

import { gradePrompt, parseGradeJson } from "@/lib/grade";

/**
 * `grammarTags` was added to a prompt whose output cap is tight and whose
 * recovery path already existed. The field is last in the schema for one
 * reason, and this is where that reason is checked: a response cut short has
 * to cost the links, never a band.
 */
describe("parseGradeJson with grammarTags last", () => {
  const full =
    '{"criteria":[{"name":"Task Response","band":6.5,"comment":"c1"},' +
    '{"name":"Coherence and Cohesion","band":6,"comment":"c2"}],' +
    '"summary":"s","improvements":["a","b","c"],"grammarTags":["agreement","articles"]}';

  it("reads a complete response", () => {
    const parsed = parseGradeJson(full);
    expect((parsed.criteria as unknown[]).length).toBe(2);
    expect(parsed.grammarTags).toEqual(["agreement", "articles"]);
  });

  it("keeps every band when the cap lands inside grammarTags", () => {
    const cut = full.slice(0, full.indexOf('"grammarTags":[') + 20);
    const parsed = parseGradeJson(cut);
    const criteria = parsed.criteria as { band: number }[];
    expect(criteria.map((c) => c.band)).toEqual([6.5, 6]);
    expect(parsed.summary).toBe("s");
    expect(parsed.improvements).toEqual(["a", "b", "c"]);
  });

  it("keeps every band when the cap lands before grammarTags exists at all", () => {
    const cut = full.slice(0, full.indexOf('"grammarTags"'));
    const parsed = parseGradeJson(cut);
    expect((parsed.criteria as { band: number }[]).map((c) => c.band)).toEqual([6.5, 6]);
    // No tags is the correct outcome, not an error.
    expect(parsed.grammarTags).toBeUndefined();
  });

  it("still recovers a response cut mid-comment, as it did before", () => {
    const parsed = parseGradeJson(
      '{"criteria":[{"name":"Task Response","band":7,"comment":"the essay does not',
    );
    expect((parsed.criteria as { band: number }[])[0].band).toBe(7);
  });
});

describe("the examiner's brief", () => {
  const INTRO =
    "Many people argue that unpaid work in the community ought to be built into every school timetable. " +
    "I strongly agree with this view, because it teaches obligations no classroom reaches and because it " +
    "widens the range of adults a teenager ever meets.";

  it("does not mark a Task 2 introduction as an essay 195 words short", () => {
    // The defect this exists for: the sprint drill asks for a 40-70 word
    // opening, and any text sent as plain "Task 2" is measured against 250 and
    // the model is explicitly told to penalise the first criterion for it.
    const { promptText, criteria, wordMinimum } = gradePrompt({
      module: "writing",
      taskType: "Academic Writing Task 2 — introduction only",
      prompt: "To what extent do you agree or disagree?",
      text: INTRO,
    });
    expect(promptText).not.toContain("UNDER-LENGTH");
    expect(promptText).toContain("40–70 words");
    expect(promptText).toContain("OPENING PARAGRAPH");
    expect(promptText).toContain("Do NOT penalise the absence of body paragraphs");
    expect(criteria).toEqual(["Task Response"]);
    expect(wordMinimum).toBe(40);
  });

  it("still marks a real Task 2 essay against the 250 words the paper prints", () => {
    const { promptText, criteria, wordMinimum } = gradePrompt({
      module: "writing",
      taskType: "Academic Writing Task 2",
      prompt: "To what extent do you agree or disagree?",
      text: INTRO,
    });
    expect(promptText).toContain("UNDER-LENGTH");
    expect(promptText).toContain("at least 250");
    expect(promptText).not.toContain("OPENING PARAGRAPH");
    expect(criteria).toHaveLength(4);
    expect(wordMinimum).toBe(250);
  });

  it("says nothing about length to the speaking examiner", () => {
    const { promptText, criteria, wordCount } = gradePrompt({
      module: "speaking",
      taskType: "Speaking Part 2",
      text: INTRO,
    });
    expect(promptText).not.toContain("Length:");
    expect(wordCount).toBeUndefined();
    // Pronunciation is not assessable from a transcript.
    expect(criteria).not.toContain("Pronunciation");
  });
});
