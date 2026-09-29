/**
 * The majors ↔ universities join.
 *
 * A reader opens a plate on `/majors` and the panel answers "which universities
 * teach this". That answer comes from the researched corpus at
 * `content/admission/universities/` — the same rows `/admission/universities`
 * lists, with the same citations behind the same three figures — and nowhere
 * else. There is no second corpus and no per-major hand-written list: a major
 * that gains a university does so because somebody researched that university,
 * which is the only way the number on the panel can be trusted.
 *
 * ## The key is ISCED-F, and it joins in one direction
 *
 * `Major.isced` is an ISCED-F 2013 detailed code. A university programme
 * carries the same code (`UniProgram.isced`, filled by the research pipeline —
 * see `scripts/admission/UNIVERSITIES.md`). So the join is: for each row, does
 * any of its programmes carry this major's code.
 *
 * Nothing here maps names. "Integrated System Eng." → `0714` is a judgement
 * about a taxonomy made once, while the pipeline is looking at the programme's
 * own page, and written into the record. Doing it here instead would mean
 * re-deciding it on every render from a string that was never meant to be
 * parsed, and getting a different answer as soon as a university reworded its
 * course catalogue.
 *
 * ## Two rules that are guards, not preferences
 *
 * **Sample data can never reach this page.** `/admission/universities` prints
 * an amber notice, a per-row "not yet verified" label and `robots: noindex`
 * whenever it is serving `universities-mock.ts`. `/majors` has none of that
 * chrome, so an invented row arriving here would be presented as fact with
 * nothing to contradict it. `universitiesForMajor` therefore takes the
 * loader's `source` and returns nothing for `"sample"` — and the fixture's own
 * type forbids an ISCED code, so it could not match anyway. Two locks on one
 * door, because the failure is silent and expensive.
 *
 * **A missing answer is an answer.** An empty list is the normal state for
 * most of the map today and the panel says so plainly rather than
 * hiding the section. Same rule the panel already keeps for earnings.
 */

import type { Major } from "@/data/majors/layout";
import type { UniRow } from "@/lib/admission/university-row";

/** What the panel prints for one university. A trimmed row, not the row. */
export interface MajorUniversity {
  /** Row id — `<university>-ba` / `-ma`; the list's own anchor. */
  id: string;
  name: string;
  city: string;
  country: string;
  level: "bachelor" | "master";
  /** Published IELTS overall minimum. The number the reader is deciding about. */
  /** null when the university publishes no IELTS number — see `englishNote`. */
  band: number | null;
  englishNote?: string;
  tuitionUsd: number;
  /** ISO `YYYY-MM-DD`. Formatted by splitting the string, never `new Date()`. */
  deadline: string;
  website: string;
  /**
   * The matching programme's own name, as the university writes it.
   *
   * The reason the join is per-programme rather than per-record: "ELTE" is a
   * weaker answer than "ELTE — Computer Science", and the second is what a
   * reader takes to a search box. Where a record has two programmes under one
   * code, they are joined with a comma rather than listed twice.
   */
  programs: string[];
}

/* `UniRow.packageSlug` is deliberately *not* carried here. It is the seam to
   `/admission/packages/<slug>` and the obvious next link — but the row is
   already one anchor to the university's own site, and a second anchor inside
   it is invalid markup, so wiring it means restructuring the row rather than
   adding a field. Carrying it unrendered in the meantime is how a payload
   grows fields nobody reads. */

export type CorpusSource = "corpus" | "sample";

/**
 * The universities teaching one major, cheapest entry band first.
 *
 * Band ascending because that is the question the reader arrived with — this
 * page is on a site selling IELTS preparation, and "what score do I need" is
 * the number that decides whether a university is on the table at all. Tuition
 * breaks the tie, then the name so the order is stable.
 */
export function universitiesForMajor(
  major: Major,
  rows: readonly UniRow[],
  source: CorpusSource,
): MajorUniversity[] {
  if (source !== "corpus") return [];

  const out: MajorUniversity[] = [];
  for (const row of rows) {
    const programs = row.programs.filter((p) => p.isced === major.isced).map((p) => p.name);
    if (programs.length === 0) continue;
    out.push({
      id: row.id,
      name: row.name,
      city: row.city,
      country: row.country,
      level: row.level,
      band: row.band,
      ...(row.englishNote ? { englishNote: row.englishNote } : {}),
      tuitionUsd: row.tuition.usd,
      deadline: row.deadline,
      website: row.website,
      programs,
    });
  }

  return out.sort(
    (a, b) => (a.band ?? 0) - (b.band ?? 0) || a.tuitionUsd - b.tuitionUsd || a.name.localeCompare(b.name),
  );
}

/**
 * The whole join, once, keyed by major id.
 *
 * Built on the server and handed to the client board as a plain object: the
 * panel is a client component and the corpus loader is `server-only`, so the
 * page resolves the join rather than shipping the corpus across the boundary.
 * Majors with no universities are **left out** rather than mapped to `[]`, so
 * the payload carries only what it can answer — with an empty corpus this
 * serialises to `{}`.
 */
export function universitiesByMajor(
  majors: readonly Major[],
  rows: readonly UniRow[],
  source: CorpusSource,
): Record<string, MajorUniversity[]> {
  const out: Record<string, MajorUniversity[]> = {};
  for (const major of majors) {
    const found = universitiesForMajor(major, rows, source);
    if (found.length > 0) out[major.id] = found;
  }
  return out;
}

/**
 * How much of the majors map the corpus can currently answer for.
 *
 * The number worth watching as research lands, and the one to point a
 * researcher at: every plate, and the interesting question is which of
 * them still have nothing behind them.
 */
export function majorCoverage(
  majors: readonly Major[],
  rows: readonly UniRow[],
  source: CorpusSource,
): { covered: number; total: number; uncovered: string[] } {
  const joined = universitiesByMajor(majors, rows, source);
  const uncovered = majors.filter((m) => !joined[m.id]).map((m) => m.id);
  return { covered: majors.length - uncovered.length, total: majors.length, uncovered };
}
