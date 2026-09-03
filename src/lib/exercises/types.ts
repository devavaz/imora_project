/**
 * The exercise contract — the one copy.
 *
 * A lesson body teaches; an exercise is where the reader finds out whether they
 * actually learned it. This file is the *shape* of that second half, and it
 * lives under `src/lib` for the same reason `curriculum-core.ts` does: that is
 * the root imoramobile aliases as `@shared` (imoramobile/metro.config.js), so
 * the phone imports these declarations rather than re-typing them and drifting.
 *
 * Rules, same as every `@shared` module:
 *   - **Zero imports.** No React, no fs, no db. React Native evaluates this.
 *   - Additions are fine; renames need both repos typechecking in one sitting.
 *
 * Five kinds ship, and they are a ladder rather than a menu — see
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
  | "verdict"
  | "gap"
  | "error-hunt"
  | "builder";

/**
 * The five kinds, ordered by what they demand of the reader.
 *
 *   flashcard   — *recall*  : say the rule back before the lesson tests it.
 *   verdict     — *notice*  : something is wrong here. Yes or no.
 *   gap         — *choose*  : which form belongs in this slot.
 *   error-hunt  — *repair*  : which word is wrong, and what should it be.
 *   builder     — *produce* : write the structure yourself, from parts.
 *
 * This is a ladder, not a menu, and a practice set is required to climb it
 * (`validateSet`). Noticing an error and being able to write the structure that
 * avoids one are different skills, and only the last rung moves a band — a set
 * that never gets there has tested recognition four times and production none.
 *
 * **`flashcard` sits at rung 0 for a reason that is not about difficulty.**
 * Recalling a rule from a bare cue is *harder* than spotting a broken sentence.
 * But the ladder ranks evidence, not effort, and a flashcard is graded by the
 * reader — "I knew it" is a claim, never a demonstration. So it primes the rule
 * and then hands over to the rungs that can prove something. Being lowest is
 * also what keeps it out of the last slot: a set climbs and must use at least
 * two kinds, so it can never *finish* on the self-graded one.
 */
export const EXERCISE_LADDER: readonly ExerciseKind[] = [
  "flashcard",
  "verdict",
  "gap",
  "error-hunt",
  "builder",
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

export type Exercise =
  | FlashcardExercise
  | VerdictExercise
  | GapExercise
  | ErrorHuntExercise
  | BuilderExercise;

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
