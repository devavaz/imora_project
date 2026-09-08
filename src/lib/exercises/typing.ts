/**
 * Marking and measuring a typed copy — the `typing` rung's arithmetic.
 *
 * Pure, and deliberately ignorant of IELTS: this file knows characters and
 * seconds. What a speed *costs on the paper* is a Writing question and lives
 * in `src/lib/writing/typing.ts`, which is what builds the exercise's `why`.
 */

/** One character of the target, as the reader has left it. */
export type CharState = "ok" | "bad" | "todo";

/**
 * The state of every character in the target.
 *
 * Length is the *target's*, never the typed string's: the exercise shows the
 * sentence to be copied and marks it, so typing past the end changes nothing
 * on screen (the input is capped at the target length anyway).
 */
export function charStates(target: string, typed: string): CharState[] {
  const out: CharState[] = new Array(target.length);
  for (let i = 0; i < target.length; i++) {
    out[i] = i >= typed.length ? "todo" : typed[i] === target[i] ? "ok" : "bad";
  }
  return out;
}

/** Characters matching the target in place. Not an anagram scorer. */
export function correctChars(target: string, typed: string): number {
  let n = 0;
  const len = Math.min(target.length, typed.length);
  for (let i = 0; i < len; i++) if (typed[i] === target[i]) n++;
  return n;
}

/**
 * Net words per minute: correct characters over five, per minute elapsed.
 *
 * Five characters is the standard word, and counting only the *correct* ones
 * is what stops a burst of nonsense scoring higher than careful typing. A run
 * too short to measure reports 0 rather than a number divided by nearly
 * nothing.
 */
export function netWpm(correct: number, seconds: number): number {
  if (seconds < 1 || correct <= 0) return 0;
  return Math.round(correct / 5 / (seconds / 60));
}

/**
 * Accuracy: the share of the sentence never mistyped.
 *
 * `everWrong` counts positions that were wrong *at any point*, not the ones
 * still wrong at the end — a reader who mistypes and backspaces has still
 * lost the time, and on test day would still be reading their own sentence
 * twice.
 *
 * Floored, not rounded. Three mistyped keys in a long sentence rounds to 100%,
 * and "100% accurate" printed beside a marked mistake is the exercise
 * contradicting itself. Only a clean copy may print 100.
 */
export function accuracyPct(targetLength: number, everWrong: number): number {
  if (targetLength <= 0) return 100;
  const clean = Math.max(0, targetLength - everWrong);
  return Math.floor((clean / targetLength) * 100);
}

/**
 * The characters a keystroke just entered that do not match the target.
 *
 * Called on every change, and it has to work for an *edit*, not only for an
 * append: a reader who spots a missing letter puts the caret back and types
 * it, which shifts everything after it. Counting "every position that is
 * wrong now" would charge them fifty slips for one keystroke, and counting
 * only the tail (the old length onward) would look in the wrong place
 * entirely and blame characters they never touched.
 *
 * So it looks at what was actually inserted: the common prefix says where the
 * edit landed, and the length difference says how much of it is new. A
 * deletion adds nothing — a backspace is a correction, and the slip it is
 * correcting was already counted when the key was pressed.
 */
export function slipsAdded(target: string, before: string, after: string): number[] {
  const inserted = after.length - before.length;
  if (inserted <= 0) return [];
  let at = 0;
  while (at < before.length && at < after.length && before[at] === after[at]) at++;
  const out: number[] = [];
  for (let i = at; i < Math.min(at + inserted, after.length); i++) {
    if (after[i] !== target[i]) out.push(i);
  }
  return out;
}

/**
 * Every character a plain keyboard has, and no others.
 *
 * Shared by the validator and by whatever builds a `typing` exercise out of
 * existing prose, so the two can never disagree about what is typeable.
 */
export const TYPEABLE_RE = /^[A-Za-z0-9 .,;:'"()%!?&/-]+$/;

/** The characters in `text` a keyboard cannot produce. Empty when it is clean. */
export function untypeable(text: string): string[] {
  return [...text].filter((c) => !TYPEABLE_RE.test(c));
}

/**
 * Typeset prose, rewritten for a keyboard.
 *
 * The corpus is written with curly quotes, en and em dashes and ellipsis
 * characters, because it is meant to be read. A sentence lifted out of it to
 * be *typed* has to be flattened first — and flattening is the only honest
 * move available: substituting is invisible to the reader (they see a straight
 * apostrophe and type one), while leaving the character in place would be an
 * exercise nobody can finish.
 */
export function toTypeable(text: string): string {
  return text
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[   ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
