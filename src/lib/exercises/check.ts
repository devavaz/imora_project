/**
 * Grading and shuffling for lesson exercises. Pure, zero imports — the same
 * rule as `types.ts`.
 *
 * The interesting work here is not "is this string equal to that string". It is
 * the three things that make an authored exercise wrong in production:
 *
 *   1. An accepted sentence the tile bank cannot actually produce (an author
 *      edits the sentence and forgets the bank) — `validateExercise` catches it,
 *      and a content test fails rather than a reader getting stuck.
 *   2. Typographic drift — a curly apostrophe in the answer key against a
 *      straight one in the tile. Normalisation folds those, and *only* those.
 *   3. A shuffle that runs on every render, or differs between server and
 *      client. `seededShuffle` is deterministic from the exercise id.
 */

import {
  EXERCISE_LADDER,
  type BuilderExercise,
  type ChoiceExercise,
  type ErrorHuntExercise,
  type Exercise,
  type ExerciseKind,
  type ExtendExercise,
  type FlashcardExercise,
  type GapExercise,
  type MatchingExercise,
  type TransformExercise,
  type TypingExercise,
  type VerdictExercise,
} from "./types";
import { passesChecks, validateRule, wordCount } from "./produce";
import { untypeable } from "./typing";

/** The blank in a gap sentence. Three underscores, so prose can use one. */
export const GAP_SLOT = "___";

/**
 * Fold the differences that are typography, keep the ones that are grammar.
 *
 * Case and punctuation are *not* folded: "Although … , household" versus
 * "although … household" is exactly the distinction a comma-splice lesson is
 * about, and a grader that shrugs at it teaches the wrong thing.
 */
export function normalizeSentence(s: string): string {
  return s
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Join tiles into a sentence.
 *
 * Tiles normally carry their own punctuation, but an author who *does* make a
 * bare `","` tile should still get "schemes, household" rather than
 * "schemes , household" — the reader placed the comma correctly and would be
 * told they had not.
 */
export function joinTokens(tokens: readonly string[]): string {
  let out = "";
  for (const token of tokens) out = joinStep(out, token);
  return normalizeSentence(out);
}

/**
 * Lowercase the first character and nothing else.
 *
 * The *first* character is the only one a sentence frame owns: everything after
 * it is either a proper noun or a genuine capitalisation choice, and folding
 * those would forgive an error rather than a frame.
 */
function decapitalise(s: string): string {
  return s ? s[0].toLowerCase() + s.slice(1) : s;
}

/**
 * The sentence minus its frame — the opening capital and the closing mark.
 *
 * A tile bank used to carry both: exactly one tile began with a capital and
 * exactly one ended in a full stop, which pinned the first and last words
 * before the reader had read any of them. Measured over the corpus, 59 of 73
 * builders handed over both endpoints that way, so an inversion exercise could
 * be half-solved by typography and finished by elimination.
 *
 * So the frame moved out of the data and into the UI: tiles are bare, and the
 * answer line prints the capital on whichever tile is placed first and the
 * terminator after whichever is placed last. Grading has to forgive exactly
 * that much and no more — `normalizeSentence` still refuses to fold an internal
 * comma or a mid-answer full stop, because those are the grammar.
 *
 * Only a *trailing* mark is stripped: `punctuation` and `linking-adverbials`
 * both build two sentences, and the period between them is the lesson.
 */
export function unframeSentence(s: string): string {
  return decapitalise(normalizeSentence(s).replace(/[.?!]+$/, "").trim());
}

/**
 * The mark the answer line prints after the last tile, or "" for an answer
 * that is a phrase rather than a sentence (`complex-noun-phrases`).
 */
export function sentenceTerminator(sentence: string): string {
  return /[.?!]+$/.exec(normalizeSentence(sentence))?.[0] ?? "";
}

/** Append one tile to a partial sentence, applying the spacing rule once. */
function joinStep(out: string, raw: string): string {
  const token = raw.trim();
  if (!token) return out;
  const glue = !out || /^[,.;:!?)\]]/.test(token) || /[([]$/.test(out) ? "" : " ";
  return out + glue + token;
}

/** FNV-1a over the id — a stable seed with no dependency on `Math.random`. */
export function seedFrom(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h || 1;
}

/**
 * Deterministic Fisher–Yates. Same seed, same order — on the server, on the
 * client, on a re-render, and in a screenshot attached to a support ticket.
 */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const out = items.slice();
  let state = seed >>> 0 || 1;
  const next = () => {
    // xorshift32 — small, fast, and good enough to shuffle twelve tiles.
    state ^= state << 13;
    state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0x100000000;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The bank in the order a reader sees it. Stable per exercise. */
export function shuffledBank(exercise: BuilderExercise): string[] {
  return seededShuffle(exercise.bank, seedFrom(exercise.id));
}

/**
 * The right column's order: pair indices, in the order they are shown.
 *
 * Authors write `pairs` in the order that reads best, so without this the
 * answer is "tap straight across" and the exercise tests nothing. The shuffle
 * is seeded from the id like every other one here, so server, client, re-render
 * and phone all deal the same board.
 *
 * **A shuffle is allowed to come back as the identity, and that is the one
 * outcome this has to prevent.** One exercise in a few dozen would otherwise
 * ship already solved — and it would be the kind of bug nobody reports, because
 * the reader just breezes through it. Rotating by one is enough: it is
 * deterministic, it keeps the permutation arbitrary, and it cannot itself be
 * the identity for the lengths this kind allows.
 */
export function matchingRights(exercise: MatchingExercise): number[] {
  const order = exercise.pairs.map((_, i) => i);
  const shuffled = seededShuffle(order, seedFrom(exercise.id));
  if (shuffled.length > 1 && shuffled.every((at, i) => at === i)) {
    return shuffled.map((_, i) => shuffled[(i + 1) % shuffled.length]);
  }
  return shuffled;
}

/**
 * The display order for a `choice` or `gap` exercise's options: entry `i` is
 * the authored index to draw in position `i`.
 *
 * **Authoring put the key first, every time.** Across `task-content.ts` and
 * `task1-sourced.ts` all 100 `answer` fields are `0` — an author writes the
 * right answer, then thinks of the wrong ones, and nothing ever moved it. A
 * reader who taps the top row scores full marks on every one of those
 * exercises without reading the question, which is worse than a broken item:
 * it is a drill that returns a perfect score for no skill, and the reader
 * has no way to tell.
 *
 * Fixing it at the data layer would mean re-keying every exercise by hand and
 * trusting the next batch to be different. Permuting on the way to the screen
 * fixes the corpus that exists and immunises the one that has not been
 * written yet.
 *
 * Deterministic from the exercise id, like `shuffledBank` and
 * `matchingRights`: server and client agree, and a re-render cannot reshuffle
 * the options under a reader's finger mid-answer. The identity guard is there
 * for the same reason it is on `matchingRights` — without it a short option
 * list can hash straight back to the order it came in, and that exercise
 * ships answer-first anyway.
 *
 * This is a *view* concern: `answer` still indexes the authored array, so
 * `checkChoice` / `checkGap` and every stored result stay in authored index
 * space. Callers map a tapped position back through this array before
 * reporting it.
 */
export function optionOrder(id: string, count: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  const shuffled = seededShuffle(order, seedFrom(id));
  if (shuffled.length > 1 && shuffled.every((at, i) => at === i)) {
    return shuffled.map((_, i) => shuffled[(i + 1) % shuffled.length]);
  }
  return shuffled;
}

/**
 * A flashcard grades itself: the reader tells us whether they recalled it.
 *
 * There is nothing to compare against — that is the kind's definition, not a
 * gap in it. What the function buys is one place where "knew it" turns into
 * "correct", so the deck's state machine treats this rung like every other one
 * and `SELF_GRADED_KINDS` stays the only place the difference is expressed.
 */
export function checkFlashcard(_exercise: FlashcardExercise, knew: boolean): boolean {
  return knew;
}

export function checkVerdict(exercise: VerdictExercise, picked: boolean): boolean {
  return picked === exercise.correct;
}

export function checkChoice(exercise: ChoiceExercise, picked: number): boolean {
  return picked === exercise.answer;
}

export function checkGap(exercise: GapExercise, picked: number): boolean {
  return picked === exercise.answer;
}

/**
 * One pairing, graded on its own.
 *
 * Both arguments index `pairs`, which is what makes the whole kind cheap: a
 * left card and a right card belong together exactly when they came from the
 * same entry. The *exercise* is settled by the deck once every pair is placed;
 * this only ever answers "does this one go here".
 */
export function checkMatch(
  _exercise: MatchingExercise,
  left: number,
  right: number,
): boolean {
  return left === right;
}

export function checkErrorHunt(exercise: ErrorHuntExercise, picked: number): boolean {
  return picked === exercise.wrong;
}

export function checkBuilder(exercise: BuilderExercise, picked: readonly string[]): boolean {
  // Compared unframed: the opening capital and the closing mark are drawn by
  // the answer line, not placed by the reader, so they are not theirs to get
  // wrong. Everything between the two is still graded exactly.
  const answer = unframeSentence(joinTokens(picked));
  if (!answer) return false;
  return exercise.accept.some((candidate) => unframeSentence(candidate) === answer);
}

/**
 * A copy is right when it is exact.
 *
 * Nothing is normalised here, and that is the difference between this rung and
 * every other one: `normalizeSentence` folds a curly apostrophe into a straight
 * one because an author's typography is not the reader's grammar mistake, but a
 * typing exercise is graded on the keys that were pressed. Its `text` is
 * guaranteed typeable by `validateExercise`, so there is no typography left to
 * forgive.
 */
export function checkTyping(exercise: TypingExercise, typed: string): boolean {
  return typed === exercise.text;
}

/**
 * The text an answer is measured against — the sentences the exercise gave.
 *
 * `fresh` needs it (is this new, or is it the claim again?) and so does the
 * reader's sense of what the box is for, which is why both kinds show it above
 * the box rather than only inside the prompt.
 */
export function produceSource(exercise: TransformExercise | ExtendExercise): string {
  return exercise.kind === "transform" ? exercise.source.join(" ") : exercise.claim;
}

/**
 * Did the recast do the named job? Every checklist line, or it has not.
 *
 * Note what is *not* here: any comparison against `model`. The model is one
 * right answer, revealed afterwards so the reader has a standard to read their
 * own sentence against — it is not the key, and an answer that satisfies every
 * check while looking nothing like it is correct.
 */
export function checkTransform(exercise: TransformExercise, typed: string): boolean {
  return passesChecks(typed, exercise.checks, produceSource(exercise));
}

/** The same, for the move `extend` asked for. See `checkTransform`. */
export function checkExtend(exercise: ExtendExercise, typed: string): boolean {
  return passesChecks(typed, exercise.checks, exercise.claim);
}

export function checkExercise(
  exercise: Exercise,
  answer: number | boolean | string | readonly string[],
): boolean {
  switch (exercise.kind) {
    case "flashcard":
      return typeof answer === "boolean" && checkFlashcard(exercise, answer);
    case "choice":
      return typeof answer === "number" && checkChoice(exercise, answer);
    case "verdict":
      return typeof answer === "boolean" && checkVerdict(exercise, answer);
    case "gap":
      return typeof answer === "number" && checkGap(exercise, answer);
    case "matching":
      // A matching exercise has no single answer to check — it is graded pair
      // by pair through `checkMatch`, and "correct" only means every pair has
      // been placed. Answering here would have to invent a wire format for a
      // whole board, which is exactly the state the deck already holds.
      return Array.isArray(answer) && answer.length === exercise.pairs.length;
    case "error-hunt":
      return typeof answer === "number" && checkErrorHunt(exercise, answer);
    case "builder":
      return Array.isArray(answer) && checkBuilder(exercise, answer);
    case "typing":
      return typeof answer === "string" && checkTyping(exercise, answer);
    case "transform":
      return typeof answer === "string" && checkTransform(exercise, answer);
    case "extend":
      return typeof answer === "string" && checkExtend(exercise, answer);
  }
}

/** Where a kind sits on the ladder. Lower demands less. */
export function rankOfKind(kind: ExerciseKind): number {
  return EXERCISE_LADDER.indexOf(kind);
}

/**
 * The tile sequence that builds `sentence` out of `bank`, or null if it cannot.
 *
 * A word-count tally would be wrong here: tiles are allowed to be phrases
 * ("have introduced"), so the only honest question is whether *some* ordering
 * of *some* subset of the tiles joins to exactly this sentence. That is a
 * search, so it is bounded — an exercise the matcher cannot settle inside the
 * budget is reported as unusable rather than silently passing.
 */
const MATCH_BUDGET = 50_000;

export function matchTiles(
  bank: readonly string[],
  sentence: string,
): string[] | null {
  const target = unframeSentence(sentence);
  if (!target) return null;
  const used = new Array<boolean>(bank.length).fill(false);
  const picked: string[] = [];
  let steps = 0;

  const walk = (out: string): boolean => {
    if (out === target) return true;
    if (steps++ > MATCH_BUDGET) return false;
    for (let i = 0; i < bank.length; i++) {
      if (used[i]) continue;
      const next = decapitalise(normalizeSentence(joinStep(out, bank[i])));
      // Prefix test on a word boundary, so "rise" cannot stand in for "risen".
      // A boundary is a space *or* one of the marks `joinStep` glues on with no
      // space in front of it — otherwise a bare "," tile, which that function
      // exists to support, can never be placed: the walk reaches "…was small"
      // and refuses to continue because the next character is a comma rather
      // than a space. That is what used to make a fronted clause unbuildable.
      if (!target.startsWith(next)) continue;
      if (next.length < target.length && !/[ ,.;:!?)\]]/.test(target[next.length])) continue;
      used[i] = true;
      picked.push(bank[i]);
      if (walk(next)) return true;
      picked.pop();
      used[i] = false;
    }
    return false;
  };

  return walk("") ? picked.slice() : null;
}

/** Can this bank produce this sentence, tile for tile? */
export function bankCanBuild(bank: readonly string[], sentence: string): boolean {
  return matchTiles(bank, sentence) !== null;
}

/** The tiles of the canonical answer, in order — what "show me" reveals. */
export function canonicalTokens(exercise: BuilderExercise): string[] {
  return matchTiles(exercise.bank, exercise.accept[0] ?? "") ?? [];
}

/**
 * Why this exercise is unusable, or null when it is fine.
 *
 * Authored content is data, and data rots: a sentence gets reworded and its
 * bank does not, an index outlives the token it pointed at. This runs in the
 * content test *and* on the server when a lesson loads, so the worst case is a
 * missing exercise rather than a reader trapped behind one they cannot solve.
 */
export function validateExercise(exercise: Exercise): string | null {
  if (!exercise.id) return "missing id";
  if (!exercise.prompt?.trim()) return `${exercise.id}: missing prompt`;
  if (!exercise.why?.trim()) return `${exercise.id}: missing why`;

  if (exercise.kind === "flashcard") {
    if (!exercise.front.trim()) return `${exercise.id}: missing front`;
    if (!exercise.back.trim()) return `${exercise.id}: missing back`;
    // A card whose back repeats its front has nothing to recall — the reader
    // reads the answer, flips, reads it again and reports that they knew it.
    if (normalizeSentence(exercise.front) === normalizeSentence(exercise.back)) {
      return `${exercise.id}: the back repeats the front`;
    }
    if (exercise.example !== undefined && !exercise.example.trim()) {
      return `${exercise.id}: blank example`;
    }
    return null;
  }

  if (exercise.kind === "choice") {
    if (!exercise.question.trim()) return `${exercise.id}: missing question`;
    // It is a question, and a question mark is the cheapest way to keep the
    // kind from quietly becoming "a statement with options under it".
    if (!exercise.question.trim().endsWith("?")) {
      return `${exercise.id}: the question does not end in "?"`;
    }
    if (exercise.options.length < 3 || exercise.options.length > 5) {
      return `${exercise.id}: needs 3-5 options`;
    }
    if (exercise.options.some((o) => !o.trim())) return `${exercise.id}: blank option`;
    const seen = new Set(exercise.options.map(normalizeSentence));
    if (seen.size !== exercise.options.length) return `${exercise.id}: duplicate options`;
    if (!Number.isInteger(exercise.answer)) return `${exercise.id}: answer is not an index`;
    if (exercise.answer < 0 || exercise.answer >= exercise.options.length) {
      return `${exercise.id}: answer ${exercise.answer} is outside the options`;
    }
    return null;
  }

  if (exercise.kind === "matching") {
    // Two pairs means the second one is free. Three is the floor at which the
    // reader has to get something right before elimination hands them the rest.
    if (exercise.pairs.length < 3 || exercise.pairs.length > 5) {
      return `${exercise.id}: needs 3-5 pairs`;
    }
    for (const pair of exercise.pairs) {
      if (!pair.left?.trim()) return `${exercise.id}: blank left card`;
      if (!pair.right?.trim()) return `${exercise.id}: blank right card`;
    }
    // A repeated card on either side makes at least one pairing ambiguous: two
    // boards would both be "correct" and only one of them scores.
    const lefts = new Set(exercise.pairs.map((p) => normalizeSentence(p.left)));
    if (lefts.size !== exercise.pairs.length) return `${exercise.id}: duplicate left card`;
    const rights = new Set(exercise.pairs.map((p) => normalizeSentence(p.right)));
    if (rights.size !== exercise.pairs.length) return `${exercise.id}: duplicate right card`;
    return null;
  }

  if (exercise.kind === "verdict") {
    if (!exercise.sentence.trim()) return `${exercise.id}: missing sentence`;
    // A wrong sentence without its repair teaches suspicion, not grammar; a
    // right one with a "fix" is claiming there was something to mend.
    if (!exercise.correct && !exercise.fix?.trim()) {
      return `${exercise.id}: a wrong sentence must carry its fix`;
    }
    if (exercise.correct && exercise.fix?.trim()) {
      return `${exercise.id}: a correct sentence cannot have a fix`;
    }
    if (
      exercise.fix &&
      normalizeSentence(exercise.fix) === normalizeSentence(exercise.sentence)
    ) {
      return `${exercise.id}: the fix is the same as the sentence`;
    }
    return null;
  }

  if (exercise.kind === "gap") {
    if (!exercise.sentence.includes(GAP_SLOT)) {
      return `${exercise.id}: the sentence has no ${GAP_SLOT} blank`;
    }
    if (exercise.sentence.split(GAP_SLOT).length !== 2) {
      return `${exercise.id}: more than one blank`;
    }
    if (exercise.options.length < 2 || exercise.options.length > 4) {
      return `${exercise.id}: needs 2-4 options`;
    }
    if (exercise.options.some((o) => !o.trim())) return `${exercise.id}: blank option`;
    const seen = new Set(exercise.options.map(normalizeSentence));
    if (seen.size !== exercise.options.length) return `${exercise.id}: duplicate options`;
    if (!Number.isInteger(exercise.answer)) return `${exercise.id}: answer is not an index`;
    if (exercise.answer < 0 || exercise.answer >= exercise.options.length) {
      return `${exercise.id}: answer ${exercise.answer} is outside the options`;
    }
    return null;
  }

  if (exercise.kind === "error-hunt") {
    if (exercise.tokens.length < 3) return `${exercise.id}: needs at least 3 tokens`;
    if (exercise.tokens.some((t) => !t.trim())) return `${exercise.id}: blank token`;
    if (!Number.isInteger(exercise.wrong)) return `${exercise.id}: wrong is not an index`;
    if (exercise.wrong < 0 || exercise.wrong >= exercise.tokens.length) {
      return `${exercise.id}: wrong index ${exercise.wrong} is outside the sentence`;
    }
    if (!exercise.fix?.trim()) return `${exercise.id}: missing fix`;
    if (normalizeSentence(exercise.fix) === normalizeSentence(exercise.tokens[exercise.wrong])) {
      return `${exercise.id}: the fix is the same as the token it replaces`;
    }
    return null;
  }

  if (exercise.kind === "typing") {
    const text = exercise.text;
    if (!text.trim()) return `${exercise.id}: missing text`;
    // Leading, trailing and doubled spaces are invisible on screen and have to
    // be typed exactly, so a reader would be stuck on a character they cannot
    // see. They are always an authoring slip, never a decision.
    if (text !== text.trim()) return `${exercise.id}: text has edge whitespace`;
    if (text.includes("  ")) return `${exercise.id}: text has a double space`;
    const strays = untypeable(text);
    if (strays.length > 0) {
      return `${exercise.id}: text needs keys a keyboard does not have (${[...new Set(strays)].join(" ")})`;
    }
    // One sentence. Under six words there is nothing to measure a speed
    // against; past two dozen a clean copy stops being a realistic ask and
    // `firstTry` — which here means not one wrong key — becomes a lottery.
    const words = text.split(" ").length;
    if (words < 6) return `${exercise.id}: ${words} words is too short to time`;
    if (words > 24) return `${exercise.id}: ${words} words is a paragraph, not a sentence`;
    if (!/[.!?]$/.test(text)) return `${exercise.id}: text does not end a sentence`;
    return null;
  }

  if (exercise.kind === "transform" || exercise.kind === "extend") {
    const given = exercise.kind === "transform" ? exercise.source.join(" ") : exercise.claim;
    if (exercise.kind === "transform") {
      if (exercise.source.length < 1 || exercise.source.length > 2) {
        return `${exercise.id}: needs one or two source sentences`;
      }
      if (exercise.source.some((t) => !t.trim())) return `${exercise.id}: blank source sentence`;
      if (!exercise.instruction.trim()) return `${exercise.id}: missing instruction`;
    } else {
      if (!exercise.claim.trim()) return `${exercise.id}: missing claim`;
      if (!exercise.move.trim()) return `${exercise.id}: missing move`;
    }

    if (exercise.checks.length < 2) {
      // One check is a box with one thing to satisfy, which is a gap with more
      // typing. The kind earns its rung by asking for a form *and* proving the
      // meaning came with it, and that is two lines at the very least.
      return `${exercise.id}: needs at least 2 checks`;
    }
    if (exercise.checks.length > 5) {
      // Past five, the checklist is longer than the sentence it is about and
      // the reader is writing to satisfy a form rather than to say something.
      return `${exercise.id}: ${exercise.checks.length} checks is a form, not a sentence`;
    }
    for (const check of exercise.checks) {
      if (!check.label?.trim()) return `${exercise.id}: a check has no label`;
      const problem = validateRule(check.rule);
      if (problem) return `${exercise.id}: ${problem}`;
    }
    const tests = exercise.checks.map((c) => c.rule.test);
    if (new Set(tests).size !== tests.length) {
      // Two rules of the same test are two lines saying one thing, and the
      // reader cannot tell which of them their sentence failed.
      return `${exercise.id}: two checks use the same test`;
    }

    if (!exercise.model.trim()) return `${exercise.id}: missing model answer`;
    // The guard this kind lives or dies by, and the counterpart of
    // `bankCanBuild`: a checklist no correct sentence can satisfy is a box with
    // no way out of it, and the exercise's own model answer is the one sentence
    // the author has already sworn is right. If it cannot pass, nothing can.
    for (const [i, check] of exercise.checks.entries()) {
      if (!passesChecks(exercise.model, [check], given)) {
        return `${exercise.id}: the model answer fails check ${i + 1} ("${check.label}")`;
      }
    }
    // A model that merely restates its own source would teach the thing
    // `fresh` exists to refuse, whether or not this exercise happens to check
    // for it.
    if (exercise.kind === "extend" && wordCount(exercise.model) < 6) {
      return `${exercise.id}: the model answer is too short to be a development`;
    }
    return null;
  }

  if (exercise.bank.length < 3) return `${exercise.id}: needs at least 3 tiles`;
  if (exercise.bank.some((t) => !t.trim())) return `${exercise.id}: blank tile`;
  if (exercise.accept.length === 0) return `${exercise.id}: no accepted answer`;
  for (const sentence of exercise.accept) {
    if (!sentence.trim()) return `${exercise.id}: blank accepted answer`;
    if (!bankCanBuild(exercise.bank, sentence)) {
      return `${exercise.id}: the bank cannot build "${sentence}"`;
    }
  }
  return null;
}

/**
 * Why this *set* is unusable, or null when it is fine.
 *
 * Two rules, both about pedagogy rather than data integrity:
 *
 * 1. **It climbs.** Kinds must appear in non-decreasing ladder order, so a set
 *    moves from noticing toward producing and never asks less of the reader
 *    than the exercise before it did.
 * 2. **It varies.** At least two distinct kinds. Four verdicts in a row is a
 *    quiz about one skill wearing the costume of a practice set.
 *
 * Together those two also settle the flashcard: it is the lowest rung, so a
 * climbing set that uses it can only ever open with it. A set that *ended* on a
 * self-graded card would close having proved nothing.
 *
 * **The ceiling is 8, and it used to be 5.** At five, every set in the corpus
 * was five — 71 of 73 — and a lesson's practice became a rhythm a reader stops
 * hearing somewhere in the second week. The cap was doing that: five is enough
 * for one rung each and nothing left over, so a node with four sub-cases
 * (articles, verb patterns) got the same three minutes as one with a single
 * form to place, and neither author nor reader had anywhere to put the
 * difference. Eight leaves room to spend the extra on the rungs that earn it —
 * a second production item, or the matching board a contrast needs — without
 * becoming a worksheet. Past eight it is a worksheet.
 */
export function validateSet(exercises: readonly Exercise[]): string | null {
  if (exercises.length < 2) return "a set needs at least 2 exercises";
  if (exercises.length > 8) return "a set of more than 8 stops being practice";

  let floor = -1;
  for (const exercise of exercises) {
    const rank = rankOfKind(exercise.kind);
    if (rank < floor) {
      return `${exercise.id}: "${exercise.kind}" comes after a harder kind — a set has to climb`;
    }
    floor = rank;
  }

  if (new Set(exercises.map((e) => e.kind)).size < 2) {
    return "a set needs at least two different kinds";
  }
  return null;
}

/** Keep the usable exercises; hand the rest back as reasons for the caller to log. */
export function partitionExercises(
  exercises: readonly Exercise[],
): { usable: Exercise[]; problems: string[] } {
  const usable: Exercise[] = [];
  const problems: string[] = [];
  for (const exercise of exercises) {
    const problem = validateExercise(exercise);
    if (problem) problems.push(problem);
    else usable.push(exercise);
  }
  return { usable, problems };
}
