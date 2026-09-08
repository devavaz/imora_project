/**
 * The exercise contract — the one copy.
 *
 * A lesson body teaches; an exercise is where the reader finds out whether they
 * actually learned it. This file is the *shape* of that second half, and it
 * lives under `src/lib` for the same reason `curriculum-core.ts` does: every
 * consumer imports these declarations rather than re-typing them and drifting.
 *
 * **Zero imports.** No React, no fs, no db — the contract stays pure.
 *
 * Eight kinds ship, and they are a ladder rather than a menu — see
 * `EXERCISE_LADDER` below for the rungs and why a set has to climb them.
 *
 * A free-text answer is deliberately absent. "Rewrite this sentence" is the
 * exercise a grammar course most wants, and it is the one that cannot be graded
 * without either shipping the answer key to the client or sending every keypress
 * to a model. `builder` is the honest version of it: the reader composes the
 * structure themselves, out of parts, and the grading stays exact.
 */

export type ExerciseKind =
  | "flashcard"
  | "choice"
  | "verdict"
  | "gap"
  | "matching"
  | "error-hunt"
  | "builder"
  | "typing";

/**
 * The eight kinds, ordered by what they demand of the reader.
 *
 *   flashcard   — *recall*  : say the rule back before the lesson tests it.
 *   choice      — *know*    : which of these statements about the rule is true.
 *   verdict     — *notice*  : something is wrong here. Yes or no.
 *   gap         — *choose*  : which form belongs in this slot.
 *   matching    — *connect* : which cue goes with which form, all at once.
 *   error-hunt  — *repair*  : which word is wrong, and what should it be.
 *   builder     — *produce* : write the structure yourself, from parts.
 *   typing      — *write*   : the whole sentence, every character, by hand.
 *
 * This is a ladder, not a menu, and a practice set is required to climb it
 * (`validateSet`). Noticing an error and being able to write the structure that
 * avoids one are different skills, and only the last rung moves a band — a set
 * that never gets there has tested recognition four times and production none.
 *
 * A set is capped at eight. Seven rungs therefore *fit*, but fitting is not the
 * instruction: the author picks the stretch this lesson needs and still has to
 * finish above where they started. A node with one form to place should spend
 * three or four rungs on it; a node with four sub-cases can spend seven and a
 * second production item. The cap was five until every set in the corpus was
 * five, which is what a ceiling low enough to be a default always produces.
 *
 * **`flashcard` sits at rung 0 for a reason that is not about difficulty.**
 * Recalling a rule from a bare cue is *harder* than spotting a broken sentence.
 * But the ladder ranks evidence, not effort, and a flashcard is graded by the
 * reader — "I knew it" is a claim, never a demonstration. So it primes the rule
 * and then hands over to the rungs that can prove something. Being lowest is
 * also what keeps it out of the last slot: a set climbs and must use at least
 * two kinds, so it can never *finish* on the self-graded one.
 *
 * **`choice` is the graded version of that card**, which is why it sits
 * directly above it: same question — do you know what the rule says — asked in
 * a form the app can actually mark. It stays *below* `verdict` because naming a
 * rule is knowledge and judging a sentence is application; a reader can recite
 * "each is singular" and still not see it in the wild, and the rung above is
 * where that gets found out.
 *
 * **`typing` is the top rung, and it is the one rung that is not a claim about
 * language.** Copying a sentence proves nothing about grammar — but IELTS on a
 * computer is typed, and between knowing what the sentence should say and
 * having written it stands a keyboard most candidates here have never written
 * English on. At 20 wpm the keystrokes alone are 12 of Task 2's 40 minutes,
 * spent before a word is planned. So it sits above `builder` on the strength of
 * what it asks the reader to do rather than what it proves they know: builder
 * assembles a sentence out of tiles they were handed, typing produces every
 * character of it, which is what the exam actually collects. A set that ends
 * here ends the way the paper does.
 *
 * It follows that the sentence must be worth typing. The kind is designed
 * around a *model answer* — the sentence the rungs below have just established
 * is the right one for this chart — so the reader is not transcribing filler,
 * they are writing out the answer they worked for.
 *
 * **`matching` sits above `gap` because it asks about a system, not a slot.**
 * A gap is one decision with the sentence around it doing half the work.
 * Matching puts every contrast on screen at once and gives no context to any of
 * them, so the reader has to hold the whole distinction rather than the one
 * instance in front of them. It stays below `error-hunt`: everything it needs
 * is still on the page to be selected, and nothing is repaired or written.
 */
export const EXERCISE_LADDER: readonly ExerciseKind[] = [
  "flashcard",
  "choice",
  "verdict",
  "gap",
  "matching",
  "error-hunt",
  "builder",
  "typing",
] as const;

/**
 * Kinds whose result is the reader's own claim rather than a graded answer.
 *
 * `score.ts` drops these before deciding a set was flawless — the bonus has to
 * keep meaning "you answered correctly, unaided", and a button labelled "I knew
 * it" cannot carry that.
 */
export const SELF_GRADED_KINDS: readonly ExerciseKind[] = ["flashcard"] as const;

interface ExerciseBase {
  /** Stable within its lesson; used as a React key and in results. */
  id: string;
  /** The instruction. One line, imperative. */
  prompt: string;
  /** Shown after the answer lands — the *why*, never a restatement of the rule. */
  why: string;
}

/**
 * One sentence, exactly one wrong token. The reader taps it and is shown the
 * correction in place.
 *
 * `tokens` are display units, punctuation attached (`"schemes,"`), because that
 * is how a reader parses a sentence — and because a lone comma tile turns a
 * grammar exercise into a typography puzzle.
 */
export interface ErrorHuntExercise extends ExerciseBase {
  kind: "error-hunt";
  tokens: string[];
  /** Index into `tokens` of the one that is wrong. */
  wrong: number;
  /** What that token should have been — a replacement, so omissions work too. */
  fix: string;
}

/**
 * Build the sentence from a bank of tiles.
 *
 * `bank` may hold more tiles than any answer needs — a distractor tile is what
 * stops the exercise from being solvable by elimination once two tiles remain.
 * `accept` lists whole sentences, so an exercise with two genuinely correct
 * word orders can say so instead of marking one of them wrong.
 */
export interface BuilderExercise extends ExerciseBase {
  kind: "builder";
  bank: string[];
  /** Every accepted sentence, written out. The first is the canonical one. */
  accept: string[];
  /** Optional nudge, revealed only after a wrong attempt. */
  hint?: string;
}

/**
 * One sentence, thumbs up or down. The cheapest rung to author (a sentence and
 * a boolean) and the fastest to answer, which is what makes it the right way to
 * open a set: it warms the rule up before asking anyone to act on it.
 *
 * A wrong sentence must carry its `fix`. "That was wrong" without the repair
 * teaches suspicion, not grammar.
 */
export interface VerdictExercise extends ExerciseBase {
  kind: "verdict";
  sentence: string;
  /** Is the sentence grammatical? */
  correct: boolean;
  /** The corrected sentence. Required when `correct` is false, absent when true. */
  fix?: string;
}

/**
 * One blank, a few forms. The classic, and the rung between noticing that
 * something is wrong and knowing what to do about it.
 *
 * `sentence` marks the blank with `___`. Options are forms of the same thing —
 * "has risen / have risen / rising" — never four unrelated words, or the
 * exercise tests vocabulary.
 */
export interface GapExercise extends ExerciseBase {
  kind: "gap";
  sentence: string;
  options: string[];
  /** 0-based index into `options`. */
  answer: number;
}

/**
 * A cue on the front, the rule on the back, and the reader's own verdict on
 * whether they had it. The one kind that asks for *recall* — everything below
 * it on the page is already showing the reader the answer somewhere.
 *
 * It is the same card the vocabulary review deals, pointed at a grammar rule
 * instead of a headword: read the cue, answer it in your head, flip, be honest.
 * Honesty is the whole mechanism, which is why it earns no bonus (see
 * `SELF_GRADED_KINDS`) — nothing here is worth lying to yourself for.
 *
 * `front` is the cue and `back` the answer being recalled; `prompt` stays the
 * instruction, as on every other kind. `example` is one sentence showing the
 * rule at work — a rule stated abstractly is a definition, not a usable form.
 */
export interface FlashcardExercise extends ExerciseBase {
  kind: "flashcard";
  /** The cue. A question about the rule, short enough to hold in your head. */
  front: string;
  /** What the reader was trying to recall. */
  back: string;
  /** One sentence showing the rule in use. Shown with the back. */
  example?: string;
}

/**
 * A question about the rule, and three to five answers to it.
 *
 * The graded counterpart of the flashcard: same question — do you know what the
 * rule *says* — but marked by the app instead of by the reader. That is the
 * whole reason it exists as a separate kind rather than as a flashcard with
 * buttons; a self-graded card cannot pay a bonus or fail anybody.
 *
 * **It is not `gap` with the sentence removed.** A gap asks which *form* fits a
 * slot, and its options are forms of one thing ("has risen / have risen"). A
 * choice asks what the rule is, and its options are competing accounts of it —
 * which means the distractors have to be things a learner actually believes,
 * not filler. Four options that are obviously three wrong and one right test
 * reading speed.
 *
 * `question` stands alone: it is a question, so it ends in a question mark and
 * does not need the sentence-with-a-blank apparatus.
 */
export interface ChoiceExercise extends ExerciseBase {
  kind: "choice";
  /** The question. One sentence, ending in "?". */
  question: string;
  /** 3-5 competing answers. Every wrong one is a mistake learners make. */
  options: string[];
  /** 0-based index into `options`. */
  answer: number;
}

/**
 * Two columns of cards; tap one on the left, then its partner on the right.
 *
 * The rung where a contrast stops being a single decision. A gap hands the
 * reader a sentence that is already doing half the work; matching puts three to
 * five cues on screen with no context at all and asks for every pairing. You
 * cannot answer it one fact at a time — a wrong pair is wrong twice over, since
 * it also strands the card it stole.
 *
 * `pairs[i].left` belongs with `pairs[i].right`, so authoring is a list and
 * grading is an index comparison. **The right column is shuffled on screen** —
 * deterministically, from the exercise id (`matchingRights` in `check.ts`), so
 * the order is the same on the server and on a re-render. Authors
 * therefore write the pairs in whatever order reads best and never think about
 * presentation order at all.
 *
 * Three pairs is the floor: with two, the second pairing is free, and an
 * exercise whose last answer cannot be got wrong is one question wearing a
 * costume. Even at three the final pair is an elimination, which is why the
 * scoring is per-pair rather than per-exercise — the reader's mistakes are
 * counted before they get there.
 */
export interface MatchingExercise extends ExerciseBase {
  kind: "matching";
  /** 3-5 pairs. Left and right are each unique, or a pairing is ambiguous. */
  pairs: { left: string; right: string }[];
}

/**
 * Type the sentence out, exactly as it stands.
 *
 * The one kind with no options, no tiles and nothing to tap: the text is on
 * screen and the reader copies it, character by character, into a box that
 * behaves like the test-day answer box — Arial, no spellchecker, no autocorrect
 * and no paste. Correct characters darken as they land, a mistyped one is
 * marked and *left standing*, because nothing corrects it on test day either
 * and the cost of a mistake is the time spent going back for it.
 *
 * It settles when what has been typed matches `text`, so "you do not move on
 * until it is right" holds here exactly as it does for a tap. `firstTry`
 * therefore means a clean copy — not one wrong key — which is why the text is
 * kept to a sentence rather than a paragraph (`validateExercise` holds the
 * band). What the reader gets back for it is their own speed in words per
 * minute, which is the only number on this screen the exam will also collect.
 *
 * `text` must be typeable on a plain keyboard. Curly apostrophes, em dashes
 * and ellipsis characters are ordinary everywhere else in this corpus and
 * unfinishable here — there is no key to press — so they are rejected rather
 * than quietly substituted.
 */
export interface TypingExercise extends ExerciseBase {
  kind: "typing";
  /** The sentence to copy. One sentence, 6-24 words, plain keyboard characters. */
  text: string;
}

export type Exercise =
  | FlashcardExercise
  | ChoiceExercise
  | VerdictExercise
  | GapExercise
  | MatchingExercise
  | ErrorHuntExercise
  | BuilderExercise
  | TypingExercise;

/** One reader's outcome on one exercise. */
export interface ExerciseResult {
  id: string;
  kind: ExerciseKind;
  /** Right on the first attempt — the only score worth reporting. */
  firstTry: boolean;
  attempts: number;
  /** They asked to be shown the answer. Not a failure; not a score either. */
  revealed: boolean;
}
