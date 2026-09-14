/**
 * A simulated reader of the majors quiz — three channels, and the redundancy
 * between two of them.
 *
 * `lib/quiz/sim.ts` covers the single-channel case and its header carries the
 * rule that governs this file too: **the simulator must not generate from the
 * scorer**. If readers were drawn from the same likelihood `quiz-model.ts`
 * evaluates, the model would be optimal by construction, every weight would
 * tune to 1, and the harness would measure its own assumptions.
 *
 * So this adds three things the scorer does not represent:
 *
 * 1. **Person idiosyncrasy** — a reader is not their major. `FACET_SD` is the
 *    per-facet deviation from the programme's own profile, which the scorer can
 *    only see as item noise.
 * 2. **The subject↔interest carry** — the whole reason the subject channel is
 *    down-weighted. Somebody strong at maths rates maths high *and* clicks the
 *    `maths` facet high, and the model treats those as two independent facts.
 *    Here they genuinely are not: a subject answer carries a fraction of its
 *    twin's *residual*, so the harness can measure what that redundancy costs
 *    rather than assume the correction handles it.
 * 3. **Careless readers**, both the fully random ones and the one-in-ten
 *    careless pick on a value card.
 *
 * ## On the realised correlation
 *
 * `CARRY` is set so the realised item-level correlation between a subject
 * rating and its facet twin lands near **0.27**, and `quiz-recovery.test.ts`
 * measures it rather than trusting it. That is lower than the r ≈ .40–.60 the
 * design's design-effect correction cites, and the difference is not a mistake:
 * the published figure is between *scales* — aggregates of many items — while
 * this is between two single items, and a single-item correlation is attenuated
 * by its own unreliability. Raising `CARRY` further does not fix it; the
 * correlation saturates around 0.29 because the subject target takes only two
 * values and the independent noise on both sides is large.
 *
 * The consequence is worth stating plainly: the simulator carries *less*
 * redundancy than real answers probably will, so the low subject weight is
 * under-tested here rather than over-tested. That is the conservative direction
 * — the correction is not being credited with fixing a problem the harness
 * invented for it.
 */

import { normal, pick, truncatedNormal, type Rng } from "@/lib/quiz/rng";
import { WORK_VALUES } from "@/data/majors/quiz";
import {
  FACET_IDS,
  INTEREST_TARGETS,
  SUBJECT_IDS,
  SUBJECT_TARGETS,
  VALUE_BLOCKS,
  VALUE_TARGETS,
  type MajorAnswers,
} from "./quiz-model";

const clamp = (v: number) => Math.max(0, Math.min(3, Math.round(v)));

/** Per-reader deviation from their own major's interest profile. */
const FACET_SD = 0.5;
/** Ordinary item noise on each channel. */
const INTEREST_NOISE = 0.8;
const SUBJECT_NOISE = 0.7;
/** Per-reader response style, drawn once. */
const INTEREST_ELEVATION_SD = 0.6;
const SUBJECT_ELEVATION_SD = 0.8;
/** Global multiplier on the twin carry — see the header. */
const CARRY = 2;
/** Share of readers who answer everything uniformly. */
const CARELESS = 0.08;
/** Share of value cards picked without reading, among readers who are trying. */
const CARELESS_PICK = 0.1;
/** How sharply a trying reader follows their own major's value profile. */
const VALUE_THETA = 1.2;

/**
 * Which interest facet each school subject leans on, and how hard.
 *
 * Two subjects share `physsci` and `history` has no twin at all — the honest
 * gaps are as load-bearing as the pairs, because a correction applied to a
 * channel where only seven of nine items are redundant is a different
 * correction from one applied to all nine.
 */
export const SUBJECT_TWIN: Record<string, [string, number]> = {
  math: ["maths", 0.43],
  it: ["compute", 0.43],
  biology: ["lifesci", 0.43],
  chemistry: ["physsci", 0.3],
  physics: ["physsci", 0.3],
  art: ["visual", 0.43],
  english: ["writing", 0.3],
  geography: ["outdoor", 0.2],
};

/** subject index → [facet index, weight], or null where there is no twin. */
export const TWIN_OF: readonly (readonly [number, number] | null)[] = SUBJECT_IDS.map(
  (s) => {
    const hit = SUBJECT_TWIN[s];
    return hit ? ([FACET_IDS.indexOf(hit[0] as never), hit[1]] as const) : null;
  },
);

export interface SimMajorReader {
  answers: MajorAnswers;
  /** True where the reader answered uniformly and is unrecoverable by anyone. */
  careless: boolean;
}

/** Draw one reader who genuinely belongs in major `index`. */
export function drawMajorReader(index: number, rng: Rng): SimMajorReader {
  const careless = rng() < CARELESS;
  const eI = truncatedNormal(rng, INTEREST_ELEVATION_SD, 1.5);
  const eS = truncatedNormal(rng, SUBJECT_ELEVATION_SD, 1.5);
  const delta = FACET_IDS.map(() => normal(rng) * FACET_SD);

  const interest = INTEREST_TARGETS[index].map((t, f) =>
    careless ? pick(rng, 4) : clamp(t + eI + delta[f] + normal(rng) * INTEREST_NOISE),
  );

  const subject = SUBJECT_TARGETS[index].map((t, j) => {
    if (careless) return pick(rng, 4);
    const twin = TWIN_OF[j];
    // The residual, not the answer: what is shared is the part of the twin that
    // its own major did not already predict.
    const carry = twin
      ? CARRY * twin[1] * (interest[twin[0]] - INTEREST_TARGETS[index][twin[0]] - eI)
      : 0;
    return clamp(t + eS + carry + normal(rng) * SUBJECT_NOISE);
  });

  const value = VALUE_BLOCKS.map((block) => {
    if (careless || rng() < CARELESS_PICK) return pick(rng, block.length);
    const w = block.map((v) =>
      Math.exp(VALUE_THETA * VALUE_TARGETS[index][WORK_VALUES.indexOf(v)]),
    );
    let r = rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) {
      r -= w[i];
      if (r <= 0) return i;
    }
    return w.length - 1;
  });

  return { answers: { interest, subject, value }, careless };
}

/** Only the named channels survive; the rest read as unanswered. */
export function onlyChannels(
  answers: MajorAnswers,
  channels: readonly ("interest" | "subject" | "value")[],
): MajorAnswers {
  return {
    interest: channels.includes("interest") ? answers.interest : answers.interest.map(() => null),
    subject: channels.includes("subject") ? answers.subject : answers.subject.map(() => null),
    value: channels.includes("value") ? answers.value : answers.value.map(() => null),
  };
}

/** Every interest answer moved by `step`, clamped — the response-style test. */
export function shiftInterest(answers: MajorAnswers, step: number): MajorAnswers {
  return { ...answers, interest: answers.interest.map((a) => (a === null ? null : clamp(a + step))) };
}

/** Every subject answer moved by `step` — the self-efficacy calibration test. */
export function shiftSubject(answers: MajorAnswers, step: number): MajorAnswers {
  return { ...answers, subject: answers.subject.map((a) => (a === null ? null : clamp(a + step))) };
}
