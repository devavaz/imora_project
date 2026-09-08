/**
 * The join between "your essay has this problem" and "here is the lesson".
 *
 * The grader and the grammar course were the two halves of this product that
 * most obviously belonged together and did not speak: `lib/grade.ts` returned
 * four free-text criterion comments, so a report saying "repeated subject-verb
 * agreement slips" routed nobody to `/grammar` → `agreement`. The reader was
 * told what was wrong and left to find the fix themselves.
 *
 * A tag is a curriculum node id, and the model is asked to pick from the real
 * list rather than invent labels — which is only safe because what comes back
 * is checked against that list here. Nothing a model returns reaches the reader
 * as a link without surviving `normalizeGrammarTags`.
 *
 * Server-only. It imports the whole node list to build the id set and the
 * title map, and that list is 31KB the grade panel has no business carrying:
 * `lib/grade.ts` joins the titles onto the result (`grammarLinks`) and the
 * panel draws pairs it is handed.
 */

import "server-only";

import { NODES } from "@/app/grammar/nodes";

/**
 * Every node the reader can actually be sent to.
 *
 * Checkpoints are excluded: they have no body, so a link to one lands on a
 * mixed-practice deck for a chapter the reader may not have finished — which
 * answers "what did I get wrong" with "do a test".
 */
export const GRAMMAR_TAG_IDS: readonly string[] = NODES.filter(
  (n) => n.kind !== "checkpoint",
).map((n) => n.id);

const VALID = new Set(GRAMMAR_TAG_IDS);

/** Titles for the panel, so it does not have to import the whole node list. */
export const GRAMMAR_TAG_TITLES: Readonly<Record<string, string>> = Object.fromEntries(
  NODES.filter((n) => n.kind !== "checkpoint").map((n) => [n.id, n.title]),
);

/**
 * Three, and the reason is not the prompt's token budget.
 *
 * A report that names eight things to fix names nothing: the reader closes it
 * having decided the essay was bad, which they already knew. Three is what a
 * person carries into the next thing they write.
 */
export const MAX_GRAMMAR_TAGS = 3;

/**
 * Whatever the model returned, reduced to real node ids.
 *
 * Everything here is defence rather than parsing. A model asked for ids from a
 * list will mostly return them, and will occasionally return a plausible
 * near-miss (`subject-verb-agreement` for `agreement`), a title, a sentence, or
 * a duplicate. None of those is worth a fuzzy match: a wrong link is worse than
 * a missing one, because it teaches the reader that the links are noise.
 */
export function normalizeGrammarTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const id = item.trim().toLowerCase();
    if (!VALID.has(id) || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX_GRAMMAR_TAGS) break;
  }
  return out;
}

/**
 * The id list as the prompt sees it — one line, comma-separated.
 *
 * A curated shortlist would be cheaper and would permanently hide two thirds of
 * the course from this feature, so the whole list goes. It costs ~200 input
 * tokens, which is the cheapest part of a grading call.
 */
export function grammarTagCatalogue(): string {
  return GRAMMAR_TAG_IDS.join(", ");
}
