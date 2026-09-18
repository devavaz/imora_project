import { describe, expect, it } from "vitest";

import { checkExtend, checkTransform, validateExercise } from "./check";
import { contentWords, echoShare, runChecks, sentenceCount, stem, wordCount } from "./produce";
import type { ExtendExercise, ProduceCheck, TransformExercise } from "./types";

const ALTHOUGH: TransformExercise = {
  id: "tx-1",
  kind: "transform",
  prompt: "Join the two sentences.",
  source: ["Electric cars are expensive.", "Sales are rising quickly."],
  instruction: 'Join these into one sentence, starting with "Although".',
  checks: [
    { label: 'Starts with "Although"', rule: { test: "starts", any: ["although"] } },
    { label: "Keeps both ideas", rule: { test: "keep", all: ["expensive", "sales"] } },
    { label: "One sentence", rule: { test: "sentences", max: 1 } },
  ],
  model: "Although electric cars are expensive, sales are rising quickly.",
  why: "The concession comes first, so the sentence ends on the point you are making.",
};

const REASON: ExtendExercise = {
  id: "ex-1",
  kind: "extend",
  prompt: "Add the reason.",
  claim: "Cities should charge drivers to enter the centre.",
  move: 'Give the reason. Start with "because" or "since".',
  checks: [
    { label: "Gives a reason", rule: { test: "contains-any", any: ["because", "since"] } },
    { label: "Says something new", rule: { test: "fresh", max: 0.5 } },
    { label: "At least 8 words", rule: { test: "words", min: 8, max: 40 } },
  ],
  model: "This is because a congestion charge prices the least necessary journeys off the road first.",
  why: "A reason names a mechanism. Repeating the claim in other words is not one.",
};

describe("word and sentence counting", () => {
  it("counts words without punctuation", () => {
    expect(wordCount("Although cars are expensive, sales rise.")).toBe(6);
    expect(wordCount("   ")).toBe(0);
  });

  it("does not read a decimal as the end of a sentence", () => {
    expect(sentenceCount("Prices rose to 3.5 points in 2020.")).toBe(1);
    expect(sentenceCount("It rose. Then it fell.")).toBe(2);
    expect(sentenceCount("")).toBe(0);
  });

  it("treats an unfinished sentence as one, not none", () => {
    expect(sentenceCount("Although cars are expensive")).toBe(1);
  });
});

describe("stemming and content words", () => {
  it("folds the inflections of one word together", () => {
    expect(stem("rises")).toBe(stem("rising"));
    expect(stem("rise")).toBe(stem("rising"));
    expect(stem("prices")).toBe(stem("price"));
    expect(stem("cities")).toBe(stem("city"));
  });

  it("drops function words and figures", () => {
    expect(contentWords("The number of cars has risen by 40")).toEqual(["number", "car", "risen"]);
  });
});

describe("echoShare — the restatement detector", () => {
  const claim = "Cities should charge drivers to enter the centre.";

  it("scores a restatement high", () => {
    expect(echoShare("Charging drivers to enter city centres is a good idea.", claim)).toBeGreaterThan(0.5);
  });

  it("scores a real development low", () => {
    const added = "This is because a congestion charge prices the least necessary journeys off the road first.";
    expect(echoShare(added, claim)).toBeLessThan(0.3);
  });

  it("calls nothing unfresh rather than perfectly fresh", () => {
    expect(echoShare("", claim)).toBe(1);
  });
});

describe("the checklist", () => {
  it("ticks nothing on an empty box", () => {
    expect(runChecks("", ALTHOUGH.checks, ALTHOUGH.source.join(" "))).toEqual([false, false, false]);
  });

  it("ticks each line as it lands", () => {
    const given = ALTHOUGH.source.join(" ");
    expect(runChecks("Although", ALTHOUGH.checks, given)).toEqual([true, false, true]);
    expect(runChecks(ALTHOUGH.model, ALTHOUGH.checks, given)).toEqual([true, true, true]);
  });

  it("will not accept a word that merely starts the same way", () => {
    expect(runChecks("Althoughtful buyers still pay.", ALTHOUGH.checks, "")[0]).toBe(false);
  });

  it("finds a phrase that carries punctuation", () => {
    const checks: ProduceCheck[] = [{ label: "x", rule: { test: "contains", all: ["although"] } }];
    expect(runChecks("Cars are dear, although sales rise.", checks, "")).toEqual([true]);
  });

  it("accepts an inflected form of a word it was told to keep", () => {
    const typed = "Although the price of electric cars is expensive, sales rose.";
    expect(runChecks(typed, ALTHOUGH.checks, "")[1]).toBe(true);
  });
});

describe("grading", () => {
  it("passes the model answer", () => {
    expect(checkTransform(ALTHOUGH, ALTHOUGH.model)).toBe(true);
    expect(checkExtend(REASON, REASON.model)).toBe(true);
  });

  it("refuses a recast that dropped half the meaning", () => {
    expect(checkTransform(ALTHOUGH, "Although sales are rising quickly.")).toBe(false);
  });

  it("refuses two sentences where one was asked for", () => {
    expect(checkTransform(ALTHOUGH, "Although electric cars are expensive. Sales are rising quickly.")).toBe(false);
  });

  it("accepts a correct answer that is nothing like the model", () => {
    expect(checkTransform(ALTHOUGH, "Although they remain expensive, electric car sales climb fast.")).toBe(true);
  });

  it("refuses a development that is the claim again", () => {
    expect(checkExtend(REASON, "This is because cities should charge drivers entering the centre.")).toBe(false);
  });
});

describe("validation", () => {
  it("accepts a well-formed exercise of each kind", () => {
    expect(validateExercise(ALTHOUGH)).toBeNull();
    expect(validateExercise(REASON)).toBeNull();
  });

  it("refuses a checklist the model answer cannot pass", () => {
    const broken: TransformExercise = {
      ...ALTHOUGH,
      checks: [...ALTHOUGH.checks.slice(0, 2), { label: "No figures", rule: { test: "no-digits" } }],
      model: "Although electric cars are expensive, sales rose by 40% last year.",
    };
    expect(validateExercise(broken)).toMatch(/model answer fails check 3/);
  });

  it("refuses two checks that use the same test", () => {
    const doubled: TransformExercise = {
      ...ALTHOUGH,
      checks: [...ALTHOUGH.checks, { label: "Also starts right", rule: { test: "starts", any: ["although"] } }],
    };
    expect(validateExercise(doubled)).toMatch(/same test/);
  });

  it("refuses a single-check exercise", () => {
    expect(validateExercise({ ...ALTHOUGH, checks: ALTHOUGH.checks.slice(0, 1) })).toMatch(/at least 2 checks/);
  });

  it("refuses an unlabelled check", () => {
    const blank: TransformExercise = {
      ...ALTHOUGH,
      checks: [{ label: "  ", rule: { test: "starts", any: ["although"] } }, ...ALTHOUGH.checks.slice(1)],
    };
    expect(validateExercise(blank)).toMatch(/no label/);
  });

  it("refuses an impossible word window", () => {
    const bad: TransformExercise = {
      ...ALTHOUGH,
      checks: [...ALTHOUGH.checks.slice(0, 2), { label: "Length", rule: { test: "words", min: 20, max: 5 } }],
    };
    expect(validateExercise(bad)).toMatch(/below min/);
  });
});
