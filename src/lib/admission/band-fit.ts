/**
 * "Does my score get me in?" — the one question the packages list can answer
 * that nobody else in this market can.
 *
 * Every destination row already prints the band it asks for, and the learner's
 * own band is already collected by `useAdmissionIntake`. Nothing was ever put
 * between the two, so a reader had to hold "6.0" in their head and compare it
 * against thirty rows themselves. This does the comparison.
 *
 * Pure, and separate from the row for the reason `scoring.ts` is: it is the
 * part with rules in it, the part that will be wrong in ways nobody sees on
 * screen (a range parsed from the wrong end, a non-IELTS destination silently
 * compared against an IELTS band), and it is cheap to test.
 *
 * ## Three things it refuses to do
 *
 * **It never compares across exams.** Seven destinations are not gated on
 * IELTS at all — Austria on German, Japan JLPT, China HSK, the United States
 * TOEFL, plus France, Spain and Czechia. Telling a 6.0 candidate they are
 * "ready" for a JLPT N2 programme is the single most damaging thing this row
 * could print, so a non-IELTS requirement returns `other-exam` and says which
 * exam instead. That is the same finding `kasb:admission-map` records about
 * its own pay table, for the same reason.
 *
 * **It reads a range from its lower end.** "6.0–7.0" is not one requirement,
 * it is the spread across a country's programmes, and the number that decides
 * whether a destination is on the table at all is the lowest door into it.
 * Reading the top would tell a 6.0 candidate that the UK is closed when it is
 * not.
 *
 * **It says nothing when it knows nothing.** A package with no language
 * requirement on file returns `unknown` and the row prints nothing, rather
 * than a reassuring guess.
 */

import type { AdmissionPackage, AdmissionPackageStat } from "@/data/admission/packages";

/**
 * A stat that states a language requirement rather than a price or a date.
 *
 * Exported because `scripts/kasb/build-admission-map.ts` needs exactly this
 * test to build the career map's pay table, and had its own copy of the regex.
 * Two definitions of "which cell is the language one" is how the two surfaces
 * end up disagreeing about which destinations run on IELTS.
 */
export const LANGUAGE_STAT = /IELTS|TOEFL|TOPIK|JLPT|HSK|DELF|TestDaF|\btil(i|ida)\b/i;

/** The package's language requirement cell, or null where it states none. */
export function languageStat(pkg: AdmissionPackage): AdmissionPackageStat | null {
  return pkg.stats.find((s) => LANGUAGE_STAT.test(s.label)) ?? null;
}

/**
 * The lowest band a value states.
 *
 * Handles "6.5", "6.0–7.0" and "5.5-6.0" — the corpus uses an en dash, and a
 * hyphen is one keystroke away from being introduced by the next person to
 * edit it.
 *
 * **A band must be written with its half point**, and that strictness is the
 * whole correctness of this function rather than a formatting preference. The
 * first version accepted any number between 1 and 9, which is a range that
 * also contains the 2 in JLPT "N2", the 2 in German "B2–C1" and both ends of
 * HSK "4–5" — all real values in this corpus, none of them comparable to an
 * IELTS score, and every one of them silently parseable as a band. `bandFit`
 * guards on the label as well, but a parser that returns 2 for "N2" is one
 * refactor away from being called without that guard.
 *
 * The cost is that a requirement written "7" rather than "7.0" reads as no
 * requirement, and the row prints nothing. That is the safe direction to fail
 * in, and `band-fit.test.ts` parses every IELTS value in the real catalogue so
 * the format cannot drift without the build saying so.
 */
export function lowestBand(value: string): number | null {
  const bands = value.match(/\b[1-9]\.[05]\b/g);
  if (!bands) return null;
  return Math.min(...bands.map(Number));
}

export type BandFit =
  /** The learner's band clears the lowest door. */
  | { kind: "ready"; required: number }
  /** It does not, and this is how far short. */
  | { kind: "short"; required: number; gap: number }
  /** This destination is not gated on IELTS — say which exam it is gated on. */
  | { kind: "other-exam"; exam: string; value: string }
  /** No band on file yet; the row should ask for one. */
  | { kind: "no-band" }
  /** Nothing on file to compare against. Print nothing. */
  | { kind: "unknown" };

/**
 * Compare one package's requirement against the learner's band.
 *
 * `band` is null for a reader who has not answered — which today is every
 * reader, since nothing in the product had ever asked. That case is `no-band`
 * rather than `unknown`: the row turns into the question, so an empty state
 * recruits the answer instead of sitting blank.
 */
export function bandFit(pkg: AdmissionPackage, band: number | null): BandFit {
  const stat = languageStat(pkg);
  if (!stat) return { kind: "unknown" };

  if (!/IELTS/i.test(stat.label)) {
    return { kind: "other-exam", exam: stat.label, value: stat.value };
  }

  const required = lowestBand(stat.value);
  if (required === null) return { kind: "unknown" };
  if (band === null) return { kind: "no-band" };

  /* Half-point arithmetic on floats: 6.5 - 6.0 is 0.5 exactly, but 7.0 - 6.4
     is 0.6000000000000005, and a stray band could arrive off a computed
     average rather than off the picker. Round to the half point the exam
     actually reports before comparing. */
  const gap = Math.round((required - band) * 2) / 2;
  return gap <= 0 ? { kind: "ready", required } : { kind: "short", required, gap };
}

/** "0.5", "1", "1.5" — a gap as the exam would write it. */
export function formatGap(gap: number): string {
  return Number.isInteger(gap) ? String(gap) : gap.toFixed(1);
}

/** How many of a set of packages the learner already clears. The headline number. */
export function readyCount(packages: readonly AdmissionPackage[], band: number | null): number {
  if (band === null) return 0;
  return packages.filter((p) => bandFit(p, band).kind === "ready").length;
}
