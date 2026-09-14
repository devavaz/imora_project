/**
 * The majors quiz's own half: its URL code, its constraints, and the seed from
 * a career result.
 *
 * Everything generic lives in `lib/quiz/` and is shared with `/kasb/test`. What
 * is here is what belongs to *this bank* — which cards exist, how wide each
 * one is, what the three constraint answers mean, and which version character
 * this deck's codes carry.
 */

import { packSparse, unpackSparse, type SparseSpec } from "@/lib/quiz/codec";
import { hash, mulberry32, type Rng } from "@/lib/quiz/rng";
import { decodeAnswers as decodeCareer } from "@/lib/kasb/quiz-core";
import { CARDS as KASB_CARDS } from "@/data/kasb/quiz";
import { CONSTRAINT_CARDS } from "@/data/majors/quiz";
import { MAJORS } from "@/data/majors/majors";
import type { Route } from "@/data/majors/layout";
import {
  FACET_IDS,
  SUBJECT_IDS,
  VALUE_BLOCKS,
  emptyAnswers,
  type MajorAnswers,
} from "./quiz-model";

/* ── The bank, as one addressable list ─────────────────────────────────── */

export const CONSTRAINT_COUNT = CONSTRAINT_CARDS.length;
export const INTEREST_AT = 0;
export const SUBJECT_AT = FACET_IDS.length;
export const VALUE_AT = SUBJECT_AT + SUBJECT_IDS.length;
export const BANK_SIZE = VALUE_AT + VALUE_BLOCKS.length;

/* ── The URL code ──────────────────────────────────────────────────────── */

/**
 * This bank's version character, and its namespace.
 *
 * `/kasb/test` uses "5". A different character here is what makes it impossible
 * for one quiz's code to decode as the other's — the check happens before
 * anything else is read, so a career code pasted into `/majors?y=` is rejected
 * rather than silently rebuilt from answers given to different questions.
 *
 * Bump it when the **bank** changes: an item added, removed, or rewritten so
 * that it means something else. Do **not** bump it when the selection rule is
 * tuned — the code records which items were answered, not the order they were
 * asked in, so a stopping threshold or a channel weight can move freely.
 */
const VERSION = "m1";

const SPEC: SparseSpec = {
  version: VERSION[0],
  fixed: CONSTRAINT_COUNT,
  bank: BANK_SIZE,
  optionCount: (index) => {
    if (index < CONSTRAINT_COUNT) return CONSTRAINT_CARDS[index].options.length;
    const at = index - CONSTRAINT_COUNT;
    if (at >= VALUE_AT) return VALUE_BLOCKS[at - VALUE_AT].length;
    return 4;
  },
};

/** A whole run, flat: the three constraints, then the bank in its own order. */
export type FlatAnswers = ReadonlyArray<number | null>;

export function flatten(constraints: readonly number[], answers: MajorAnswers): FlatAnswers {
  return [...constraints, ...answers.interest, ...answers.subject, ...answers.value];
}

export function unflatten(flat: FlatAnswers): {
  constraints: number[];
  answers: MajorAnswers;
} {
  const at = CONSTRAINT_COUNT;
  return {
    constraints: flat.slice(0, at).map((v) => v ?? 0),
    answers: {
      interest: flat.slice(at + INTEREST_AT, at + SUBJECT_AT),
      subject: flat.slice(at + SUBJECT_AT, at + VALUE_AT),
      value: flat.slice(at + VALUE_AT, at + BANK_SIZE),
    },
  };
}

export function encodeMajors(constraints: readonly number[], answers: MajorAnswers): string {
  return packSparse(flatten(constraints, answers), SPEC);
}

export function decodeMajors(code: string | null | undefined): {
  constraints: number[];
  answers: MajorAnswers;
} | null {
  const flat = unpackSparse(code, SPEC);
  return flat ? unflatten(flat) : null;
}

/* ── Constraints ───────────────────────────────────────────────────────── */

/**
 * The three, read by name.
 *
 * Ceilings and not preferences. Gottfredson's finding is that people give up
 * their field of work before they give up accessibility, so a programme longer
 * or dearer than the reader has said they can manage is not a slightly worse
 * match — it is not a match, and the honest thing is to remove it and say so.
 */
const YEARS = [2, 3, 4, 99];
const COSTS = [1, 2, 3];
const ROUTES: Route[] = ["uz", "abroad", "both"];

export function yearsCeilingOf(constraints: readonly number[]): number {
  return YEARS[constraints[0]] ?? 99;
}

export function costCeilingOf(constraints: readonly number[]): number {
  return COSTS[constraints[1]] ?? 3;
}

/** `"both"` is this bank's "I don't know yet" — it admits everything. */
export function routeOf(constraints: readonly number[]): Route {
  return ROUTES[constraints[2]] ?? "both";
}

/**
 * The majors a reader could actually take, as one predicate.
 *
 * Stated once, here, so the copy on the result card and the set the posterior
 * is normalised over cannot drift apart — which is the failure mode that makes
 * a quiz say "no match" while showing a plate that was filtered out.
 */
export function survives(
  major: { years: number; cost: number; route: Route },
  constraints: readonly number[],
): boolean {
  const route = routeOf(constraints);
  return (
    major.years <= yearsCeilingOf(constraints) &&
    major.cost <= costCeilingOf(constraints) &&
    (route === "both" || major.route === "both" || major.route === route)
  );
}

export function allowedMajors(constraints: readonly number[]): Set<string> {
  return new Set(MAJORS.filter((m) => survives(m, constraints)).map((m) => m.id));
}

/* ── Determinism ───────────────────────────────────────────────────────── */

/**
 * The deck's randomness, seeded from the answers so far.
 *
 * The adaptive tail samples among the best few cards, and that sampling must be
 * a pure function of what the reader has already said: otherwise a re-render
 * deals a different card under their finger, and the recovery harness cannot
 * reproduce a run.
 */
export function deckRng(constraints: readonly number[], answers: MajorAnswers): Rng {
  return mulberry32(hash(flatten(constraints, answers).map((v) => v ?? "_").join(",")));
}

/* ── Seeding from a career result ──────────────────────────────────────── */

/**
 * A `/kasb/test` code, read as this quiz's interest channel.
 *
 * The two decks ask the *same twenty-four interest items* — one per published
 * Basic Interest Marker — so a reader who has taken the career quiz has already
 * answered every one of them. Making them do it twice would be asking a person
 * to repeat themselves to the same website.
 *
 * This is also what finally gives `?j=` a producer. `/majors` has read that
 * parameter since it shipped and **nothing in the repo has ever written it onto
 * a `/majors` URL**: the ordered map, the fit arcs and the panel's fit bar were
 * all built, tested and reachable only by hand-editing an address bar.
 *
 * Returns `null` for a code from another bank or another deck version, which is
 * the version character doing its job.
 */
export function seedFromCareer(code: string | null | undefined): MajorAnswers | null {
  const career = decodeCareer(code);
  if (!career) return null;

  const answers = emptyAnswers();
  const interest = answers.interest as (number | null)[];
  let seeded = 0;

  KASB_CARDS.forEach((card, i) => {
    if (card.kind !== "scene") return;
    const at = FACET_IDS.indexOf(card.facet);
    if (at < 0) return;
    const value = career[i];
    if (!Number.isInteger(value) || value < 0 || value > 3) return;
    interest[at] = value;
    seeded++;
  });

  return seeded > 0 ? answers : null;
}
