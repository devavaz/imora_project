/**
 * What the majors page filters by, and how.
 *
 * Pure and separate from the component for the reason `scoring.ts` is: this is
 * the part with rules in it, it is the part that will be wrong in ways nobody
 * sees on screen, and it is cheap to test.
 *
 * ## Why these three, and not the three it started with
 *
 * The first version filtered on **years, budget and where it is taught**, as
 * three sliders. Two of them were nearly the same filter — a programme abroad
 * is the expensive one — and none of them was a question a seventeen-year-old
 * can answer about themselves before they have already narrowed things down.
 *
 * These are:
 *
 * - **Search**, over the name in both languages and the field's name, because
 *   a reader who already has a word in mind should not have to find its
 *   section first. It is the only filter that can reach a major whose section
 *   the reader would never have opened. **No UI sets `q` today** — the field
 *   came off the toolbar to leave the map alone (`app/majors/catalogue.tsx`).
 *   The matching stays here, tested, for when it goes back on.
 * - **Subjects** — "I am good at biology". This is the one thing a student
 *   knows about themselves for certain, it is the thing that actually gates
 *   admission, and it was not filterable at all before. Selecting two means
 *   *either*, not both: a reader ticking maths and physics is describing
 *   themselves, not writing a query, and intersecting would hand them a
 *   shorter list for knowing more about themselves.
 * - **Years**, as an upper bound. The one budget question that decides
 *   anything, and the only one of the original three worth keeping.
 *
 * Cost and route are still printed on the plate and in the panel. They are
 * things to read once a major is in front of you, not axes to slice a corpus
 * on — and every control that survives here has to earn the row it costs.
 */

import type { Major, Subject } from "@/data/majors/layout";
import { say } from "@/data/majors/layout";

/** `null` is "no limit", so the control has one off state rather than a magic number. */
export type YearLimit = null | 2 | 3 | 4;

export interface MajorFilter {
  /** Free text, matched case- and diacritic-insensitively. */
  q: string;
  /** Any-of. Empty means every subject. */
  subjects: readonly Subject[];
  /** Upper bound in years, inclusive. */
  maxYears: YearLimit;
}

export const EMPTY_FILTER: MajorFilter = { q: "", subjects: [], maxYears: null };

export function isActive(f: MajorFilter): boolean {
  return f.q.trim() !== "" || f.subjects.length > 0 || f.maxYears !== null;
}

/**
 * Fold a string down to something two people typing the same word will agree
 * on.
 *
 * Uzbek Latin is the reason this is not just `toLowerCase()`. The corpus is
 * authored with the correct modifier letter in `oʻ` and `gʻ` (U+02BB), and
 * nobody types that: a reader searching for "o'rmonchilik" uses an apostrophe,
 * a backtick or nothing at all. All four have to reach the same major, so the
 * marks are dropped from both sides rather than mapped between them.
 */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ʻʼ‘’'`´]/g, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

/**
 * Everything about a major a search should reach.
 *
 * Both languages always, whichever the page is being read in: a reader who has
 * the page in Uzbek may still know the English name of the thing they want, and
 * a search that answers "nothing found" to a word that is on the screen in the
 * other language is the search being wrong, not the reader.
 */
function haystack(m: Major, clusterName: string): string {
  return fold(
    [say(m.name, "uz"), say(m.name, "en"), say(m.blurb, "uz"), say(m.blurb, "en"), clusterName]
      .join(" "),
  );
}

export interface Searchable {
  major: Major;
  /** The major's own section name, in both languages, pre-folded by the caller. */
  clusterName: string;
}

export function matches(row: Searchable, f: MajorFilter): boolean {
  const { major } = row;
  if (f.maxYears !== null && major.years > f.maxYears) return false;
  if (f.subjects.length > 0 && !f.subjects.some((s) => major.subjects.includes(s))) return false;
  const q = fold(f.q);
  if (q === "") return true;
  /* Every word has to appear somewhere, in any order: "qisqa tibbiy" should
   * reach "Tibbiy diagnostika" without the reader guessing the word order the
   * corpus happens to use. */
  return q.split(/\s+/).every((word) => haystack(major, row.clusterName).includes(word));
}

/** How many of the three are switched on — the number on the "clear" control. */
export function activeCount(f: MajorFilter): number {
  return (
    (f.q.trim() === "" ? 0 : 1) + (f.subjects.length === 0 ? 0 : 1) + (f.maxYears === null ? 0 : 1)
  );
}

/**
 * How many of the two *folded* filters are on — the badge on the filter button.
 *
 * Search is deliberately not counted. It sits in the open with its own text
 * showing, so a reader can already see it is on; the badge exists to answer
 * "why am I looking at six plates" for the two conditions that are hidden
 * behind a button. Counting a visible control in a badge that stands for the
 * hidden ones would make the number mean nothing in particular.
 */
export function facetCount(f: MajorFilter): number {
  return (f.subjects.length === 0 ? 0 : 1) + (f.maxYears === null ? 0 : 1);
}

/** Are either of the folded filters on? */
export function facetsActive(f: MajorFilter): boolean {
  return facetCount(f) > 0;
}

/** Clear only what the filter panel owns, leaving the visible search alone. */
export function clearFacets(f: MajorFilter): MajorFilter {
  return { ...f, subjects: [], maxYears: null };
}

/** Toggle one subject, keeping the declared order so the chips never reshuffle. */
export function toggleSubject(
  current: readonly Subject[],
  subject: Subject,
  order: readonly Subject[],
): Subject[] {
  const next = current.includes(subject)
    ? current.filter((s) => s !== subject)
    : [...current, subject];
  return order.filter((s) => next.includes(s));
}
