/**
 * Grading free text against a named job — the engine behind `transform` and
 * `extend`.
 *
 * Pure, and it knows nothing about IELTS. It knows words, phrases, counts and
 * overlap. What those are *worth* is decided by whoever authored the
 * `ProduceCheck` list, and what they mean to a reader is the `label` beside
 * each one.
 *
 * The contract lives in `types.ts` with the rest of the exercise shapes; this
 * file is the arithmetic, the same way `check.ts` is the arithmetic for the
 * rungs below. The head of `types.ts` argues for why free text is gradeable at
 * all — the short version is that nothing here asks whether a sentence is good.
 *
 * **Every test is deliberately blunt, and that is a design constraint rather
 * than a limitation being apologised for.** A checker subtle enough to be
 * occasionally wrong in an interesting way is worse than one that is obviously
 * coarse: the reader can see what a coarse check is measuring, work with it,
 * and take the model answer as the real standard. So there is no grammar here,
 * no parser, no cleverness about synonyms. Phrase lookups and counts.
 */

import type { ProduceCheck, ProduceRule } from "./types";

/**
 * The text with everything that is not a letter or a digit turned into a
 * space, padded at both ends.
 *
 * Padding is what makes `" although "` a word-boundary search with no regular
 * expression and no escaping: every word in the result has a space on each
 * side, including the first and the last. Flattening punctuation rather than
 * stripping it is what keeps "Although," findable and "althoughtful" not.
 */
function flatten(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9]+/gi, " ").trim()} `;
}

/** A phrase in the same shape, so it can be looked for inside `flatten`'s output. */
function flatPhrase(phrase: string): string {
  return ` ${phrase.toLowerCase().replace(/[^a-z0-9]+/gi, " ").trim()} `;
}

/** Does the flattened text contain this phrase, whole? */
function has(flat: string, phrase: string): boolean {
  const needle = flatPhrase(phrase);
  return needle.trim().length > 0 && flat.includes(needle);
}

/** Words, in order. Punctuation is already gone. */
export function wordsOf(text: string): string[] {
  return flatten(text).trim().split(" ").filter(Boolean);
}

/** How many words the reader has written. */
export function wordCount(text: string): number {
  return wordsOf(text).length;
}

/**
 * Sentences, counted by terminal punctuation.
 *
 * A box with no full stop in it holds one sentence, not zero — the reader is
 * mid-thought, and telling them they have written nothing while they type is
 * the checklist calling them wrong for not having finished. An empty box is
 * zero, and `runChecks` refuses to tick anything at all in that state.
 */
export function sentenceCount(text: string): number {
  const body = text.trim();
  if (body.length === 0) return 0;
  // Terminal punctuation is only terminal when something ends after it, or
  // "prices rose to 3.5 points" is two sentences and a Task 1 answer that
  // mentions a decimal is refused for a reason nobody can see.
  return body.split(/[.!?]+(?=\s|$)/).filter((part) => part.trim().length > 0).length;
}

/**
 * Words that carry meaning rather than structure.
 *
 * The list is the closed classes — articles, pronouns, auxiliaries,
 * prepositions, conjunctions — plus the handful of verbs so general that
 * sharing one says nothing about sharing an idea. It exists for `fresh`, which
 * compares two sentences for overlap: without it, "the" and "of" would make
 * every pair of English sentences look like restatements of each other.
 */
const FUNCTION_WORDS = new Set([
  "a", "an", "the", "this", "that", "these", "those",
  "i", "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them",
  "my", "your", "his", "its", "our", "their", "there", "here",
  "am", "is", "are", "was", "were", "be", "been", "being",
  "do", "does", "did", "done", "have", "has", "had", "having",
  "will", "would", "shall", "should", "can", "could", "may", "might", "must",
  "and", "or", "but", "if", "then", "than", "as", "so", "because", "since",
  "while", "when", "where", "which", "who", "whom", "whose", "what", "how",
  "of", "in", "on", "at", "to", "for", "with", "by", "from", "into", "onto",
  "about", "over", "under", "between", "among", "through", "during", "after",
  "before", "up", "down", "out", "off", "not", "no", "nor", "also", "very",
  "more", "most", "less", "least", "much", "many", "some", "any", "all", "both",
  "such", "other", "another", "only", "own", "same", "too", "just", "one",
]);

/**
 * A word reduced to something two inflections of it can agree on.
 *
 * Light, lossy and honest about it: `-ies` to `-y`, then one of `-ing` / `-ed` /
 * `-es` / `-s`, then a trailing `-e`. That last step is what makes "rise",
 * "rises" and "rising" all land on "ris" — three spellings of one idea, which
 * is the only thing `fresh` and `keep` need them to be.
 *
 * It gets irregulars wrong (rose, went, children) and it always will. Both
 * callers are counting overlap across a whole sentence, where one missed pair
 * moves a ratio rather than a verdict, and `keep` is authored — a rule that
 * names "rise" and means "rose" is an authoring mistake the model answer catches
 * at validation.
 */
export function stem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith("es")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s")) w = w.slice(0, -1);
  if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}

/** The stemmed content words of a text, in order, duplicates kept. */
export function contentWords(text: string): string[] {
  return wordsOf(text)
    .filter((w) => !FUNCTION_WORDS.has(w) && !/^\d+$/.test(w))
    .map(stem);
}

/**
 * The share of `text`'s content words that also appear in `against`, 0 to 1.
 *
 * The restatement detector, and the direction matters: it asks how much of what
 * the reader wrote was already in the sentence they were given, not the reverse.
 * A long answer that repeats the claim and then adds three new clauses should
 * score low, because it did add something; a short answer that is the claim with
 * two words swapped should score high however short it is.
 *
 * Zero content words scores 1 — nothing written cannot be fresh.
 */
export function echoShare(text: string, against: string): number {
  const mine = contentWords(text);
  if (mine.length === 0) return 1;
  const theirs = new Set(contentWords(against));
  return mine.filter((w) => theirs.has(w)).length / mine.length;
}

/** Does one rule hold for this answer? `against` is the text it was given. */
function holds(rule: ProduceRule, text: string, against: string): boolean {
  const flat = flatten(text);
  switch (rule.test) {
    case "starts":
      // The full padded phrase, trailing space included: without it "Although"
      // would be satisfied by "Althoughtful", which is the one way a
      // starts-with test can be wrong and look right.
      return rule.any.some((p) => flat.startsWith(flatPhrase(p)));
    case "contains":
      return rule.all.every((p) => has(flat, p));
    case "contains-any":
      return rule.any.some((p) => has(flat, p));
    case "mentions":
      // Distinct entries, not occurrences: naming one chart series three times
      // is still one thing named, and the rule exists to ask for two.
      return new Set(rule.any.filter((p) => has(flat, p)).map((p) => p.toLowerCase())).size >= rule.least;
    case "banned":
      return !rule.any.some((p) => has(flat, p));
    case "words": {
      const n = wordCount(text);
      return n >= rule.min && n <= rule.max;
    }
    case "sentences":
      return sentenceCount(text) <= rule.max;
    case "no-digits": {
      // A year names *when*, not *how much*. "Prices rose throughout, and by
      // 2020 the gap had closed" is an overview with a figure in it by the
      // letter of the rule and none by the point of it — and refusing it would
      // teach candidates to avoid the one number an overview is allowed.
      const body = rule.allowYears ? text.replace(/\b(1[89]\d{2}|20\d{2})\b/g, "") : text;
      return !/\d/.test(body);
    }
    case "keep": {
      const mine = new Set(wordsOf(text).map(stem));
      // An entry may be a phrase ("public transport"); every word of it has to
      // have survived, stemmed, though not necessarily side by side — the
      // reader is recasting the sentence, so the words are expected to move.
      return rule.all.every((entry) => wordsOf(entry).every((w) => mine.has(stem(w))));
    }
    case "fresh":
      return echoShare(text, against) <= rule.max;
  }
}

/**
 * Every checklist line's state, in authoring order.
 *
 * Drawn live under the box as the reader types, so it runs on every keystroke
 * and has to be cheap — it is, everything above is a string scan over a
 * sentence.
 *
 * **An empty box ticks nothing.** Several rules are vacuously true of no text
 * at all ("at most one sentence", "no figures"), and a checklist that opens
 * with two lines already green tells the reader they have started well before
 * they have started.
 */
export function runChecks(
  text: string,
  checks: readonly ProduceCheck[],
  against: string,
): boolean[] {
  if (wordCount(text) === 0) return checks.map(() => false);
  return checks.map((c) => holds(c.rule, text, against));
}

/** Did the answer do the job? Every line, or it has not settled. */
export function passesChecks(
  text: string,
  checks: readonly ProduceCheck[],
  against: string,
): boolean {
  return runChecks(text, checks, against).every(Boolean);
}

/**
 * Why this rule can never be satisfied, or null when it is answerable.
 *
 * Read by `validateExercise`, which then proves the exercise's own model answer
 * against the whole list. The two together are what stop a reader meeting a box
 * they cannot get out of: this catches the rule that is nonsense on its face (a
 * word window that excludes every number, an empty phrase list), and the model
 * catches the list that is merely impossible in combination.
 */
export function validateRule(rule: ProduceRule): string | null {
  const nonEmpty = (list: readonly string[]) =>
    list.length > 0 && list.every((p) => p.trim().length > 0);
  switch (rule.test) {
    case "starts":
      return nonEmpty(rule.any) ? null : "starts: needs at least one opening";
    case "contains":
      return nonEmpty(rule.all) ? null : "contains: needs at least one phrase";
    case "contains-any":
      return nonEmpty(rule.any) ? null : "contains-any: needs at least one phrase";
    case "mentions":
      if (!nonEmpty(rule.any)) return "mentions: needs at least one phrase";
      if (!Number.isInteger(rule.least) || rule.least < 1) {
        return "mentions: least must be a whole number of at least 1";
      }
      return rule.least <= rule.any.length
        ? null
        : `mentions: asks for ${rule.least} of only ${rule.any.length} phrases`;
    case "banned":
      return nonEmpty(rule.any) ? null : "banned: needs at least one phrase";
    case "keep":
      if (!nonEmpty(rule.all)) return "keep: needs at least one word";
      return rule.all.every((entry) => wordsOf(entry).length > 0)
        ? null
        : "keep: an entry has no letters in it";
    case "words":
      if (!Number.isInteger(rule.min) || !Number.isInteger(rule.max)) {
        return "words: bounds are not whole numbers";
      }
      if (rule.min < 1) return "words: a minimum under one word is not a window";
      if (rule.max < rule.min) return `words: max ${rule.max} is below min ${rule.min}`;
      return null;
    case "sentences":
      return Number.isInteger(rule.max) && rule.max >= 1
        ? null
        : "sentences: max must be a whole number of at least 1";
    case "fresh":
      return typeof rule.max === "number" && rule.max >= 0 && rule.max <= 1
        ? null
        : "fresh: max is a share between 0 and 1";
    case "no-digits":
      return null;
  }
}
