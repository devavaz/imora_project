/**
 * Grading and shuffling for lesson exercises. Pure, zero imports — the same
 * `@shared` rules as `types.ts`, so the phone grades identically to the web.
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
  type ErrorHuntExercise,
  type Exercise,
  type ExerciseKind,
  type FlashcardExercise,
  type GapExercise,
  type VerdictExercise,
} from "./types";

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

export function checkGap(exercise: GapExercise, picked: number): boolean {
  return picked === exercise.answer;
}

export function checkErrorHunt(exercise: ErrorHuntExercise, picked: number): boolean {
  return picked === exercise.wrong;
}

export function checkBuilder(exercise: BuilderExercise, picked: readonly string[]): boolean {
  const answer = joinTokens(picked);
  if (!answer) return false;
  return exercise.accept.some((candidate) => normalizeSentence(candidate) === answer);
}

export function checkExercise(
  exercise: Exercise,
  answer: number | boolean | readonly string[],
): boolean {
  switch (exercise.kind) {
    case "flashcard":
      return typeof answer === "boolean" && checkFlashcard(exercise, answer);
    case "verdict":
      return typeof answer === "boolean" && checkVerdict(exercise, answer);
    case "gap":
      return typeof answer === "number" && checkGap(exercise, answer);
    case "error-hunt":
      return typeof answer === "number" && checkErrorHunt(exercise, answer);
    case "builder":
      return Array.isArray(answer) && checkBuilder(exercise, answer);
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
  const target = normalizeSentence(sentence);
  if (!target) return null;
  const used = new Array<boolean>(bank.length).fill(false);
  const picked: string[] = [];
  let steps = 0;

  const walk = (out: string): boolean => {
    if (out === target) return true;
    if (steps++ > MATCH_BUDGET) return false;
    for (let i = 0; i < bank.length; i++) {
      if (used[i]) continue;
      const next = normalizeSentence(joinStep(out, bank[i]));
      // Prefix test on a word boundary, so "rise" cannot stand in for "risen".
      if (!target.startsWith(next)) continue;
      if (next.length < target.length && target[next.length] !== " ") continue;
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
 * climbing set that uses a second kind can only ever open with it. A set that
 * *ended* on a self-graded card would close having proved nothing.
 */
export function validateSet(exercises: readonly Exercise[]): string | null {
  if (exercises.length < 2) return "a set needs at least 2 exercises";
  if (exercises.length > 5) return "a set of more than 5 stops being practice";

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
