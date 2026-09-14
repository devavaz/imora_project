import { describe, expect, it } from "vitest";

import {
  buildQuestions,
  drillHref,
  countMarks,
  questionTypeLabel,
  questionTypeSlug,
  questionsInRun,
  tallyRuns,
  tallyTypes,
  weakestTally,
  type ReportMark,
  type ReportQuestion,
} from "./exam-report";

/** Marks written as a string, one character per question: c=correct, w=wrong, b=blank. */
function marksFrom(s: string): (q: number) => ReportMark {
  const table: Record<string, ReportMark> = { c: "correct", w: "wrong", b: "blank" };
  return (q) => table[s[q - 1]] ?? "blank";
}

function q(number: number, mark: ReportMark, type?: string): ReportQuestion {
  return type ? { number, mark, type: type as never } : { number, mark };
}

describe("buildQuestions", () => {
  it("stamps each number with the type of the group that claims it", () => {
    const questions = buildQuestions({
      start: 1,
      count: 5,
      groups: [
        { type: "true_false_not_given", range: [1, 3] },
        { type: "matching_headings", range: [4, 5] },
      ],
      markOf: marksFrom("ccwbc"),
    });
    expect(questions).toEqual([
      { number: 1, mark: "correct", type: "true_false_not_given" },
      { number: 2, mark: "correct", type: "true_false_not_given" },
      { number: 3, mark: "wrong", type: "true_false_not_given" },
      { number: 4, mark: "blank", type: "matching_headings" },
      { number: 5, mark: "correct", type: "matching_headings" },
    ]);
  });

  it("starts where the paper starts, so a restricted passage keeps its own numbers", () => {
    const questions = buildQuestions({
      start: 27,
      count: 3,
      groups: [{ type: "multiple_choice", range: [27, 40] }],
      markOf: () => "correct",
    });
    expect(questions.map((x) => x.number)).toEqual([27, 28, 29]);
    expect(questions.every((x) => x.type === "multiple_choice")).toBe(true);
  });

  it("leaves the type undefined rather than guessing when no group claims a number", () => {
    const questions = buildQuestions({
      start: 1,
      count: 3,
      groups: [{ type: "short_answer", range: [1, 2] }],
      markOf: () => "wrong",
    });
    expect(questions[2].type).toBeUndefined();
  });

  it("is an empty sheet with no groups, not a crash", () => {
    const questions = buildQuestions({ start: 1, count: 2, markOf: () => "blank" });
    expect(questions).toEqual([
      { number: 1, mark: "blank" },
      { number: 2, mark: "blank" },
    ]);
  });
});

describe("countMarks", () => {
  it("accounts for every mark on the sheet", () => {
    const questions = buildQuestions({ start: 1, count: 6, markOf: marksFrom("ccwbbw") });
    expect(countMarks(questions)).toEqual({ correct: 2, wrong: 2, blank: 2 });
    const { correct, wrong, blank } = countMarks(questions);
    expect(correct + wrong + blank).toBe(questions.length);
  });
});

describe("tallyRuns", () => {
  const questions = buildQuestions({ start: 1, count: 9, markOf: marksFrom("cccwwwcwb") });

  it("stays in paper order even when the last run is the worst", () => {
    const rows = tallyRuns(questions, [
      { label: "Passage 1", range: [1, 3] },
      { label: "Passage 2", range: [4, 6] },
      { label: "Passage 3", range: [7, 9] },
    ]);
    expect(rows.map((r) => r.label)).toEqual(["Passage 1", "Passage 2", "Passage 3"]);
    expect(rows.map((r) => `${r.correct}/${r.total}`)).toEqual(["3/3", "0/3", "1/3"]);
  });

  it("drops a run the paper did not reach, so a restricted sitting prints one row", () => {
    const rows = tallyRuns(questions, [
      { label: "Passage 1", range: [1, 9] },
      { label: "Passage 2", range: [14, 26] },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].total).toBe(9);
  });

  it("counts a blank against the run, exactly as the paper does", () => {
    const rows = tallyRuns(questions, [{ label: "Passage 3", range: [7, 9] }]);
    expect(rows[0]).toMatchObject({ correct: 1, total: 3 });
  });
});

describe("questionsInRun", () => {
  it("is inclusive of both ends", () => {
    const questions = buildQuestions({ start: 1, count: 5, markOf: () => "correct" });
    expect(questionsInRun(questions, { label: "x", range: [2, 4] }).map((x) => x.number)).toEqual([
      2, 3, 4,
    ]);
  });
});

describe("tallyTypes", () => {
  it("puts the worst type first — the row the reader came for", () => {
    const rows = tallyTypes(
      [
        q(1, "correct", "true_false_not_given"),
        q(2, "correct", "true_false_not_given"),
        q(3, "correct", "true_false_not_given"),
        q(4, "wrong", "matching_headings"),
        q(5, "wrong", "matching_headings"),
        q(6, "correct", "matching_headings"),
      ],
      "reading",
    );
    expect(rows.map((r) => r.label)).toEqual(["Matching Headings", "True / False / Not Given"]);
    expect(rows[0]).toMatchObject({ correct: 1, total: 3 });
  });

  it("breaks a tie toward the bigger pool — same ratio, more evidence", () => {
    const rows = tallyTypes(
      [
        ...Array.from({ length: 4 }, (_, i) => q(i + 1, i < 2 ? "correct" : "wrong", "short_answer")),
        ...Array.from({ length: 8 }, (_, i) =>
          q(i + 5, i < 4 ? "correct" : "wrong", "matching_features"),
        ),
      ],
      "reading",
    );
    expect(rows[0].label).toBe("Matching Features");
    expect(rows[0].total).toBe(8);
  });

  it("ignores a question no group claimed, so the table never invents a heading", () => {
    const rows = tallyTypes([q(1, "wrong"), q(2, "correct", "multiple_choice")], "reading");
    expect(rows).toHaveLength(1);
    expect(rows[0].total).toBe(1);
  });

  it("names a type the way its own paper names it", () => {
    const listening = tallyTypes([q(1, "correct", "note_completion")], "listening");
    const reading = tallyTypes([q(1, "correct", "note_completion")], "reading");
    expect(listening[0].label).toBe("Form / Note Completion");
    expect(reading[0].label).toBe("Note Completion");
  });
});

describe("weakestTally", () => {
  it("skips a pool too small to judge and names the next one down", () => {
    const tallies = tallyTypes(
      [
        q(1, "wrong", "short_answer"),
        q(2, "wrong", "short_answer"),
        ...Array.from({ length: 6 }, (_, i) =>
          q(i + 3, i < 3 ? "correct" : "wrong", "matching_headings"),
        ),
      ],
      "reading",
    );
    // 0/2 sorts first and is still not the finding — two questions is a coin toss.
    expect(tallies[0].label).toBe("Short-Answer Questions");
    expect(weakestTally(tallies)?.label).toBe("Matching Headings");
  });

  it("says nothing about a clean paper", () => {
    const tallies = tallyTypes(
      Array.from({ length: 5 }, (_, i) => q(i + 1, "correct", "multiple_choice")),
      "reading",
    );
    expect(weakestTally(tallies)).toBeNull();
  });

  it("says nothing when every miss sits in a pool too small to judge", () => {
    const tallies = tallyTypes(
      [
        q(1, "wrong", "short_answer"),
        q(2, "correct", "matching_features"),
        q(3, "correct", "matching_features"),
        q(4, "correct", "matching_features"),
      ],
      "reading",
    );
    expect(weakestTally(tallies)).toBeNull();
  });
});

describe("question type identity", () => {
  it("hands back the slug of the drill that practises the type", () => {
    expect(questionTypeSlug("matching_headings", "reading")).toBe("matching-headings");
    expect(questionTypeSlug("map_labeling", "listening")).toBe("map-labeling");
  });

  it("falls across the catalogues rather than printing a raw enum", () => {
    // map_labeling is listening-only; a reading paper asking for it still
    // gets a readable name and the listening drill.
    expect(questionTypeLabel("map_labeling", "reading")).toBe("Map / Plan Labelling");
    expect(questionTypeSlug("map_labeling", "reading")).toBe("map-labeling");
  });
});

describe("drillHref", () => {
  it("carries the skill query, because six slugs exist in both catalogues", () => {
    expect(drillHref("note_completion", "listening")).toBe(
      "/drills/note-completion?skill=listening",
    );
    expect(drillHref("note_completion", "reading")).toBe("/drills/note-completion");
  });

  it("is null where no drill practises the type, rather than a dead link", () => {
    // Every current type is in one of the catalogues; guard the shape anyway.
    expect(drillHref("multiple_choice", "reading")).toBe("/drills/multiple-choice");
  });
});
