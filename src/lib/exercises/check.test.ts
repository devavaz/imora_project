import { describe, expect, it } from "vitest";

import {
  bankCanBuild,
  checkFlashcard,
  checkGap,
  checkVerdict,
  rankOfKind,
  validateSet,
  canonicalTokens,
  checkBuilder,
  checkChoice,
  checkErrorHunt,
  checkExercise,
  checkMatch,
  matchingRights,
  joinTokens,
  matchTiles,
  normalizeSentence,
  unframeSentence,
  partitionExercises,
  seedFrom,
  seededShuffle,
  shuffledBank,
  validateExercise,
} from "./check";
import type {
  BuilderExercise,
  ChoiceExercise,
  ErrorHuntExercise,
  Exercise,
  FlashcardExercise,
  GapExercise,
  MatchingExercise,
  VerdictExercise,
} from "./types";

const HUNT: ErrorHuntExercise = {
  kind: "error-hunt",
  id: "h1",
  prompt: "Xato so'zni toping.",
  tokens: ["The", "report", "describes", "various", "ecosystem", "in", "the", "region."],
  wrong: 4,
  fix: "ecosystems",
  why: "…",
};

const BUILD: BuilderExercise = {
  kind: "builder",
  id: "b1",
  prompt: "Gapni tuzing.",
  bank: ["although", "governments", "have", "introduced", "recycling", "schemes,", "household", "waste", "has", "continued", "to", "rise"],
  accept: [
    "Although governments have introduced recycling schemes, household waste has continued to rise.",
  ],
  why: "…",
};

describe("normalizeSentence", () => {
  it("folds typography but never case or punctuation", () => {
    expect(normalizeSentence("don’t   stop")).toBe("don't stop");
    expect(normalizeSentence("a — b")).toBe("a - b");
    // The comma is the lesson; it does not get normalised away.
    expect(normalizeSentence("Although x, y")).not.toBe(normalizeSentence("although x y"));
  });
});

describe("joinTokens", () => {
  it("spaces tiles apart", () => {
    expect(joinTokens(["household", "waste", "has", "risen."])).toBe("household waste has risen.");
  });

  it("does not put a space before a bare punctuation tile", () => {
    expect(joinTokens(["schemes", ",", "household"])).toBe("schemes, household");
  });

  it("ignores blank tiles", () => {
    expect(joinTokens(["a", "  ", "b"])).toBe("a b");
  });
});

describe("checkErrorHunt", () => {
  it("accepts only the wrong token", () => {
    expect(checkErrorHunt(HUNT, 4)).toBe(true);
    expect(checkErrorHunt(HUNT, 3)).toBe(false);
    expect(checkErrorHunt(HUNT, -1)).toBe(false);
  });
});

describe("checkBuilder", () => {
  it("accepts the canonical order", () => {
    expect(checkBuilder(BUILD, BUILD.accept[0].split(" "))).toBe(true);
  });

  it("rejects a comma splice built from the same words", () => {
    expect(
      checkBuilder(BUILD, [
        "household", "waste", "has", "continued", "to", "rise",
        "although", "governments", "have", "introduced", "recycling", "schemes,",
      ]),
    ).toBe(false);
  });

  it("rejects an empty answer", () => {
    expect(checkBuilder(BUILD, [])).toBe(false);
  });

  /**
   * An exercise with two genuinely correct word orders can now say so, and the
   * frame is what used to stop it: the fronted clause needs a lower-case
   * "because" and a capital "The" from a bank that carried the opposite of
   * both. With tiles bare, the same nine of them build either sentence.
   */
  it("accepts a second authored word order when there is one", () => {
    const two: BuilderExercise = {
      ...BUILD,
      id: "b2",
      // The bare "," is what lets the clause front: English needs it there and
      // does not want it in the other order, so it is a tile rather than
      // luggage on "small".
      bank: ["the", "results", "were", "surprising", "because", "the", "sample", "was", "small", ","],
      accept: [
        "The results were surprising because the sample was small.",
        "Because the sample was small, the results were surprising.",
      ],
    };
    expect(validateExercise(two)).toBeNull();
    expect(checkBuilder(two, ["the", "results", "were", "surprising", "because", "the", "sample", "was", "small"])).toBe(true);
    expect(checkBuilder(two, ["because", "the", "sample", "was", "small", ",", "the", "results", "were", "surprising"])).toBe(true);
    // Still one sentence per accepted order — a bank is not a licence to
    // reorder freely.
    expect(checkBuilder(two, ["the", "sample", "was", "small", "because", "the", "results", "were", "surprising"])).toBe(false);
  });

  it("catches an accepted sentence the bank cannot actually produce", () => {
    const stale: BuilderExercise = {
      ...BUILD,
      id: "b3",
      // The sentence was reworded to "risen" and the bank still says "rise" —
      // the reader would be trapped, so the validator has to say so first.
      accept: ["Although governments have introduced recycling schemes, household waste has risen."],
    };
    expect(validateExercise(stale)).toMatch(/cannot build/);
  });
});

describe("matchTiles", () => {
  it("returns the tiles in the order that builds the sentence", () => {
    expect(matchTiles(["waste", "household", "rises"], "Household waste rises.")).toEqual([
      "household",
      "waste",
      "rises",
    ]);
  });

  it("handles multi-word tiles", () => {
    expect(
      matchTiles(["have introduced", "governments", "schemes"], "Governments have introduced schemes."),
    ).toEqual(["governments", "have introduced", "schemes"]);
  });

  it("will not let a tile stand in for a longer word", () => {
    expect(matchTiles(["waste", "has", "rise"], "waste has risen")).toBeNull();
  });

  it("ignores distractor tiles it does not need", () => {
    expect(bankCanBuild(["a", "cat", "sat", "dog"], "A cat sat.")).toBe(true);
  });

  it("cannot reuse a tile it only has once", () => {
    expect(bankCanBuild(["the", "cat", "saw", "mouse"], "the cat saw the mouse")).toBe(false);
  });
});

describe("seededShuffle", () => {
  it("is deterministic — same seed, same order (SSR and client agree)", () => {
    const items = ["a", "b", "c", "d", "e", "f", "g"];
    expect(seededShuffle(items, seedFrom("b1"))).toEqual(seededShuffle(items, seedFrom("b1")));
  });

  it("actually shuffles, and keeps every tile", () => {
    const items = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const out = seededShuffle(items, seedFrom("some-id"));
    expect(out).not.toEqual(items);
    expect([...out].sort()).toEqual([...items].sort());
  });

  it("gives a builder's bank a stable presentation order", () => {
    expect(shuffledBank(BUILD)).toEqual(shuffledBank(BUILD));
    expect([...shuffledBank(BUILD)].sort()).toEqual([...BUILD.bank].sort());
  });

  it("does not hand the answer over by leaving the bank in order", () => {
    expect(shuffledBank(BUILD)).not.toEqual(BUILD.bank);
  });
});

describe("canonicalTokens", () => {
  it("reveals real tiles, not words split off a string", () => {
    expect(joinTokens(canonicalTokens(BUILD))).toBe(unframeSentence(BUILD.accept[0]));
  });
});

describe("validateExercise", () => {
  it("passes well-formed exercises", () => {
    expect(validateExercise(HUNT)).toBeNull();
    expect(validateExercise(BUILD)).toBeNull();
  });

  it("catches an index that outlived its token", () => {
    expect(validateExercise({ ...HUNT, wrong: 99 })).toMatch(/outside the sentence/);
  });

  it("catches a fix that changes nothing", () => {
    expect(validateExercise({ ...HUNT, fix: "ecosystem" })).toMatch(/same as the token/);
  });

  it("catches an answer the bank can no longer build", () => {
    expect(
      validateExercise({ ...BUILD, accept: ["Although governments introduced schemes."] }),
    ).toMatch(/cannot build/);
  });

  it("catches empty prose", () => {
    expect(validateExercise({ ...HUNT, why: "  " })).toMatch(/missing why/);
  });
});

describe("partitionExercises", () => {
  it("keeps the good ones and reports the rest", () => {
    const { usable, problems } = partitionExercises([HUNT, { ...BUILD, accept: [] }]);
    expect(usable).toEqual([HUNT]);
    expect(problems).toHaveLength(1);
  });
});

describe("checkExercise", () => {
  it("dispatches on kind and refuses a mismatched answer shape", () => {
    expect(checkExercise(HUNT, 4)).toBe(true);
    expect(checkExercise(HUNT, ["ecosystems"])).toBe(false);
    expect(checkExercise(BUILD, 0)).toBe(false);
    expect(checkExercise(BUILD, BUILD.accept[0].split(" "))).toBe(true);
  });
});

// ── Practice scoring ─────────────────────────────────────────────────────────

const result = (over: Partial<import("./types").ExerciseResult> = {}) => ({
  id: "x",
  kind: "error-hunt" as const,
  firstTry: true,
  attempts: 1,
  revealed: false,
  ...over,
});

describe("practice bonus", () => {
  it("pays only for a whole set answered first try", async () => {
    const { PRACTICE_BONUS_XP, bonusFor, isFlawless } = await import("./score");
    expect(isFlawless([result(), result()])).toBe(true);
    expect(bonusFor([result(), result()])).toBe(PRACTICE_BONUS_XP);
    expect(bonusFor([result(), result({ firstTry: false })])).toBe(0);
    expect(bonusFor([result({ revealed: true, firstTry: false })])).toBe(0);
  });

  it("is not vacuously true for a lesson with no exercises", async () => {
    const { isFlawless, bonusFor } = await import("./score");
    expect(isFlawless([])).toBe(false);
    expect(bonusFor([])).toBe(0);
  });

  it("tracks the trailing run, not the total", async () => {
    const { comboOf } = await import("./score");
    expect(comboOf([result(), result(), result()])).toBe(3);
    expect(comboOf([result(), result({ firstTry: false }), result()])).toBe(1);
    expect(comboOf([result({ firstTry: false })])).toBe(0);
  });
});

// ── The two lower rungs ──────────────────────────────────────────────────────

const VERDICT: VerdictExercise = {
  kind: "verdict",
  id: "v1",
  prompt: "Bu butun gapmi?",
  sentence: "Although the policy was expensive.",
  correct: false,
  fix: "Although the policy was expensive, it reduced traffic.",
  why: "…",
};

const CARD: FlashcardExercise = {
  kind: "flashcard",
  id: "f1",
  prompt: "Eslang, keyin kartani aylantiring.",
  front: "Clause bo'lishi uchun nima kerak?",
  back: "Ega va shaxsli fe'l.",
  example: "The number of cars is increasing.",
  why: "…",
};

const GAP: GapExercise = {
  kind: "gap",
  id: "g1",
  prompt: "Qaysi shakl?",
  sentence: "The number of cars ___ every year.",
  options: ["is increasing", "increasing", "to increase"],
  answer: 0,
  why: "…",
};

describe("checkVerdict", () => {
  it("grades the claim, not the sentence", () => {
    expect(checkVerdict(VERDICT, false)).toBe(true);
    expect(checkVerdict(VERDICT, true)).toBe(false);
    expect(checkVerdict({ ...VERDICT, correct: true, fix: undefined }, true)).toBe(true);
  });
});

describe("checkGap", () => {
  it("accepts only the keyed option", () => {
    expect(checkGap(GAP, 0)).toBe(true);
    expect(checkGap(GAP, 1)).toBe(false);
    expect(checkGap(GAP, 9)).toBe(false);
  });
});

describe("validateExercise — verdict", () => {
  it("passes a well-formed one", () => {
    expect(validateExercise(VERDICT)).toBeNull();
  });

  it("insists a wrong sentence carries its repair", () => {
    expect(validateExercise({ ...VERDICT, fix: undefined })).toMatch(/must carry its fix/);
  });

  it("refuses a repair on a sentence that was already right", () => {
    expect(validateExercise({ ...VERDICT, correct: true })).toMatch(/cannot have a fix/);
  });

  it("catches a fix identical to the sentence", () => {
    expect(validateExercise({ ...VERDICT, fix: VERDICT.sentence })).toMatch(/same as the sentence/);
  });
});

describe("validateExercise — gap", () => {
  it("passes a well-formed one", () => {
    expect(validateExercise(GAP)).toBeNull();
  });

  it("needs exactly one blank", () => {
    expect(validateExercise({ ...GAP, sentence: "No blank here." })).toMatch(/no ___ blank/);
    expect(validateExercise({ ...GAP, sentence: "___ and ___" })).toMatch(/more than one blank/);
  });

  it("catches an answer index outside the options", () => {
    expect(validateExercise({ ...GAP, answer: 7 })).toMatch(/outside the options/);
  });

  it("catches duplicate options — two right answers is no question", () => {
    expect(
      validateExercise({ ...GAP, options: ["is increasing", "is increasing"], answer: 0 }),
    ).toMatch(/duplicate options/);
  });

  it("bounds the option count", () => {
    expect(validateExercise({ ...GAP, options: ["one"], answer: 0 })).toMatch(/2-4 options/);
  });
});

describe("the ladder", () => {
  it("ranks the kinds by what they demand", () => {
    expect(rankOfKind("flashcard")).toBeLessThan(rankOfKind("choice"));
    // Naming a rule is knowledge; judging a sentence is application.
    expect(rankOfKind("choice")).toBeLessThan(rankOfKind("verdict"));
    expect(rankOfKind("verdict")).toBeLessThan(rankOfKind("gap"));
    // A gap is one slot with a sentence helping; matching is the whole system.
    expect(rankOfKind("gap")).toBeLessThan(rankOfKind("matching"));
    expect(rankOfKind("matching")).toBeLessThan(rankOfKind("error-hunt"));
    expect(rankOfKind("error-hunt")).toBeLessThan(rankOfKind("builder"));
  });

  it("accepts a set that climbs", () => {
    expect(validateSet([CARD, VERDICT, GAP, HUNT, BUILD])).toBeNull();
    expect(validateSet([VERDICT, GAP, HUNT, BUILD])).toBeNull();
    expect(validateSet([HUNT, BUILD])).toBeNull();
    // Repeats of one rung are fine as long as the set still rises.
    expect(validateSet([GAP, { ...GAP, id: "g2" }, BUILD])).toBeNull();
  });

  it("rejects a set that goes back downhill", () => {
    expect(validateSet([BUILD, HUNT])).toMatch(/has to climb/);
    // The self-graded rung is the lowest, so it can only ever open a set —
    // which is what stops one from *finishing* on a card and proving nothing.
    expect(validateSet([VERDICT, CARD])).toMatch(/has to climb/);
    expect(validateSet([HUNT, GAP, BUILD])).toMatch(/has to climb/);
  });

  it("rejects a set that only ever asks one thing", () => {
    expect(validateSet([GAP, { ...GAP, id: "g2" }])).toMatch(/two different kinds/);
  });

  it("bounds the length — a set is practice, not a test", () => {
    expect(validateSet([VERDICT])).toMatch(/at least 2/);
    const long: Exercise[] = [VERDICT, GAP, HUNT, BUILD, BUILD, BUILD, BUILD, BUILD, BUILD];
    expect(validateSet(long)).toMatch(/more than 8/);
  });
});

describe("checkExercise — every kind", () => {
  it("dispatches on kind and refuses a mismatched answer shape", () => {
    expect(checkExercise(VERDICT, false)).toBe(true);
    expect(checkExercise(VERDICT, 0)).toBe(false);
    expect(checkExercise(GAP, 0)).toBe(true);
    expect(checkExercise(GAP, true)).toBe(false);
    expect(checkExercise(CARD, true)).toBe(true);
    expect(checkExercise(CARD, false)).toBe(false);
    expect(checkExercise(CARD, 1)).toBe(false);
  });
});

// ── Recall: the self-graded rung ─────────────────────────────────────────────

describe("checkFlashcard", () => {
  it("takes the reader at their word — there is nothing else to grade", () => {
    expect(checkFlashcard(CARD, true)).toBe(true);
    expect(checkFlashcard(CARD, false)).toBe(false);
  });
});

describe("validateExercise — flashcard", () => {
  it("accepts a card with a cue and an answer", () => {
    expect(validateExercise(CARD)).toBeNull();
    expect(validateExercise({ ...CARD, example: undefined })).toBeNull();
  });

  it("refuses a face it cannot show", () => {
    expect(validateExercise({ ...CARD, front: "  " })).toMatch(/missing front/);
    expect(validateExercise({ ...CARD, back: "" })).toMatch(/missing back/);
    expect(validateExercise({ ...CARD, example: "  " })).toMatch(/blank example/);
  });

  it("refuses a back that just repeats the front", () => {
    // Nothing to recall: read the answer, flip, read it again, claim you knew.
    expect(validateExercise({ ...CARD, back: CARD.front })).toMatch(/repeats the front/);
    expect(validateExercise({ ...CARD, back: `${CARD.front}  ` })).toMatch(/repeats the front/);
  });
});

describe("the practice bonus and self-graded kinds", () => {
  it("ignores flashcards when deciding a set was flawless", async () => {
    const { isFlawless } = await import("./score");
    const card = result({ kind: "flashcard", firstTry: false, attempts: 2 });
    // "I didn't know it" is honesty, not a miss — the graded half still stands.
    expect(isFlawless([card, result()])).toBe(true);
    expect(isFlawless([card, result({ firstTry: false })])).toBe(false);
  });

  it("pays nothing for a set that graded nothing", async () => {
    const { isFlawless, bonusFor } = await import("./score");
    const card = result({ kind: "flashcard" });
    expect(isFlawless([card, { ...card, id: "y" }])).toBe(false);
    expect(bonusFor([card])).toBe(0);
  });
});


// ── Know: the graded counterpart of the recall card ──────────────────────────

const CHOICE: ChoiceExercise = {
  kind: "choice",
  id: "c1",
  prompt: "To'g'ri javobni tanlang.",
  question: "Which subject does the verb in \"The number of students ___\" agree with?",
  options: ["number — it is singular", "students — it is nearest", "both, either is accepted"],
  answer: 0,
  why: "…",
};

describe("checkChoice", () => {
  it("marks the key and nothing else", () => {
    expect(checkChoice(CHOICE, 0)).toBe(true);
    expect(checkChoice(CHOICE, 1)).toBe(false);
    expect(checkChoice(CHOICE, 2)).toBe(false);
    // A tap outside the options is not an answer — no throw, no accident.
    expect(checkChoice(CHOICE, -1)).toBe(false);
    expect(checkChoice(CHOICE, 9)).toBe(false);
  });
});

describe("validateExercise — choice", () => {
  it("accepts a well-formed question", () => {
    expect(validateExercise(CHOICE)).toBeNull();
  });

  it("insists it is actually a question", () => {
    expect(validateExercise({ ...CHOICE, question: "  " })).toMatch(/missing question/);
    expect(validateExercise({ ...CHOICE, question: "The number is singular." }))
      .toMatch(/does not end in/);
  });

  it("bounds the options", () => {
    expect(validateExercise({ ...CHOICE, options: ["a", "b"], answer: 0 })).toMatch(/3-5 options/);
    expect(validateExercise({ ...CHOICE, options: ["a", "b", "c", "d", "e", "f"], answer: 0 }))
      .toMatch(/3-5 options/);
    expect(validateExercise({ ...CHOICE, options: ["a", "b", " "] })).toMatch(/blank option/);
  });

  it("refuses two options that say the same thing", () => {
    // Two identical options make one of them unmarkable — and if the duplicate
    // is the key, a correct tap can be scored wrong.
    expect(validateExercise({ ...CHOICE, options: ["a", "b", "a"] })).toMatch(/duplicate options/);
    expect(validateExercise({ ...CHOICE, options: ["don't", "b", "don\u2019t"] }))
      .toMatch(/duplicate options/);
  });

  it("refuses an answer that is not one of them", () => {
    expect(validateExercise({ ...CHOICE, answer: 3 })).toMatch(/outside the options/);
    expect(validateExercise({ ...CHOICE, answer: -1 })).toMatch(/outside the options/);
    expect(validateExercise({ ...CHOICE, answer: 1.5 })).toMatch(/not an index/);
  });
});

// ── Connect: the board ───────────────────────────────────────────────────────

const MATCH: MatchingExercise = {
  kind: "matching",
  id: "m1",
  prompt: "Juftlarni toping.",
  pairs: [
    { left: "each of the students", right: "was" },
    { left: "the number of students", right: "has" },
    { left: "a number of students", right: "have" },
    { left: "the data", right: "were" },
  ],
  why: "…",
};

describe("checkMatch", () => {
  it("pairs a left card with the right card from its own entry", () => {
    expect(checkMatch(MATCH, 0, 0)).toBe(true);
    expect(checkMatch(MATCH, 2, 2)).toBe(true);
    expect(checkMatch(MATCH, 0, 1)).toBe(false);
    expect(checkMatch(MATCH, 3, 0)).toBe(false);
  });
});

describe("matchingRights", () => {
  it("deals every card exactly once", () => {
    const order = matchingRights(MATCH);
    expect(order.length).toBe(MATCH.pairs.length);
    expect([...order].sort()).toEqual([0, 1, 2, 3]);
  });

  it("is stable — the same board on the server and on the client", () => {
    expect(matchingRights(MATCH)).toEqual(matchingRights(MATCH));
    // Keyed to the exercise, not to a global: a different id deals differently.
    expect(matchingRights({ ...MATCH, id: "m2" })).not.toEqual(matchingRights(MATCH));
  });

  it("never deals the board already solved", () => {
    // The one outcome that has to be impossible: an identity order makes the
    // answer "tap straight across", and it is a bug no reader would report.
    // Every id must clear it, not just the ones we happened to try.
    for (let n = 3; n <= 5; n++) {
      const pairs = Array.from({ length: n }, (_, i) => ({ left: `l${i}`, right: `r${i}` }));
      for (let seed = 0; seed < 400; seed++) {
        const order = matchingRights({ ...MATCH, id: `probe-${n}-${seed}`, pairs });
        expect([...order].sort((a, b) => a - b)).toEqual(pairs.map((_, i) => i));
        expect(order.every((at, i) => at === i)).toBe(false);
      }
    }
  });
});

describe("validateExercise — matching", () => {
  it("accepts a well-formed board", () => {
    expect(validateExercise(MATCH)).toBeNull();
  });

  it("refuses a board small enough to solve by elimination", () => {
    // With two pairs the second answer is free, so the exercise asks one
    // question and charges the reader for two.
    expect(validateExercise({ ...MATCH, pairs: MATCH.pairs.slice(0, 2) })).toMatch(/3-5 pairs/);
    expect(validateExercise({ ...MATCH, pairs: [...MATCH.pairs, ...MATCH.pairs] }))
      .toMatch(/3-5 pairs/);
  });

  it("refuses a blank card", () => {
    const pairs = MATCH.pairs.map((p, i) => (i === 1 ? { ...p, left: "  " } : p));
    expect(validateExercise({ ...MATCH, pairs })).toMatch(/blank left card/);
    const rights = MATCH.pairs.map((p, i) => (i === 1 ? { ...p, right: "" } : p));
    expect(validateExercise({ ...MATCH, pairs: rights })).toMatch(/blank right card/);
  });

  it("refuses a repeated card, which makes a pairing ambiguous", () => {
    // Two identical rights means two boards are correct and only one scores.
    const dupRight = MATCH.pairs.map((p, i) => (i === 1 ? { ...p, right: "was" } : p));
    expect(validateExercise({ ...MATCH, pairs: dupRight })).toMatch(/duplicate right card/);
    const dupLeft = MATCH.pairs.map((p, i) => (i === 1 ? { ...p, left: "the data" } : p));
    expect(validateExercise({ ...MATCH, pairs: dupLeft })).toMatch(/duplicate left card/);
  });
});

describe("the ladder — with the two new rungs on it", () => {
  it("accepts a set that climbs through them", () => {
    expect(validateSet([CARD, CHOICE, VERDICT, MATCH, BUILD])).toBeNull();
    expect(validateSet([CHOICE, GAP, MATCH, HUNT, BUILD])).toBeNull();
    expect(validateSet([MATCH, BUILD])).toBeNull();
  });

  it("still refuses a set that goes back downhill", () => {
    expect(validateSet([VERDICT, CHOICE])).toMatch(/has to climb/);
    expect(validateSet([HUNT, MATCH])).toMatch(/has to climb/);
    expect(validateSet([MATCH, GAP, BUILD])).toMatch(/has to climb/);
  });

  it("lets a hard node walk the whole ladder, and still stops at eight", () => {
    // The cap used to be five, which made "not every rung" a side effect of
    // length rather than a decision. At eight a node with real sub-cases can
    // climb all seven if that is what it needs — what keeps the ladder a range
    // rather than a checklist is now the corpus variety guard in
    // `data/curriculum/exercises.test.ts`, which is where it belongs: one set
    // using every rung is fine, every set using every rung is the monotony.
    expect(validateSet([CARD, CHOICE, VERDICT, GAP, MATCH, HUNT, BUILD])).toBeNull();
    expect(validateSet([CARD, CHOICE, VERDICT, GAP, MATCH, HUNT, BUILD, BUILD, BUILD]))
      .toMatch(/more than 8/);
  });
});

describe("checkExercise — the new kinds", () => {
  it("dispatches choice on an index", () => {
    expect(checkExercise(CHOICE, 0)).toBe(true);
    expect(checkExercise(CHOICE, 1)).toBe(false);
    expect(checkExercise(CHOICE, true)).toBe(false);
  });

  it("asks of matching only whether the board is full", () => {
    // A board is graded pair by pair through `checkMatch`; there is no single
    // answer to hand this function, and inventing a wire format for one would
    // duplicate state the deck already holds.
    expect(checkExercise(MATCH, ["a", "b", "c", "d"])).toBe(true);
    expect(checkExercise(MATCH, ["a", "b", "c"])).toBe(false);
    expect(checkExercise(MATCH, 0)).toBe(false);
  });
});
