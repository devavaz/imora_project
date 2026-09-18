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
 * Ten kinds ship, and they are a ladder rather than a menu — see
 * `EXERCISE_LADDER` below for the rungs and why a set has to climb them.
 *
 * **The top two rungs take free text, and this file used to say they could not
 * exist.** "Rewrite this sentence" is the exercise a writing course most wants,
 * and the standing objection was that grading it means either shipping an answer
 * key to the client or sending every keypress to a model. Both are true of the
 * exercise asked that way — and asking it that way was the mistake. A grader
 * never has to decide whether a sentence is *good*. It has to decide whether the
 * reader did the job the exercise named, and a named job is checkable: "join
 * these two sentences, starting with Although" is *does it start that way, did
 * both ideas survive, is it one sentence*. The key is a **constraint**, not a
 * sentence, so there is nothing to leak by shipping it, and the check is a
 * handful of string tests, so there is no model to call. `transform` and
 * `extend` are that exercise; `ProduceCheck` below is the whole of what they are
 * graded on.
 *
 * What a constraint cannot do is pass judgement, and both kinds are built so
 * they never claim to. A passing answer settles as *checks passed*, never as
 * correct, and each one reveals a model answer afterwards so the reader's
 * sentence is read beside the band-7 one. The AI grade stays exactly where it
 * was — at the checkpoint where a whole answer is produced — and these two rungs
 * are how a reader arrives there with something to write.
 */

export type ExerciseKind =
  | "flashcard"
  | "choice"
  | "verdict"
  | "gap"
  | "matching"
  | "error-hunt"
  | "builder"
  | "typing"
  | "transform"
  | "extend";

/**
 * The eight kinds, ordered by what they demand of the reader.
 *
 *   flashcard   — *recall*  : say the rule back before the lesson tests it.
 *   choice      — *know*    : which of these statements about the rule is true.
 *   verdict     — *notice*  : something is wrong here. Yes or no.
 *   gap         — *choose*  : which form belongs in this slot.
 *   matching    — *connect* : which cue goes with which form, all at once.
 *   error-hunt  — *repair*  : which word is wrong, and what should it be.
 *   builder     — *assemble*: put the structure together, out of parts handed to you.
 *   typing      — *copy*    : the whole sentence, every character, by hand.
 *   transform   — *recast*  : say it again, in a form you are named but not given.
 *   extend      — *develop* : say the next thing. Nobody tells you the words.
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
 * **`typing` is the one rung that is not a claim about
 * language.** Copying a sentence proves nothing about grammar — but IELTS on a
 * computer is typed, and between knowing what the sentence should say and
 * having written it stands a keyboard most candidates here have never written
 * English on. At 20 wpm the keystrokes alone are 12 of Task 2's 40 minutes,
 * spent before a word is planned. So it sits above `builder` on the strength of
 * what it asks the reader to do rather than what it proves they know: builder
 * assembles a sentence out of tiles they were handed, typing produces every
 * character of it, which is what the exam actually collects.
 *
 * It follows that the sentence must be worth typing. The kind is designed
 * around a *model answer* — the sentence the rungs below have just established
 * is the right one for this chart — so the reader is not transcribing filler,
 * they are writing out the answer they worked for.
 *
 * **`transform` and `extend` are the production tier, and they sit above
 * `typing` for the reason the rest of the ladder is ordered: what the reader
 * has to supply.** Everything below them puts the right answer on screen
 * somewhere — in the options, in the tile bank, in the sentence being copied —
 * so the reader's job is to find it. Above them there is a text box and
 * nothing in it.
 *
 * They are two rungs rather than one because they withhold different things.
 * `transform` gives the meaning and names the form: *these two sentences, as
 * one, starting with "Although"*. The reader supplies the structure, and there
 * is exactly one thing to get right, which is what makes it the first rung a
 * reader can survive on a blank box. `extend` gives neither. It gives the
 * argument so far and names a *move* — give the reason, say what follows, admit
 * the other side — and the content is the reader's to invent. That is the band
 * boundary the whole tier exists for: Task Response at 7 wants ideas extended
 * and supported, and a reader who cannot produce a new sentence about their own
 * claim has nothing to extend with.
 *
 * Both are checked, never judged — see the note at the head of this file, and
 * `ProduceCheck` for the vocabulary the checks are written in.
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
  "transform",
  "extend",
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

/**
 * One line of a production exercise's checklist: what the reader is trying to
 * do, and the string test that decides whether they did it.
 *
 * The label is not a caption for the rule — it is the *teaching*. A reader
 * types into the box with these lines under it, ticking as they land, so the
 * shape of a good sentence is learned by watching four of them go green rather
 * than by reading a paragraph about it first. That is why the label is authored
 * rather than generated from the rule: "Keeps both ideas" is the lesson, and
 * `contains all of: expensive, sales` is a stack trace.
 *
 * Every line must pass for the exercise to settle, and `validateExercise` runs
 * the exercise's own `model` through them — so a set of checks no correct
 * sentence can satisfy fails in the test suite rather than in front of a reader
 * who cannot get past it. That is the same guard `bankCanBuild` gives `builder`.
 */
export interface ProduceCheck {
  /** What the reader sees. Short, and about the writing, never about the rule. */
  label: string;
  rule: ProduceRule;
}

/**
 * The tests a checklist line can be written in.
 *
 * Deliberately small, and deliberately not a regular expression. These are
 * authored in JSON by a generator (`scripts/drills/productive/`), read back by
 * a validator, and printed to a reader — three consumers, none of which can do
 * anything useful with an arbitrary pattern, and one of which would be a
 * security question. Every test below is a word or phrase lookup, a count, or a
 * comparison against the text the exercise started from.
 *
 * Matching is case-insensitive and word-boundaried throughout: punctuation is
 * flattened to spaces before a phrase is looked for, so `"although"` finds
 * "Although," and never finds "althoughtful".
 *
 *   starts        the answer opens with one of these. The named form.
 *   contains      every one of these phrases appears.
 *   contains-any  at least one does — the set of markers a move allows.
 *   mentions      at least `least` *distinct* ones do. "Name two of these."
 *   banned        none of these appears. The crutch the exercise is closing.
 *   words         the length window, inclusive.
 *   sentences     at most this many. `max: 1` is "one sentence".
 *   no-digits     no figure anywhere. The Task 1 overview rule, as a test.
 *                 `allowYears` lets 1800-2099 through: "by 2020" identifies
 *                 the period an overview covers and is not a data point.
 *   keep          these words survived from the source, lightly stemmed.
 *   fresh         at most this share of content words is shared with the source.
 *
 * **`fresh` is the one that is not bookkeeping.** A band 6 answer develops an
 * idea by saying it again in other words, and the writer cannot see themselves
 * doing it — that is the whole reason it survives to test day. Overlap of
 * content words is a crude proxy for restatement and a completely reliable one
 * at the threshold that matters: a sentence that reuses most of the previous
 * sentence's nouns and verbs has added nothing, whatever it looks like. It is
 * the only check here that measures the answer against something rather than
 * against a list, and it is the reason `extend` exists as a kind.
 */
export type ProduceRule =
  | { test: "starts"; any: string[] }
  | { test: "contains"; all: string[] }
  | { test: "contains-any"; any: string[] }
  | { test: "mentions"; any: string[]; least: number }
  | { test: "banned"; any: string[] }
  | { test: "words"; min: number; max: number }
  | { test: "sentences"; max: number }
  | { test: "no-digits"; allowYears?: boolean }
  | { test: "keep"; all: string[] }
  | { test: "fresh"; max: number };

/**
 * Say it again, in a form you are named but not given.
 *
 * One or two plain sentences and an instruction that names the operation —
 * "join these into one, starting with Although", "make this passive", "say this
 * with a noun phrase instead of a clause". The reader types the result into an
 * empty box.
 *
 * This is the grammar exercise a writing course most wants and the one this
 * file long held to be ungradeable. It is gradeable because the *meaning is
 * given*: the exercise is not asking what the reader thinks, it is asking them
 * to carry a fixed meaning across into a named structure, and both halves of
 * that are testable — `keep` for the meaning, `starts` / `contains` for the
 * structure. What it cannot test is whether the result is elegant, which is
 * what `model` is for.
 *
 * Band 7 Grammatical Range wants "a variety of complex structures", and the gap
 * between a candidate who knows what *although* does and one who writes it
 * under time pressure is repetition, not knowledge. So the same pair of
 * sentences is worth setting more than once with a different join named each
 * time; that is the drill, not a duplicate.
 */
export interface TransformExercise extends ExerciseBase {
  kind: "transform";
  /** The material to recast. One or two sentences, shown above the box. */
  source: string[];
  /** The operation, named. One line, and specific enough to be checkable. */
  instruction: string;
  /** Every line must pass. `model` is proven against them at validation. */
  checks: ProduceCheck[];
  /** The band-7 answer, revealed once the reader has settled. */
  model: string;
}

/**
 * Say the next thing.
 *
 * The argument so far is on screen — one claim — and the exercise names the
 * *move* that comes next: give the reason, say what follows from it, give an
 * example, admit the other side. Nothing names the words.
 *
 * It is the top rung because it is the only one where the content is the
 * reader's. Every other kind in this file, this one's neighbour included, hands
 * over the meaning and asks for a form. Here the meaning is what is missing,
 * which is exactly what a band 6 answer is missing: Task Response at 7 asks for
 * main ideas "extended and supported", and the characteristic band 6 paragraph
 * states an idea and then states it twice more.
 *
 * So the checks come in two halves. A `contains-any` of the move's markers
 * proves the reader made the move they were asked for, and a `fresh` rule
 * proves they had something to say — that the new sentence is not the claim
 * with its words changed. The second is the one that teaches; it is also the
 * only feedback in this app a reader could not get from a textbook, because
 * seeing your own restatement requires someone else to count.
 *
 * Four of these chained — claim, reason, consequence, example — is a body
 * paragraph written one graded move at a time, which is the point.
 */
export interface ExtendExercise extends ExerciseBase {
  kind: "extend";
  /** The argument so far. What the reader is adding to, shown above the box. */
  claim: string;
  /** The move being asked for, as the reader reads it. "Give the reason." */
  move: string;
  checks: ProduceCheck[];
  /** The band-7 next sentence, revealed once the reader has settled. */
  model: string;
}

export type Exercise =
  | FlashcardExercise
  | ChoiceExercise
  | VerdictExercise
  | GapExercise
  | MatchingExercise
  | ErrorHuntExercise
  | BuilderExercise
  | TypingExercise
  | TransformExercise
  | ExtendExercise;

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
