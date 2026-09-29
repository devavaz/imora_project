/**
 * Where a major can actually be studied — the university corpus, summarised for
 * the quiz.
 *
 * `universities.ts` answers "which universities teach this plate" for the panel,
 * as a list of rows. This answers a smaller and different question the *result
 * page* needs: how reachable is this programme, in one line, for a reader who
 * has just been told it suits them. Count, cheapest published tuition, lowest
 * published entry band, and which countries.
 *
 * ## It is an annotation and a filter, never a term in the ranking
 *
 * This is the rule the whole file exists to hold, and there are two independent
 * reasons for it.
 *
 * **It would be wrong.** A major that few universities teach is not a worse
 * *fit* for a person; it is a worse *option*. Folding availability into the
 * posterior would restate the Gottfredson point the career quiz already gets
 * right — accessibility filters, it does not weigh — and would quietly tell a
 * reader that they are less suited to forestry because fewer places teach it.
 *
 * **It could not work anyway.** The join key is ISCED-F and it is many-to-many:
 * software engineering, applied programming, data science and AI all sit on
 * `0613`, so all four report exactly the same fifteen universities. Availability
 * is constant inside a code group and so carries *no* information about which
 * member of that group suits a reader — precisely the distinction the facet
 * layer was added to make. A ranking signal that is blind wherever the corpus is
 * densest would be worse than none.
 *
 * ## Absence of evidence
 *
 * Coverage is partial and will stay partial: 25 of 85 majors have a university
 * behind them today. So **a major with no row is "not researched yet", never
 * "not available"**, and nothing here may demote one. The result page prints
 * the line when there is something to print and stays silent otherwise — the
 * same rule the panel already keeps for earnings and for AI exposure.
 *
 * The sample-corpus guard is inherited rather than re-implemented: this reads
 * through `universitiesForMajor`, which returns nothing for `source: "sample"`.
 */

import type { Major } from "@/data/majors/layout";
import type { UniRow } from "@/lib/admission/university-row";
import { universitiesForMajor, type CorpusSource } from "./universities";

export interface MajorAvailability {
  /** Universities with a programme under this major's ISCED code. */
  count: number;
  /** Lowest published IELTS overall minimum among them. */
  minBand: number;
  /** Cheapest published annual international tuition, USD. */
  minTuitionUsd: number;
  /** Countries, deduped, cheapest first, at most four. */
  countries: string[];
  /**
   * How many majors on this map share the code these universities were found
   * under.
   *
   * Load-bearing for honesty, not decoration. Fifteen universities teach
   * `0613`; saying "fifteen universities teach AI & machine learning" would be
   * a small lie, because what they teach is computer science and three other
   * plates claim the same fifteen. Above one, the copy has to say so.
   */
  sharedWith: number;
}

/**
 * A reader's standing against a major's published entry requirement.
 *
 * Deliberately three coarse states rather than a number. The corpus publishes
 * *minimums*, competitive entry sits above them, and a reader's own band is
 * either a real score or an estimate — three sources of slack that no single
 * figure can carry honestly.
 */
export type Reach = "open" | "stretch" | "unknown";

/**
 * `open` when the reader already clears the lowest published minimum;
 * `stretch` when they do not; `unknown` when either side is missing.
 *
 * Half a band of credit is deliberate: bands are published in halves, a reader
 * self-reporting 6 may well be a 6.5, and this decides a word on a card rather
 * than an application.
 */
export function reachOf(
  availability: MajorAvailability | undefined,
  readerBand: number | null,
): Reach {
  if (!availability || readerBand === null) return "unknown";
  return readerBand + 0.5 >= availability.minBand ? "open" : "stretch";
}

/**
 * Summarise the corpus for every major that has one.
 *
 * Majors with nothing behind them are **omitted** rather than mapped to a zero
 * row, so a caller cannot accidentally print "0 universities" — which reads as
 * a finding when it is a gap in our research. Same choice `universitiesByMajor`
 * makes, for the same reason.
 */
export function availabilityByMajor(
  majors: readonly Major[],
  rows: readonly UniRow[],
  source: CorpusSource,
): Record<string, MajorAvailability> {
  const perCode = new Map<string, number>();
  for (const major of majors) {
    perCode.set(major.isced, (perCode.get(major.isced) ?? 0) + 1);
  }

  const out: Record<string, MajorAvailability> = {};
  for (const major of majors) {
    const found = universitiesForMajor(major, rows, source);
    if (found.length === 0) continue;

    const countries: string[] = [];
    for (const uni of [...found].sort((a, b) => a.tuitionUsd - b.tuitionUsd)) {
      if (!countries.includes(uni.country)) countries.push(uni.country);
    }

    out[major.id] = {
      count: found.length,
      /* A university with no IELTS number is open to any band, so it pulls
         the floor to the bottom of the scale. */
      minBand: Math.min(...found.map((u) => u.band ?? 4)),
      minTuitionUsd: Math.min(...found.map((u) => u.tuitionUsd)),
      countries: countries.slice(0, 4),
      sharedWith: perCode.get(major.isced) ?? 1,
    };
  }
  return out;
}
