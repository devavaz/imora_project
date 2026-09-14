/**
 * Which card to deal next — greedy maximum expected information.
 *
 * The deck picks the item that would most reduce the posterior's entropy over
 * the majors still in play. Standard computerised-adaptive-testing practice,
 * and the right criterion here because the deck's job is to collapse an 85-way
 * ambiguity rather than to estimate a trait on a continuum.
 *
 * What it buys is a shorter deck for the same answer: a reader whose first six
 * cards already point hard at one corner of the map is not asked the eighteen
 * questions that would only confirm it, and a reader sitting between two
 * lookalikes is asked exactly the items that separate them.
 *
 * ## The cost trick, which is worth not rediscovering
 *
 * The joint is `85 × 13 × 13`. Scoring every candidate answer against every
 * cell would be 169 multiplies per major per answer. But **an interest item's
 * likelihood does not depend on the subject elevation** and vice versa — so
 * marginalising the irrelevant grid away *once per step* makes the elevation
 * factor 13 rather than 169. That is the difference between a step costing
 * ~115k flops and ~1.5M, and the whole thing runs while the reader is still
 * reading the previous card.
 *
 * ## Three things that would go wrong without care
 *
 * **Everyone would get the same deck.** Greedy selection from a flat prior is
 * deterministic, so card seven would be identical for every reader on earth.
 * Three layers stop that: a fixed non-adaptive warm-up (which is also the fix
 * for the second problem), *randomesque* selection in the tail — take the best
 * three by information and sample among them — and channel quotas.
 *
 * **The early picks would be noise.** When the posterior is diffuse the
 * information gains are nearly equal, and the argmax is then decided by jitter
 * in the authored profiles rather than by real discrimination. So selection
 * runs against a flattened posterior for the first few adaptive steps, and the
 * six warm-up items are fixed — one per Holland type, so the profile's shape is
 * roughly known before any greedy decision is made.
 *
 * **The reader would notice.** Left alone, greedy selection front-loads
 * whichever channel happens to be most discriminating, and a reader would
 * answer nine school-subject questions in a row and conclude this is an exam.
 * The quotas are a hard filter applied *before* information is compared, never
 * a term inside it, and no channel may run three cards deep.
 *
 * ## Nothing here is irreversible
 *
 * Every answered item stays in the likelihood at full weight, so an early
 * misfit answer is *diluted* by later evidence rather than branching the deck
 * down a subtree it cannot leave. That is the reason a likelihood-driven
 * adaptive deck is safe where a decision tree is not, and it is the property to
 * protect if anyone ever tries to "optimise" this into one.
 */

import type { Rng } from "@/lib/quiz/rng";
import { FACETS } from "@/data/kasb/quiz";
import {
  ELEVATIONS,
  FACET_IDS,
  INTEREST_L,
  SUBJECT_IDS,
  SUBJECT_L,
  VALUE_L,
  VALUE_BLOCKS,
  buildJoint,
  marginalOf,
  scaledWeights,
  type MajorAnswers,
} from "./quiz-model";

export type Channel = "interest" | "subject" | "value";

export interface DeckItem {
  channel: Channel;
  /** Index within that channel's own array. */
  index: number;
}

/* ── The shape of a run ────────────────────────────────────────────────── */

/**
 * Six fixed interest items, one per Holland type, before anything adapts.
 *
 * The same argument the career deck's round-robin makes: a profile needs its
 * rough shape before any of it can be trusted. Here it does double duty as
 * exposure control — every reader answers the same opening six, so the *deck*
 * is recognisable even though no two runs are the same after it.
 */
export const WARMUP: readonly DeckItem[] = FACETS.filter(
  (f, i) => FACETS.findIndex((g) => g.type === f.type) === i,
).map((f) => ({ channel: "interest" as const, index: FACET_IDS.indexOf(f.id) }));

/** Below this the posterior is not a finding, however confident it looks. */
export const MIN_ITEMS = 12;
/**
 * And above this the deck stops whatever it still wants to know.
 *
 * Some readers genuinely sit between two majors that no item in the bank
 * separates. Asking them forty questions is the model refusing to admit that,
 * and it costs the completion rate rather than buying accuracy.
 */
export const MAX_ITEMS = 28;

/**
 * "There is nothing left worth asking", in nats.
 *
 * A gain threshold rather than an entropy floor, because it is scale-free with
 * respect to how many majors survived the constraints: a reader whose filters
 * left eight programmes in play has a much lower achievable entropy than one
 * with all eighty-five, and a fixed entropy target would over-ask the first and
 * under-ask the second.
 */
export const MIN_GAIN = 0.02;

/** Each channel must be heard from before the deck may stop. */
const QUOTA: Record<Channel, number> = { interest: 10, subject: 4, value: 2 };

/** Never three cards from one channel in a row. */
const MAX_RUN = 2;

/** Sample among the best few rather than always taking the argmax. */
const RANDOMESQUE = 3;

/** Adaptive steps over which the selection posterior comes up to full sharpness. */
const RAMP = 4;

/* ── Information ───────────────────────────────────────────────────────── */

function entropy(p: readonly number[] | Float64Array): number {
  let h = 0;
  for (const v of p) if (v > 0) h -= v * Math.log(v);
  return h;
}

/**
 * The selection posterior: the real one, flattened early.
 *
 * `α` ramps from a quarter to one over the first few adaptive steps. It affects
 * **selection only** — the posterior the reader is scored and shown on is never
 * flattened — so this can be tuned without touching what any card prints.
 */
function selectionWeights(marginal: Float64Array, step: number): Float64Array {
  const alpha = Math.min(1, (step + 1) / RAMP);
  const out = new Float64Array(marginal.length);
  let total = 0;
  for (let i = 0; i < marginal.length; i++) {
    out[i] = Math.pow(marginal[i], alpha);
    total += out[i];
  }
  if (total > 0) for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/**
 * Expected reduction in entropy from asking one item, in nats.
 *
 * `H(now) − Σ_answer P(answer) · H(after that answer)`. The tempering exponent
 * is applied here too: without it this would describe the information gain of a
 * posterior the app never actually computes.
 */
function infoGain(
  item: DeckItem,
  live: number[],
  w: Float64Array,
  grid: number,
  selection: Float64Array,
  weights: { interest: number; subject: number; value: number },
): number {
  const n = live.length;
  const cells = grid * grid;
  const before = entropy(selection);

  // Marginalise away the grid this channel does not use — the whole trick.
  const lanes = item.channel === "value" ? 1 : grid;
  const lane = new Float64Array(n * lanes);
  if (item.channel === "value") {
    for (let i = 0; i < n; i++) lane[i] = selection[i];
  } else {
    const outer = item.channel === "interest";
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let k = 0; k < cells; k++) sum += w[i * cells + k];
      const scale = sum > 0 ? selection[i] / sum : 0;
      for (let a = 0; a < grid; a++) {
        let acc = 0;
        for (let b = 0; b < grid; b++) {
          acc += w[i * cells + (outer ? a * grid + b : b * grid + a)];
        }
        lane[i * grid + a] = acc * scale;
      }
    }
  }

  const options =
    item.channel === "value" ? VALUE_BLOCKS[item.index].length : 4;
  const weight = weights[item.channel];
  const posterior = new Float64Array(n);
  let expected = 0;

  for (let a = 0; a < options; a++) {
    let mass = 0;
    for (let i = 0; i < n; i++) {
      const m = live[i];
      let acc = 0;
      if (item.channel === "value") {
        acc = lane[i] * Math.pow(VALUE_L[m][item.index][a], weight);
      } else {
        const table = item.channel === "interest" ? INTEREST_L[m] : SUBJECT_L[m];
        for (let e = 0; e < grid; e++) {
          acc += lane[i * grid + e] * Math.pow(table[e][item.index][a], weight);
        }
      }
      posterior[i] = acc;
      mass += acc;
    }
    if (mass <= 0) continue;
    for (let i = 0; i < n; i++) posterior[i] /= mass;
    expected += mass * entropy(posterior);
  }

  return before - expected;
}

/* ── Choosing ──────────────────────────────────────────────────────────── */

function answeredOf(answers: MajorAnswers): Record<Channel, number> {
  const count = (a: ReadonlyArray<number | null>) => a.filter((v) => v !== null).length;
  return {
    interest: count(answers.interest),
    subject: count(answers.subject),
    value: count(answers.value),
  };
}

export function totalAnswered(answers: MajorAnswers): number {
  const c = answeredOf(answers);
  return c.interest + c.subject + c.value;
}

function slotOf(answers: MajorAnswers, item: DeckItem): number | null {
  return answers[item.channel][item.index] ?? null;
}

/** Every item still unanswered, as candidates. */
function openItems(answers: MajorAnswers): DeckItem[] {
  const out: DeckItem[] = [];
  FACET_IDS.forEach((_, i) => {
    if (answers.interest[i] === null) out.push({ channel: "interest", index: i });
  });
  SUBJECT_IDS.forEach((_, i) => {
    if (answers.subject[i] === null) out.push({ channel: "subject", index: i });
  });
  VALUE_BLOCKS.forEach((_, i) => {
    if (answers.value[i] === null) out.push({ channel: "value", index: i });
  });
  return out;
}

export interface NextCard {
  item: DeckItem;
  /** What that card was expected to be worth, in nats. For diagnostics only. */
  gain: number;
}

/**
 * The next card, or `null` when the deck is finished.
 *
 * `history` is the channels already dealt, in order — the run-length guard
 * reads it. `rng` must be seeded from the answers so far, so that the deck is a
 * deterministic function of what the reader has said: that is what lets a
 * re-render avoid reshuffling the card under a finger, and what makes the
 * harness reproducible.
 */
export function nextCard(
  answers: MajorAnswers,
  allowed: ReadonlySet<string> | null,
  history: readonly Channel[],
  rng: Rng,
): NextCard | null {
  const asked = totalAnswered(answers);

  if (asked < WARMUP.length) {
    const item = WARMUP[asked];
    if (slotOf(answers, item) === null) return { item, gain: Number.POSITIVE_INFINITY };
  }
  if (asked >= MAX_ITEMS) return null;

  const open = openItems(answers);
  if (open.length === 0) return null;

  const counts = answeredOf(answers);
  const owed = (Object.keys(QUOTA) as Channel[]).filter((c) => counts[c] < QUOTA[c]);

  // A channel that has run MAX_RUN deep stands down, whatever it is worth.
  const tail = history.slice(-MAX_RUN);
  const blocked =
    tail.length === MAX_RUN && tail.every((c) => c === tail[0]) ? tail[0] : null;

  // Quotas filter *before* information is compared, so a channel cannot be
  // starved by another simply being more discriminating on this reader.
  let pool = open.filter((i) => i.channel !== blocked);
  if (owed.length > 0) {
    const owedPool = pool.filter((i) => owed.includes(i.channel));
    if (owedPool.length > 0) pool = owedPool;
  }
  if (pool.length === 0) pool = open;

  const joint = buildJoint(answers, allowed);
  if (joint.live.length <= 1) return null;
  const marginal = marginalOf(joint);
  const selection = selectionWeights(marginal, Math.max(0, asked - WARMUP.length));
  const weights = scaledWeights();

  const scored = pool
    .map((item) => ({
      item,
      gain: infoGain(item, joint.live, joint.w, joint.grid, selection, weights),
    }))
    .sort((a, b) => b.gain - a.gain);

  const best = scored[0];
  if (asked >= MIN_ITEMS && owed.length === 0 && best.gain < MIN_GAIN) return null;

  // Randomesque: the second and third best are typically within a few percent,
  // so sampling among them costs almost no information and stops every reader
  // being dealt the same seventh card.
  const top = scored.slice(0, RANDOMESQUE).filter((s) => s.gain > 0);
  if (top.length <= 1) return best;
  const total = top.reduce((sum, s) => sum + s.gain, 0);
  let r = rng() * total;
  for (const candidate of top) {
    r -= candidate.gain;
    if (r <= 0) return candidate;
  }
  return top[top.length - 1];
}

/**
 * Whether the reader may stop here and take the result they have.
 *
 * Offered, never forced — the same choice `canFinishEarly` makes on the career
 * deck. Top-six mass is the right statistic because six plates is what the page
 * promises: it is the question the reader would ask if they could see the
 * numbers.
 */
export function canFinish(answers: MajorAnswers, allowed: ReadonlySet<string> | null): boolean {
  if (totalAnswered(answers) < MIN_ITEMS) return false;
  const counts = answeredOf(answers);
  if ((Object.keys(QUOTA) as Channel[]).some((c) => counts[c] < QUOTA[c])) return false;
  const marginal = marginalOf(buildJoint(answers, allowed));
  const top = [...marginal].sort((a, b) => b - a).slice(0, 6);
  return top.reduce((a, b) => a + b, 0) >= 0.85;
}

/** 0–1, for the bar. Runs against `MAX_ITEMS` so it can only ever move forward. */
export function progressOf(answers: MajorAnswers): number {
  return Math.min(1, totalAnswered(answers) / MAX_ITEMS);
}

export { ELEVATIONS };
