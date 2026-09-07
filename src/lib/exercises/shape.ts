/**
 * Whether an option list gives its answer away by shape rather than by content.
 *
 * Both option-list kinds — `choice` and `gap` — are permuted onto the screen by
 * `optionOrder`, so position cannot be a tell. Length still can, and in the
 * shipped corpora it was: every Task 1 overview question had a key that named a
 * pattern *and* its exception in two clauses, against three short distractors,
 * so the key was the longest option in **100 of 100** items. "Pick the longest"
 * scored 100% against a 25% chance baseline — the whole rung was answerable
 * without reading the chart. The `/grammar` sets had a milder form of the same
 * thing, at 51%.
 *
 * The rules live here rather than in either test file because two corpora are
 * judged by them and a second copy would drift — the same argument that keeps
 * `process-rules.ts` in one place for the renderer, the test and the CLI.
 *
 * Pure: no imports, no I/O.
 */

const words = (s: string) => s.trim().split(/\s+/).length;

/**
 * The key's length over its longest distractor's.
 *
 * Above about 1.3 the key is a visibly bigger block on screen, where the reader
 * sees line count rather than word count.
 *
 * **`choice` only.** A `gap`'s options are forms of one thing — "has risen /
 * have risen / rising" — so a two-word answer against a one-word distractor
 * scores 2.0 while being nothing a reader can exploit, and capping it would
 * mean distorting the contrast the lesson exists to teach.
 */
export function keyLengthRatio(options: readonly string[], answer: number): number {
  const lengths = options.map(words);
  const longestOther = Math.max(...lengths.filter((_, i) => i !== answer));
  return lengths[answer]! / longestOther;
}

/**
 * What "always pick the longest option" scores over a corpus, 0–1.
 *
 * A tie pays 1/n, since a guesser following the rule still has to choose among
 * the options that tie for longest. Compare against the chance baseline —
 * `1 / options.length` averaged over the items — rather than against zero: a
 * corpus where the key is *never* the longest has simply inverted the tell.
 */
export function longestStrategyScore(
  items: readonly { options: readonly string[]; answer: number }[],
): number {
  if (!items.length) return 0;
  const total = items.reduce((sum, { options, answer }) => {
    const lengths = options.map(words);
    const longest = Math.max(...lengths);
    if (lengths[answer] !== longest) return sum;
    return sum + 1 / lengths.filter((w) => w === longest).length;
  }, 0);
  return total / items.length;
}

/** Chance, for the same items: what a blind guesser scores. */
export function chanceScore(items: readonly { options: readonly string[] }[]): number {
  if (!items.length) return 0;
  return items.reduce((sum, { options }) => sum + 1 / options.length, 0) / items.length;
}

/**
 * An explanation naming an option by its position, in English or in Uzbek.
 *
 * The options are permuted by `optionOrder` and then lettered A–D in that
 * permuted order, so "Option 4 is a cause the chart cannot show" points at a
 * row the reader cannot find — in the shipped build it named the option they
 * had just seen labelled B. One `why` leaked a raw array index ("Options 0, 2
 * and 3"). Quote the option's own words instead.
 *
 * **The bare ordinal pronoun is deliberately not matched.** Uzbek "uchinchisi
 * esa …" reads as "and the third one …" and is just as often a reference to a
 * list *inside the sentence being taught* as to an option:
 * `parallelism-gap-report` says "the first two parts of the list are
 * adjectives, so the third must be too", which is correct and must not be
 * failed. Those forms were audited and rewritten by hand; this pattern catches
 * the unambiguous habit that would otherwise come back.
 */
export const POSITIONAL_WHY: readonly RegExp[] = [
  /\b(?:options?|answers?)\s+(?:\d|one|two|three|four|five)\b/i,
  /\b(?:first|second|third|fourth|fifth|last|final|middle)\s+(?:two\s+|three\s+)?(?:options?|answers?)\b/i,
  /\b(?:birinchi|ikkinchi|uchinchi|to'rtinchi|oxirgi|so'nggi)\s+(?:variant|javob|qator)/i,
  /\bvariant\s*\d/i,
];

/** True when `why` names an option by position rather than quoting it. */
export function namesAnOptionByPosition(why: string): boolean {
  return POSITIONAL_WHY.some((p) => p.test(why));
}
