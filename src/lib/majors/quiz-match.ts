/**
 * Turning a posterior into a page.
 *
 * `quiz-model.ts` answers "which major", `quiz-deck.ts` decides what to ask.
 * This decides what a reader is *shown*: six plates that are actually different
 * from each other, a sentence saying why each is there, an honest word about
 * whether they could get in, and — where the research exists — where it is
 * taught.
 *
 * Not `server-only`, unlike its career counterpart. That module has to be,
 * because resolving a job pulls all 55 field dossiers; the majors corpus is one
 * 1,700-line file the `/majors` page already hands to the browser, so the same
 * result can be built on either side without dragging anything in.
 */

import { MAJORS } from "@/data/majors/majors";
import { feedName } from "@/data/majors/feeds";
import { say, type Bilingual, type Lang, type Major, type Subject } from "@/data/majors/layout";
import { correlateVectors } from "@/lib/quiz/riasec";
import { majorPosterior, majorShape, SUBJECT_IDS, type MajorAnswers } from "./quiz-model";
import { allowedMajors, decodeMajors, routeOf, survives, yearsCeilingOf } from "./quiz-core";
import { reachOf, type MajorAvailability, type Reach } from "./availability";

// Exported only so the landing page's "85 → 6" / "6 best matches" copy can be
// pinned against it in `landing-facts.test.ts` — nothing in this module reads
// it as anything but the local constant it always was.
export const SHOWN = 6;

/**
 * Above this, two plates are the same finding twice.
 *
 * The career quiz's `DISTINCT_BELOW` is 0.90 over its own facet targets; this
 * runs over the full 39-number shape and sets the bar a little higher, because
 * chemical and materials engineering correlate 0.93 and are genuinely a
 * different choice — a reader who wants one and not the other exists, and the
 * page should let them see both. The pairs it does catch are the ones where the
 * second card would teach nobody anything.
 */
const DISTINCT_BELOW = 0.95;

/* ── The compromise ladder ─────────────────────────────────────────────── */

/**
 * What had to be given up to fill the page, if anything.
 *
 * The order is not arbitrary: **years, then cost, then route**. A student who
 * has said they need to be earning in two years is stating a fact about their
 * household; one who has said "in Uzbekistan" is often stating a default they
 * have not examined. So route is relaxed first and years last, which is the
 * reverse of the order they are asked in.
 *
 * Named rather than made quietly. A page that silently widened a filter would
 * be answering a question the reader did not ask.
 */
export type Compromise = "route" | "cost" | "years" | null;

const LADDER: Compromise[] = [null, "route", "cost", "years"];

function relax(constraints: readonly number[], step: Compromise): number[] {
  const out = [...constraints];
  if (step === "route") out[2] = 2;
  if (step === "cost") out[1] = 2;
  if (step === "years") out[0] = 3;
  return out;
}

/* ── Entrance readiness ────────────────────────────────────────────────── */

/**
 * How the entrance test is actually scored, 2025/26.
 *
 * Three mandatory blocks — native language, mathematics, history of Uzbekistan
 * — at 10 questions and 1.1 points each, then **two programme-specific
 * subjects** at 30 questions, the first worth 3.1 a question and the second
 * 2.1. Maximum 189; 56.7 to enter the competition at all.
 *
 * (Cabinet of Ministers Resolution No. 578, 13 September 2025.)
 */
export const DTM = {
  mandatoryBlocks: 3,
  mandatoryQuestions: 10,
  mandatoryPoints: 1.1,
  specialistQuestions: 30,
  firstPoints: 3.1,
  secondPoints: 2.1,
  max: 189,
  qualifying: 56.7,
} as const;

/**
 * A verdict, never a score — and this is the line not to cross.
 *
 * The weighting above is real and public. What we do **not** have is the
 * official `fanlar majmuasi` table that says which of a programme's two
 * subjects carries the 3.1 and which the 2.1; that is published by uzbmb.uz as
 * a PDF and is a research job in its own right. `Major.subjects` is our own
 * reading of what a programme gates on, and it is usually right and is not a
 * citation.
 *
 * Printing "your estimated score is 142/189" off that would be inventing a
 * number with a decimal point on it — exactly the failure `cambridge:verify-keys`
 * and `writing:verify-sources` exist to prevent. So the arithmetic runs, and
 * what comes out is one of three words.
 *
 * `Major.dtmPair` is the seam. The day that table is researched, this returns a
 * figure and nothing else here changes.
 */
export type Readiness = "reachable" | "stretch" | "work" | "unknown";

/**
 * What a self-rating is worth as a share of a paper.
 *
 * Deliberately compressed at both ends: "I struggle with it" is not zero — the
 * test is multiple choice — and "one of my best" is not full marks. These four
 * numbers are the reason the output is a band; they are a reasonable reading of
 * a self-report, not a measurement of anybody.
 */
const SHARE = [0.35, 0.55, 0.72, 0.88];

/**
 * Native language is never asked about, so it is assumed competent.
 *
 * Every candidate sits their own language, and a reader of this site is
 * self-selected for literacy. Assuming a middling-good share there is far
 * closer to the truth than dropping the block, which would understate every
 * programme by a sixth of the mandatory section.
 */
const NATIVE_SHARE = SHARE[2];

/**
 * The share of 189 points these self-ratings suggest.
 *
 * Exported because the band alone cannot explain itself, and because the
 * arithmetic is the honest part: a reader who is told "needs work" deserves to
 * see that the two specialist subjects are 156 of the 189 points and that the
 * mandatory blocks are only 33 between them.
 *
 * **The three mandatory blocks are three separate blocks**, worth 11 points
 * each. An earlier cut multiplied the whole 33 by the reader's maths rating,
 * which tripled maths's weight and made a weak mathematician look unfit for a
 * philology degree — where maths is 11 of 189 points, or under 6% of the paper.
 */
export function dtmShareOf(major: Major, answers: MajorAnswers): number | null {
  const rate = (subject: Subject): number | null => {
    const at = SUBJECT_IDS.indexOf(subject);
    const value = at >= 0 ? answers.subject[at] : null;
    return value === null || value === undefined ? null : SHARE[value];
  };

  const pair = major.subjects.slice(0, 2).map(rate);
  const maths = rate("math");
  if (maths === null || pair.some((v) => v === null)) return null;

  const block = DTM.mandatoryQuestions * DTM.mandatoryPoints;
  const mandatory = block * (NATIVE_SHARE + maths + (rate("history") ?? NATIVE_SHARE));
  const first = DTM.specialistQuestions * DTM.firstPoints * (pair[0] as number);
  const second =
    DTM.specialistQuestions * DTM.secondPoints * ((pair[1] ?? pair[0]) as number);

  return (mandatory + first + second) / DTM.max;
}

export function readinessOf(major: Major, answers: MajorAnswers): Readiness {
  const share = dtmShareOf(major, answers);
  if (share === null) return "unknown";
  if (share >= 0.62) return "reachable";
  if (share >= 0.48) return "stretch";
  return "work";
}

/* ── Assembly ──────────────────────────────────────────────────────────── */

export interface MajorMatch {
  id: string;
  major: Major;
  /** Competitive posterior. Ranks; never printed. */
  p: number;
  /** Goodness of fit, 0–100. What the card shows. */
  percent: number;
  /** Why this plate is on the page, in one line. */
  why: Bilingual;
  /** What had to be relaxed to reach it, if anything. */
  compromise: Compromise;
  readiness: Readiness;
  availability?: MajorAvailability;
  reach: Reach;
}

export interface MajorResult {
  matches: MajorMatch[];
  /** How many majors survived the reader's own constraints, before relaxing. */
  survivors: number;
  /** True where the reader expressed no direction and the page must say so. */
  flat: boolean;
}

/**
 * `fit` onto the 0–100 a reader reads as a score.
 *
 * The anchors are the 1st and 99th percentiles of `fit` over shown cards,
 * measured on simulated readers. **`quiz-recovery.test.ts` re-derives them from
 * the same seed and fails if they move** — which is the provenance the career
 * quiz's own `FIT_FLOOR = 0.22 / FIT_CEILING = 0.39` never had. Edit a facet
 * weight and these drift; without the test nothing would say so, and the number
 * on the card would quietly stop meaning what it meant.
 *
 * They depend on `TEMPERING`, because `fit` is a per-item geometric mean of a
 * *weighted* likelihood. Re-derive after touching it — the first cut of this
 * file carried anchors measured before tempering existed and would have printed
 * 96 on every card.
 *
 * The floor is 55 rather than 0 because a sixth plate is a real suggestion and
 * a single-digit number on it would be read as a verdict on the reader.
 */
export const FIT_FLOOR = 0.165;
export const FIT_CEILING = 0.362;
const SHOWN_FLOOR = 55;
const SHOWN_CEILING = 96;

export function matchPercent(fit: number): number {
  const t = (fit - FIT_FLOOR) / (FIT_CEILING - FIT_FLOOR);
  return Math.round(SHOWN_FLOOR + Math.max(0, Math.min(1, t)) * (SHOWN_CEILING - SHOWN_FLOOR));
}

/** Greedy: skip a plate that duplicates one already taken, then top up. */
function distinctMajors<T extends { id: string }>(ranked: readonly T[], n: number): T[] {
  const out: T[] = [];
  for (const entry of ranked) {
    if (out.length >= n) break;
    if (out.some((kept) => correlateVectors(majorShape(kept.id), majorShape(entry.id)) >= DISTINCT_BELOW)) {
      continue;
    }
    out.push(entry);
  }
  for (const entry of ranked) {
    if (out.length >= n) break;
    if (!out.some((kept) => kept.id === entry.id)) out.push(entry);
  }
  return out;
}

const BY_ID = new Map(MAJORS.map((m) => [m.id, m]));

const WHY_COMPROMISE: Record<Exclude<Compromise, null>, Bilingual> = {
  route: {
    uz: "Buni koʻrsatish uchun qayerda oʻqish shartini kengaytirdik.",
    en: "We widened where you said you'd study to be able to show you this.",
  },
  cost: {
    uz: "Bu senga mos, lekin toʻlovi aytganingdan yuqoriroq.",
    en: "This suits you, but it costs more than you said you could put in.",
  },
  years: {
    uz: "Bu senga mos, lekin aytganingdan uzunroq oʻqiladi.",
    en: "This suits you, but it takes longer than you said you had.",
  },
};

function whyFor(major: Major, compromise: Compromise, rotate: number): Bilingual {
  if (compromise) return WHY_COMPROMISE[compromise];
  /* `feeds` is job ids, and five majors have none — the career map has no
     plate for agronomy or policing yet. So the job line joins the rotation
     only when there is a name to put in it; otherwise the sentence would read
     "4 years, and then: ." on exactly the cards that already say least. */
  const first = major.feeds.length ? feedName(major.feeds[0]) : null;
  const lines: Bilingual[] = [
    major.blurb,
    {
      uz: `Javoblaring shu yoʻnalishda oʻqiydiganlarnikiga oʻxshaydi.`,
      en: `Your answers look like the people who take this.`,
    },
    ...(first
      ? [
          {
            uz: `${major.years} yil, keyin: ${say(first, "uz")}.`,
            en: `${major.years} years, and then: ${say(first, "en")}.`,
          },
        ]
      : []),
  ];
  return lines[rotate % lines.length];
}

/**
 * The page.
 *
 * `availability` is optional and **only ever annotates**. A major nobody has
 * researched a university for is not demoted — coverage is partial by
 * definition and "we have not looked yet" must never render as "you cannot
 * study this". See `availability.ts`.
 */
export function matchMajors(
  constraints: readonly number[],
  answers: MajorAnswers,
  options: {
    availability?: Record<string, MajorAvailability>;
    readerBand?: number | null;
  } = {},
): MajorResult {
  const availability = options.availability ?? {};
  const readerBand = options.readerBand ?? null;

  const answered =
    answers.interest.filter((v) => v !== null).length +
    answers.subject.filter((v) => v !== null).length +
    answers.value.filter((v) => v !== null).length;

  const survivors = MAJORS.filter((m) => survives(m, constraints)).length;

  // Walk the ladder until the page can be filled, remembering what each plate
  // cost so the card can say so.
  const taken: { id: string; p: number; fit: number; compromise: Compromise }[] = [];
  const seen = new Set<string>();

  for (const step of LADDER) {
    if (taken.length >= SHOWN) break;
    const relaxed = step === null ? [...constraints] : relax(constraints, step);
    const allowed = allowedMajors(relaxed);
    if (allowed.size === 0) continue;
    for (const row of majorPosterior(answers, allowed)) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      taken.push({ ...row, compromise: step });
    }
  }

  const chosen = distinctMajors(taken, SHOWN);

  return {
    matches: chosen.map((row, i) => {
      const major = BY_ID.get(row.id)!;
      return {
        id: row.id,
        major,
        p: row.p,
        percent: matchPercent(row.fit),
        why: whyFor(major, row.compromise, i),
        compromise: row.compromise,
        readiness: readinessOf(major, answers),
        availability: availability[row.id],
        reach: reachOf(availability[row.id], readerBand),
      };
    }),
    survivors,
    flat: answered === 0,
  };
}

/**
 * Every major scored, for the map — `majorId → 0…100`.
 *
 * The board's contract has always been one number per plate, which is why the
 * fit arc is a CSS `conic-gradient` on a custom property and neither
 * `board-view.tsx` nor `major-panel.tsx` has to change to accept a richer
 * result. What changes is where the number comes from: a Pearson correlation
 * over six Holland numbers, which could not tell 59 of 85 plates apart, becomes
 * the three-channel posterior's own goodness of fit.
 *
 * Unfiltered on purpose. The map is a map — a reader who said "two years" should
 * still see medicine on it, greyed by its own low score rather than removed. The
 * *result page* is where the constraints filter.
 */
export function fitsFromCode(code: string | null | undefined): Map<string, number> | null {
  const run = decodeMajors(code);
  if (!run) return null;
  const out = new Map<string, number>();
  for (const row of majorPosterior(run.answers)) out.set(row.id, matchPercent(row.fit));
  return out;
}

/** Re-exported so a caller can explain a filter without importing two modules. */
export { routeOf, yearsCeilingOf };
export type { Lang };
