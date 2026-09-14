/**
 * Which major does this reader belong in — as one likelihood over three
 * channels.
 *
 * `lib/kasb/quiz-model.ts` is the parent and its header is the argument for the
 * shape: read every item on its own terms rather than averaging four of them
 * into a type, and let the weight of a piece of evidence fall out of how much
 * it actually separates the options rather than being tuned. What is new here
 * is that a majors quiz has three kinds of evidence rather than one, and they
 * cannot simply be added up.
 *
 * ## One posterior, not three scores
 *
 * The channels enter **one** naive-Bayes likelihood. Scoring them separately
 * and averaging the ranks would destroy the property the accuracy comes from:
 * an averaged rank gives each channel a fixed say regardless of how
 * discriminating it is, so the values channel — which can tell apart perhaps a
 * handful of groups — would carry the same authority as the interest channel,
 * which can tell apart most of the corpus.
 *
 * ```
 * log W[m][eI][eS] = log π(m) + log gI(eI) + log gS(eS)
 *   + wI · Σ log P(interest answer | m, eI)
 *   + wS · Σ log P(subject  answer | m, eS)
 *   + wV · Σ log P(value    pick   | m)
 * ```
 *
 * summed over both elevations and normalised over the majors still in play.
 *
 * ## Why the channels are weighted, and how the weights were got
 *
 * Unweighted, the channels contribute log terms in the ratio 24 : 9 : 3 and the
 * interest items simply drown the other two. Normalising on *item count* is the
 * obvious fix and the wrong one: a subject item that half the corpus shares
 * carries far less information than a facet item three majors carry.
 *
 * So each channel is normalised on its **expected discrimination** — the mean
 * per-item prior-predictive mutual information `I_c`, computed from the bank
 * itself at module load — and then given a budget in nats:
 *
 * ```
 * w_c = β_c / (n_c · I_c)      → channel c contributes exactly β_c nats
 * ```
 *
 * `β_S` is small, and it is *derived* rather than tuned. Subject self-ratings
 * are not conditionally independent of the interest items given the major:
 * somebody strong at maths rates maths high **and** clicks the `maths` facet
 * high, so naive Bayes counts one fact twice. Left alone this does not mainly
 * cost accuracy — it costs *calibration*, producing top-1 posteriors of 0.9 on
 * readers who are right half the time, which makes the number the card prints a
 * lie. The standard correction is the design effect:
 *
 * ```
 * n_eff = k / (1 + (k−1)·ρ̄) = 7 / (1 + 6 × 0.5) = 1.56 over k = 7 twinned items
 * ```
 *
 * so the subject channel carries about 22% of the independent information it
 * appears to, and `β_S ≈ 0.22 · β_I`. `ρ̄ ≈ 0.5` is the published
 * interest–self-estimated-ability correlation (r ≈ .40–.60), which means this
 * constant is defensible by citation rather than by fitting — and in particular
 * it is not fitted on the simulator, which would be circular.
 *
 * Only the *ratios* of β affect the ranking; the common scale affects only
 * calibration and the adaptive deck's stopping rule.
 *
 * Pure and client-safe, like its parent: the deck scores itself in the browser
 * to move the compass and to choose the next card. Nothing here reads a
 * university, a job or a dossier.
 */

import { MAJORS } from "@/data/majors/majors";
import {
  MAJOR_FACETS,
  MAJOR_VALUES,
  WORK_VALUES,
  type WorkValue,
} from "@/data/majors/quiz";
import { FACETS, TYPES, type FacetId } from "@/data/kasb/quiz";
import { SUBJECT_LABEL, profileOf, type Major, type Subject } from "@/data/majors/layout";

/* ── Scales ────────────────────────────────────────────────────────────── */

/** The four points every rated card offers. */
const LEVELS = [0, 1, 2, 3] as const;

/**
 * How much a facet lean moves the answer a major expects, on the 0–3 scale.
 * Inherited from the career model, where 0.9 puts a defining facet about one
 * whole step above its type's other three — enough to separate two majors,
 * small enough that it cannot overturn the code above it.
 */
const FACET_GAIN = 0.9;

/**
 * Turning a Holland code into an expected answer level.
 *
 * **This is not the career model's arithmetic and must not be copied from it.**
 * There, `FIELD_RIASEC` is authored 0–5 and scaled by 3/5. Here the level comes
 * from `profileOf`, which returns `CODE_WEIGHT = [1, 0.66, 0.42]` for the three
 * named letters and `CODE_FLOOR = 0.08` for the rest — a 0.08–1.0 range, not
 * 0–5. Carrying the 3/5 over unexamined would map the four possible weights to
 * `{3.0, 1.98, 1.26, 0.24}`, a wider spread than the career bank ever produces,
 * which silently mis-tunes the response width below it.
 *
 * `0.24 + 2.5 · w` puts the same four weights at `{2.74, 1.89, 1.29, 0.44}` —
 * inside the scale at both ends, so a major's first letter is a confident "yes"
 * rather than a pinned maximum, and an unmentioned type is a mild "no" rather
 * than an assertion that the reader must hate it.
 */
function levelOf(weight: number): number {
  return 0.24 + 2.5 * weight;
}

/**
 * The width of the response distribution, in answer steps.
 *
 * The claim about how far a reader's click wanders from what their major would
 * predict. Interest items are the noisier of the two rated channels: a reader
 * knows their maths grade better than they know whether they would enjoy
 * running a lathe, which is why the subject width below is narrower.
 */
const INTEREST_SD = 1.05;
const SUBJECT_SD = 0.9;

/**
 * What a major predicts for a subject it gates on, and for one it does not.
 *
 * A 1.4-step gap: one whole step of the scale plus a little. Wider and a single
 * modest self-rating would rule a major out; narrower and the channel says
 * nothing. The two numbers are deliberately *inside* the scale — a major that
 * needs maths does not predict that everyone studying it is "one of my best",
 * only that they are above the line.
 */
const SUBJECT_IN = 2.4;
const SUBJECT_OUT = 1.0;

/**
 * Sharpness of the forced choice on a value card.
 *
 * A conditional logit over the four values presented. At θ = 1 on a 0–2 scale a
 * 2-against-0 contrast has odds of about 7.4 — a strong preference that is
 * still not a certainty, which is right for a construct where roughly one pick
 * in ten is careless.
 */
const VALUE_THETA = 1.0;

/**
 * Response-style offsets, marginalised away.
 *
 * ±1.5 in 0.25 steps: the full distance from the centre of a four-point scale
 * to either end. The career model records that a narrower span could not absorb
 * a reader who clicks the top answer down the whole deck, and that halving the
 * step below 0.25 buys nothing.
 *
 * **Two grids, not one**, and that is the change from the parent. Acquiescence
 * on interest items ("how readily do I say that's me") and calibration on
 * ability self-ratings ("a modest student rates everything low") are different
 * constructs that happen to share a shape. Forcing them through one offset
 * makes the model trade one against the other and be wrong about both — a
 * modest but enthusiastic reader would be fitted at a compromise that fits
 * neither channel. The cost is 13 × 13 cells per major, which is nothing.
 */
const ELEVATIONS = [
  -1.5, -1.25, -1.0, -0.75, -0.5, -0.25, 0.0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5,
] as const;

/**
 * The interest elevation is flat; the subject elevation is not.
 *
 * With only nine subject items to pin thirteen offsets, a flat prior leaves
 * real weight on the extremes, and the model starts explaining "low on
 * everything except biology" as a low-elevation reader rather than as a shape —
 * which is exactly the signal the channel exists to carry. A 0.75-SD prior is
 * still wide enough to absorb a reader who rates every subject at the floor
 * (they sit at −1.5, which keeps weight e^−2 ≈ 0.14, not zero) and narrow
 * enough to stop the tail flattening the channel.
 */
const SUBJECT_ELEVATION_SD = 0.75;

/* ── The corpus, as numbers ────────────────────────────────────────────── */

export const MAJOR_IDS: readonly string[] = MAJORS.map((m) => m.id);
export const FACET_IDS: readonly FacetId[] = FACETS.map((f) => f.id);
export const SUBJECT_IDS: readonly Subject[] = Object.keys(SUBJECT_LABEL) as Subject[];

const BY_ID = new Map(MAJORS.map((m) => [m.id, m]));

/**
 * The three value cards: four of the six on each, every value appearing twice.
 *
 * A balanced incomplete block, and **forced choice rather than six ratings**.
 * That is how Theory-of-Work-Adjustment instruments are actually administered —
 * the Minnesota Importance Questionnaire is paired comparisons — precisely
 * because asking how *important* something is gets swamped by a "well,
 * everything matters" response style. Forcing a pick makes the channel
 * ipsative, which is also why it needs no elevation parameter of its own: a
 * conditional logit is shift-invariant within its choice set.
 *
 * The three blocks overlap in balanced pairs (A∩B, A∩C, B∩C are disjoint), so
 * no two values are compared twice while another pair is never compared.
 */
export const VALUE_BLOCKS: readonly (readonly WorkValue[])[] = [
  ["achievement", "independence", "recognition", "relationships"],
  ["achievement", "recognition", "support", "conditions"],
  ["independence", "relationships", "support", "conditions"],
] as const;

/** What a major predicts a reader would answer to each interest item, 0–3. */
function interestTarget(major: Major): number[] {
  const code = profileOf(major.code);
  const leans = MAJOR_FACETS[major.id] ?? {};
  const out = new Array<number>(FACET_IDS.length).fill(0);

  for (const type of TYPES) {
    const of = FACETS.filter((f) => f.type === type);
    const mean = of.reduce((sum, f) => sum + (leans[f.id] ?? 0), 0) / of.length;
    const level = levelOf(code[type]);
    for (const facet of of) {
      const lean = (leans[facet.id] ?? 0) - mean;
      out[FACET_IDS.indexOf(facet.id)] = Math.max(
        0,
        Math.min(3, level + FACET_GAIN * lean),
      );
    }
  }
  return out;
}

/** What a major predicts for each school subject, 0–3. */
function subjectTarget(major: Major): number[] {
  return SUBJECT_IDS.map((s) => (major.subjects.includes(s) ? SUBJECT_IN : SUBJECT_OUT));
}

/** A major's weight on each work value, 0–2. */
function valueTarget(major: Major): number[] {
  const v = MAJOR_VALUES[major.id] ?? {};
  return WORK_VALUES.map((w) => v[w] ?? 0);
}

export const INTEREST_TARGETS: number[][] = MAJORS.map(interestTarget);
export const SUBJECT_TARGETS: number[][] = MAJORS.map(subjectTarget);
export const VALUE_TARGETS: number[][] = MAJORS.map(valueTarget);

/**
 * Everything the model knows about a major, as one vector.
 *
 * Used by the distinctness check and by the result page's "these two are the
 * same finding twice" dedupe. It has to be the *same* view the scorer has —
 * comparing majors on their Holland codes alone is what made 59 of 85 plates
 * indistinguishable in the first place.
 */
export function majorShape(id: string): number[] {
  const at = MAJOR_IDS.indexOf(id);
  if (at < 0) return [];
  return [...INTEREST_TARGETS[at], ...SUBJECT_TARGETS[at], ...VALUE_TARGETS[at]];
}

/* ── Likelihood tables ─────────────────────────────────────────────────── */

/** A discretised normal over the four buttons, normalised to sum to one. */
function discretise(mu: number, sd: number): number[] {
  const raw = LEVELS.map((level) => Math.exp(-((level - mu) ** 2) / (2 * sd * sd)));
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((p) => p / total);
}

function rated(targets: number[][], sd: number): number[][][][] {
  return targets.map((row) =>
    ELEVATIONS.map((e) => row.map((t) => discretise(t + e, sd))),
  );
}

/** `P(answer | major, elevation, item)` for each rated channel. */
const INTEREST_L = rated(INTEREST_TARGETS, INTEREST_SD);
const SUBJECT_L = rated(SUBJECT_TARGETS, SUBJECT_SD);

/** `P(pick | major, block)` — a conditional logit over the four presented. */
const VALUE_L: number[][][] = VALUE_TARGETS.map((weights) =>
  VALUE_BLOCKS.map((block) => {
    const raw = block.map((v) => Math.exp(VALUE_THETA * weights[WORK_VALUES.indexOf(v)]));
    const total = raw.reduce((a, b) => a + b, 0);
    return raw.map((p) => p / total);
  }),
);

const INTEREST_PRIOR = ELEVATIONS.map(() => 1 / ELEVATIONS.length);
const SUBJECT_PRIOR = (() => {
  const raw = ELEVATIONS.map((e) =>
    Math.exp(-(e * e) / (2 * SUBJECT_ELEVATION_SD * SUBJECT_ELEVATION_SD)),
  );
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((p) => p / total);
})();

/* ── Channel weights ───────────────────────────────────────────────────── */

/**
 * Mean per-item prior-predictive mutual information, in nats.
 *
 * `H(Σ_m π(m)·P(·|m)) − Σ_m π(m)·H(P(·|m))` averaged over the channel's items —
 * how much an item of this kind tells you about the major, before any answer is
 * given. This is what the budget below is spent against, and it is computed
 * from the bank rather than typed, so adding items to a channel cannot silently
 * re-weight it.
 */
function meanInformation(
  likelihood: number[][][][] | number[][][],
  elevationPrior: number[] | null,
): number {
  const majors = likelihood.length;
  const items = elevationPrior
    ? (likelihood as number[][][][])[0][0].length
    : (likelihood as number[][][])[0].length;
  let total = 0;

  for (let i = 0; i < items; i++) {
    const mixed: number[] = [];
    let conditional = 0;

    for (let m = 0; m < majors; m++) {
      // Marginalise the elevation away first, so the per-major distribution is
      // the one the scorer will actually integrate over.
      const p: number[] = [];
      if (elevationPrior) {
        const table = (likelihood as number[][][][])[m];
        for (let e = 0; e < table.length; e++) {
          table[e][i].forEach((v, k) => {
            p[k] = (p[k] ?? 0) + elevationPrior[e] * v;
          });
        }
      } else {
        (likelihood as number[][][])[m][i].forEach((v, k) => {
          p[k] = v;
        });
      }
      p.forEach((v, k) => {
        mixed[k] = (mixed[k] ?? 0) + v / majors;
      });
      conditional += entropy(p) / majors;
    }
    total += entropy(mixed) - conditional;
  }
  return total / items;
}

function entropy(p: readonly number[]): number {
  let h = 0;
  for (const v of p) if (v > 0) h -= v * Math.log(v);
  return h;
}

/**
 * The nats each channel is allowed to contribute on a random reader.
 *
 * `β_I` sets the scale and the other two are read against it. `β_S` is the
 * design-effect figure from the header — the subject channel carries about 22%
 * of the independent information its nine items appear to, because seven of
 * them have an interest twin. `β_V` is larger than that despite having only
 * three items, because work values are a genuinely separate construct (TWA and
 * Holland measures correlate around .2–.3), so nothing is being counted twice.
 *
 * These are the numbers `scripts/majors/tune-weights.ts` searches. Only their
 * ratios move the ranking.
 */
const BETA_INTEREST = 10;
const BETA_SUBJECT = 2.2;
const BETA_VALUE = 2.5;

const W_INTEREST = BETA_INTEREST / (FACET_IDS.length * meanInformation(INTEREST_L, INTEREST_PRIOR));
const W_SUBJECT = BETA_SUBJECT / (SUBJECT_IDS.length * meanInformation(SUBJECT_L, SUBJECT_PRIOR));
const W_VALUE = BETA_VALUE / (VALUE_BLOCKS.length * meanInformation(VALUE_L, null));

/**
 * The common scale on all three channels — calibration, not ranking.
 *
 * The budgets above sum to 14.7 nats of expected discrimination, against a
 * prior entropy of only `log 85 = 4.44` nats. That is not a contradiction in
 * the arithmetic — per-item mutual information is computed independently and
 * summing it double-counts everything the items share — but it *is* a
 * catastrophe for the printed number: unscaled, the model reports a mean top-1
 * posterior of 0.989 to readers it gets right 81% of the time, and 0.649 to
 * readers it gets right 16% of the time.
 *
 * Scaling all three weights together is a monotone transform of every major's
 * log-likelihood, so it moves the *confidence* without moving the ranking —
 * which is exactly the knob calibration needs and the reason the β ratios above
 * could be chosen without reference to it. Measured by minimising the mean
 * reliability-diagram gap over the deciles; see `quiz-recovery.test.ts`, which
 * asserts the calibration this buys rather than trusting it.
 */
const TEMPERING = 0.3;

export const CHANNEL_WEIGHTS = {
  interest: W_INTEREST,
  subject: W_SUBJECT,
  value: W_VALUE,
} as const;

/* ── The posterior ─────────────────────────────────────────────────────── */

/**
 * A deck mid-answer. `null` where an item has not been dealt with — skipped
 * rather than defaulted, so a half-finished quiz is scored on what the reader
 * actually said and the compass can read it while the deck is still running.
 */
export interface MajorAnswers {
  /** One per `FACET_IDS`, 0–3. */
  interest: ReadonlyArray<number | null>;
  /** One per `SUBJECT_IDS`, 0–3. */
  subject: ReadonlyArray<number | null>;
  /** One per `VALUE_BLOCKS`: the index *within that block* that was picked. */
  value: ReadonlyArray<number | null>;
}

export function emptyAnswers(): MajorAnswers {
  return {
    interest: FACET_IDS.map(() => null),
    subject: SUBJECT_IDS.map(() => null),
    value: VALUE_BLOCKS.map(() => null),
  };
}

export interface MajorPosterior {
  id: string;
  /** `P(this major | answers)` over whatever survived the filters. Ranks. */
  p: number;
  /**
   * Goodness of fit per item, ignoring the competition.
   *
   * The same distinction the career model draws, and for the same reason: `p`
   * answers "is this the single best of 85", which is the right question for
   * ranking and a cruel one to print — the sixth plate is a real suggestion
   * whose honest posterior is under a percent. `fit` answers "do these answers
   * look like someone who belongs here", which is what a reader reads a match
   * figure as. Both are monotone in the same likelihood, so a card can rank on
   * one and print the other without contradicting itself.
   */
  fit: number;
}

function isAnswered(v: number | null | undefined, options: number): v is number {
  return v !== null && v !== undefined && Number.isInteger(v) && v >= 0 && v < options;
}

/**
 * `P(major | answers)`, best first.
 *
 * A flat prior over whatever `allowed` admits, because a catalogue is not a
 * population and this quiz has no business assuming a reader is likelier to be
 * a doctor than a forester. Both elevation grids are summed out before anything
 * is returned.
 *
 * `allowed` is the Gottfredson filter — a major the reader cannot fund or reach
 * is *removed*, not penalised — so `p` is a probability over the majors that
 * are actually on offer. Pass `null` to rank the whole corpus, which is what
 * the compromise ladder needs.
 */
/**
 * The normalised joint over `(major, interest elevation, subject elevation)`.
 *
 * Exported because the adaptive deck needs the *distribution*, not the ranking:
 * choosing the next card means asking what each candidate answer would do to
 * this, and that cannot be done from a sorted list of probabilities.
 *
 * `live` is the index into `MAJOR_IDS` of each surviving major, so a caller can
 * name what it is holding; `w` is `live.length × grid × grid` weights summing
 * to one.
 */
export interface Joint {
  live: number[];
  w: Float64Array;
  grid: number;
  /** How many items have been answered — what `fit` divides by. */
  asked: number;
}

export function buildJoint(
  answers: MajorAnswers,
  allowed: ReadonlySet<string> | null = null,
  scale = TEMPERING,
): Joint {
  const { live, log, asked } = logJoint(answers, allowed, scale);
  const grid = ELEVATIONS.length;
  let max = -Infinity;
  for (const v of log) if (v > max) max = v;
  const w = new Float64Array(log.length);
  let total = 0;
  for (let i = 0; i < log.length; i++) {
    w[i] = Math.exp(log[i] - max);
    total += w[i];
  }
  if (total > 0) for (let i = 0; i < w.length; i++) w[i] /= total;
  return { live, w, grid, asked };
}

/** The per-major marginal of a joint. */
export function marginalOf(joint: Joint): Float64Array {
  const cells = joint.grid * joint.grid;
  const out = new Float64Array(joint.live.length);
  for (let n = 0; n < joint.live.length; n++) {
    let sum = 0;
    for (let k = 0; k < cells; k++) sum += joint.w[n * cells + k];
    out[n] = sum;
  }
  return out;
}

export { INTEREST_L, SUBJECT_L, VALUE_L, ELEVATIONS };

/** The weights the deck must apply too, or its entropy accounting is of a
 *  posterior the app never computes. */
export function scaledWeights(scale = TEMPERING) {
  return {
    interest: W_INTEREST * scale,
    subject: W_SUBJECT * scale,
    value: W_VALUE * scale,
  };
}

function logJoint(
  answers: MajorAnswers,
  allowed: ReadonlySet<string> | null,
  scale: number,
): { live: number[]; log: Float64Array; asked: number } {
  const wI = W_INTEREST * scale;
  const wS = W_SUBJECT * scale;
  const wV = W_VALUE * scale;
  const live = MAJOR_IDS.map((id, i) => i).filter(
    (i) => !allowed || allowed.has(MAJOR_IDS[i]),
  );
  // A filter that admits nothing is the compromise ladder's cue, not an error.
  if (live.length === 0) return { live, log: new Float64Array(0), asked: 0 };

  const grid = ELEVATIONS.length;
  // log space: 39 items over 85 majors underflows in the tail.
  const log = new Float64Array(live.length * grid * grid);

  // Seed every cell with the two elevation priors. The major prior is flat, so
  // it is a constant and drops out of the normalisation below.
  for (let n = 0; n < live.length; n++) {
    for (let ei = 0; ei < grid; ei++) {
      for (let es = 0; es < grid; es++) {
        log[(n * grid + ei) * grid + es] =
          Math.log(INTEREST_PRIOR[ei]) + Math.log(SUBJECT_PRIOR[es]);
      }
    }
  }

  let asked = 0;

  for (let item = 0; item < FACET_IDS.length; item++) {
    const a = answers.interest[item];
    if (!isAnswered(a, 4)) continue;
    asked++;
    for (let n = 0; n < live.length; n++) {
      const table = INTEREST_L[live[n]];
      for (let ei = 0; ei < grid; ei++) {
        const term = wI * Math.log(table[ei][item][a]);
        for (let es = 0; es < grid; es++) log[(n * grid + ei) * grid + es] += term;
      }
    }
  }

  for (let item = 0; item < SUBJECT_IDS.length; item++) {
    const a = answers.subject[item];
    if (!isAnswered(a, 4)) continue;
    asked++;
    for (let n = 0; n < live.length; n++) {
      const table = SUBJECT_L[live[n]];
      for (let es = 0; es < grid; es++) {
        const term = wS * Math.log(table[es][item][a]);
        for (let ei = 0; ei < grid; ei++) log[(n * grid + ei) * grid + es] += term;
      }
    }
  }

  for (let block = 0; block < VALUE_BLOCKS.length; block++) {
    const a = answers.value[block];
    if (!isAnswered(a, VALUE_BLOCKS[block].length)) continue;
    asked++;
    for (let n = 0; n < live.length; n++) {
      const term = wV * Math.log(VALUE_L[live[n]][block][a]);
      for (let k = 0; k < grid * grid; k++) log[n * grid * grid + k] += term;
    }
  }

  return { live, log, asked };
}

/**
 * `P(major | answers)`, best first.
 *
 * A flat prior over whatever `allowed` admits, because a catalogue is not a
 * population and this quiz has no business assuming a reader is likelier to be
 * a doctor than a forester. Both elevation grids are summed out before anything
 * is returned.
 */
export function majorPosterior(
  answers: MajorAnswers,
  allowed: ReadonlySet<string> | null = null,
  scale = TEMPERING,
): MajorPosterior[] {
  const { live, log, asked } = logJoint(answers, allowed, scale);
  if (live.length === 0) return [];
  const grid = ELEVATIONS.length;

  let max = -Infinity;
  for (const v of log) if (v > max) max = v;

  const marginal = new Array<number>(live.length).fill(0);
  let total = 0;
  for (let n = 0; n < live.length; n++) {
    for (let k = 0; k < grid * grid; k++) {
      const w = Math.exp(log[n * grid * grid + k] - max);
      marginal[n] += w;
      total += w;
    }
  }

  return live
    .map((major, n) => {
      const like = marginal[n] / (grid * grid);
      const logLike = Math.log(like) + max;
      return {
        id: MAJOR_IDS[major],
        p: total > 0 ? marginal[n] / total : 1 / live.length,
        fit: asked > 0 ? Math.exp(logLike / asked) : 0,
      };
    })
    .sort((a, b) => b.p - a.p || MAJOR_IDS.indexOf(a.id) - MAJOR_IDS.indexOf(b.id));
}

/** The major behind an id, for callers that already hold a posterior row. */
export function majorOf(id: string): Major | undefined {
  return BY_ID.get(id);
}
