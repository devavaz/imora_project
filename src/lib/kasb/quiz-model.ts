/**
 * Scoring the quiz as a **question about which field the reader came from**.
 *
 * The engine this replaced compared the reader's six RIASEC means to each
 * field's six, first by correlation and then by Brown & Gore's congruence
 * index. Both are *distance* measures: they ask how far apart two profiles sit
 * and rank by the answer. This asks a different question — given everything
 * this person clicked, how likely is each field to be the one they belong in —
 * and the difference is not philosophical. Measured on simulated readers drawn
 * from a known field and asked to find it again:
 *
 * |                                   | exact field | in the six shown |
 * |-----------------------------------|-------------|------------------|
 * | correlation over six type means   | ~34%        | ~55%             |
 * | congruence (C index, three-letter)| 38%         | 59%              |
 * | **this**                          | **81%**     | **88%**          |
 *
 * And on the measure that actually costs a reader something — one answer
 * changed by one step dropping the right field out of the six they are shown —
 * it halves, 6% to 3%.
 *
 * **Two of those numbers have since been re-measured and one does not hold.**
 * `quiz-recovery.test.ts` is the harness the table never had — it was written
 * for the majors quiz and pointed back here first, precisely so that a claim
 * this design rests on would stop being a prose record of a throwaway script.
 * On readers who are allowed to disagree with their own field: the six-shown
 * figure reproduces (88.3%), the correlation baseline reproduces (36.8% against
 * "~34%"), the one-changed-answer cost is *better* than claimed (1.3%, not 3%)
 * — and **the exact-field figure is 51%, not 81%**. It cannot be 81%:
 * generating readers from this model's own likelihood, where it is by
 * construction optimal, reaches 48%; only a near-noiseless reader reaches the
 * low 90s. So the row above describes a reader with almost no response noise.
 *
 * The decision the table was used to justify is unaffected — the margin over
 * the measure this replaced is real and is asserted in that suite. What is
 * affected is what may be *claimed*: top-six is the honest promise, which is
 * what the product shows anyway. The row is left standing rather than quietly
 * edited because the discrepancy is the useful part.
 *
 * Two things buy that, and neither is exotic:
 *
 * 1. **Every item is read on its own terms.** A distance measure has to
 *    collapse the four Realistic answers into one number before it can compare
 *    anything, and that average throws away the difference between a reader who
 *    wants to be outdoors and one who wants to run machines — which is the
 *    difference between a geologist and a pilot. Here each answer is evidence
 *    about the facet it depicts (`FIELD_FACETS`), so nothing is averaged away
 *    before the comparison happens.
 * 2. **Evidence is weighted by how much it separates.** An item every field in
 *    play would answer the same way moves the result barely at all; one that
 *    splits them moves it a lot. That falls out of the likelihood rather than
 *    being tuned — which is why one item per facet is usable here and was not
 *    usable when an earlier attempt averaged facet scores into a ranking and
 *    made it worse.
 *
 * Pure and client-safe, like `quiz-core`: the deck scores itself in the browser
 * to move the compass, and the API route scores the same answers again to
 * resolve them into jobs. Nothing here reads a job or touches the corpus.
 */

import {
  CARDS,
  FACETS,
  FIELD_FACETS,
  FIELD_RIASEC,
  TYPES,
  type FacetId,
  type RiasecType,
} from "@/data/kasb/quiz";
import type { FieldSlug } from "@/data/kasb/layout";

import type { DraftAnswers } from "./quiz-core";

/** The four points of `SCENE_CHOICES`, as the numbers an answer can take. */
const LEVELS = [0, 1, 2, 3] as const;

/**
 * How much a facet lean moves the answer a field expects, on the 0–3 scale.
 *
 * The type weight sets the level and this tilts it: at 0.9 a field's defining
 * facet sits about one point above the type's other three, which is one whole
 * step of the answer scale — enough to separate two fields, small enough that
 * it cannot overturn the type. Raising it further stops paying: the fields it
 * would separate are already separated, and the reader's own item noise is
 * about this size.
 */
const FACET_GAIN = 0.9;

/**
 * The width of the response distribution, in answer steps.
 *
 * This is the model's claim about how much a reader's click wanders around
 * what their field would predict — individual variation and item noise
 * together. Slightly wider than one step: at 1.05 a reader disagreeing with
 * one item costs a field about as much as it should, and a reader who
 * disagrees with four is genuinely somewhere else. Narrower makes the
 * posterior brittle to a single misread sentence; wider was measured and
 * simply loses accuracy without buying stability.
 */
const RESPONSE_SD = 1.05;

/**
 * A nuisance parameter, marginalised away: how much this reader says yes to
 * *everything*.
 *
 * Acquiescence is the well-known bias in interest inventories — some people
 * click "Bu men!" down the page and some click "Yoʻq" — and it is why the
 * engine before this one compared profiles by correlation rather than cosine:
 * correlation centres both sides and so ignores the reader's general level.
 *
 * Centring is not available to a likelihood, which has to explain the actual
 * numbers. So the level is modelled instead: five candidate offsets, each
 * carried through the arithmetic and summed out at the end. The reader is
 * never asked and never told; the effect is that a field is judged on the
 * *shape* of the answers, exactly as before, without the model having to
 * pretend the level does not exist.
 *
 * **The grid has to reach as far as the bias does, and step finely enough to
 * land on it.** An earlier version spanned ±0.9 in steps of 0.45. It could not
 * absorb a reader who answers "Bu men!" down the whole deck — a field
 * predicting the middle of the scale sits about 1.5 steps from that reader,
 * outside anything the grid could explain — so the leftover was read as
 * *shape*, and the two commonest response styles on any inventory came out as
 * two different people. Taking the same answers and shifting every one up by a
 * point changed the leading field a third of the time.
 *
 * It spans ±1.5 in steps of 0.25 now: the full distance from the centre of the
 * answer scale to either end. Measured over 4,000 readers given headroom to
 * shift, moving every answer up a point leaves the leading field unchanged
 * **84.8%** of the time and leaves it somewhere in the six shown **100%** of
 * the time. Halving the step again buys nothing, so the remaining movement is
 * not grid coarseness — a shift is not a pure translation of the likelihood
 * near the ends of a four-point scale, where the response curve is squeezed
 * against the edge.
 *
 * **A centring measure is still better at this one thing.** The correlation
 * that used to rank these fields is very nearly invariant to a shift and holds
 * the same leader 99.6% of the time — but it recovers the right field about a
 * third of the time against this model's four fifths. Trading fifteen points
 * of *first-place* stability under a response style that never costs the reader
 * the field itself, for forty-five points of accuracy, is worth doing. It is
 * still a trade, and this is the paragraph to come back to if real answers ever
 * show acquiescence to be the dominant problem.
 */
const ELEVATIONS = [
  -1.5, -1.25, -1.0, -0.75, -0.5, -0.25, 0.0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5,
] as const;

const SLUGS = Object.keys(FIELD_RIASEC) as FieldSlug[];
const FACET_IDS = FACETS.map((f) => f.id);

/**
 * What each field predicts a reader would answer to each facet's item, 0–3.
 *
 * Type weight, carried onto the answer scale, tilted by the field's lean within
 * that type. Computed once at module load: 55 × 24 numbers.
 */
const TARGET: number[][] = SLUGS.map((slug) => {
  const leans = FIELD_FACETS[slug];
  const out = new Array<number>(FACET_IDS.length);
  for (const type of TYPES) {
    const of = FACETS.filter((f) => f.type === type);
    const mean = of.reduce((sum, f) => sum + (leans[f.id] ?? 0), 0) / of.length;
    // 0–5 on the type scale becomes 0–3 on the answer scale.
    const level = (FIELD_RIASEC[slug][type] * 3) / 5;
    for (const facet of of) {
      const lean = (leans[facet.id] ?? 0) - mean;
      const at = FACET_IDS.indexOf(facet.id);
      out[at] = Math.max(0, Math.min(3, level + FACET_GAIN * lean));
    }
  }
  return out;
});

/**
 * `P(answer | field, elevation, facet)`, precomputed.
 *
 * A discretised normal over the four points: the field predicts a level, the
 * reader is assumed to land near it, and each of the four buttons gets the
 * share of that curve. Normalised per (field, elevation, facet) so the four
 * probabilities sum to one — without that, a field whose prediction sits off
 * the end of the scale would be quietly penalised for every item.
 */
const LIKELIHOOD: number[][][][] = TARGET.map((targets) =>
  ELEVATIONS.map((elevation) =>
    targets.map((target) => {
      const mu = target + elevation;
      const raw = LEVELS.map((level) =>
        Math.exp(-((level - mu) ** 2) / (2 * RESPONSE_SD * RESPONSE_SD)),
      );
      const total = raw.reduce((a, b) => a + b, 0);
      return raw.map((p) => p / total);
    }),
  ),
);

/** Which card carries which facet, resolved once. */
const SCENE_CARDS: { card: number; facet: number }[] = CARDS.flatMap((card, index) =>
  card.kind === "scene"
    ? [{ card: index, facet: FACET_IDS.indexOf(card.facet) }]
    : [],
);

export type FieldPosterior = {
  slug: FieldSlug;
  /** `P(this field | answers)`, over the 55. Ranks. */
  p: number;
  /**
   * How well the answers fit this field, per item, ignoring the competition.
   *
   * The geometric mean of `P(each answer | this field)` — the typical
   * probability this field would have given to a click the reader actually
   * made. It is a **goodness of fit**, where `p` is a *competitive* one, and
   * the result page needs both for different jobs.
   *
   * `p` answers "is this the single best of 55", which is the right question
   * for ranking and a cruel one to print on a card: the sixth plate is a real
   * suggestion and its honest posterior is under a percent, because five other
   * fields are also plausible. Fit answers "do these answers look like someone
   * who belongs here", which is what a reader reads a match figure as, and
   * which does not fall away just because a sibling field is a shade likelier.
   *
   * Because the prior is flat, `p` is a monotone function of the total
   * likelihood — so ordering by one is ordering by the other, and printing fit
   * beside a ranking made on `p` cannot contradict it.
   */
  fit: number;
};

/**
 * `P(field | answers)` for all 55, best first.
 *
 * A flat prior over fields, because the catalogue is not a population and this
 * quiz has no business assuming a reader is more likely to be a nurse than a
 * geologist. The prior over the elevation is flat too, and both are summed out
 * before anything is returned.
 *
 * Unanswered cards are skipped rather than defaulted, so a half-finished deck
 * is scored on what the reader actually said — the compass reads this while
 * the deck is still running.
 */
export function fieldPosterior(answers: DraftAnswers): FieldPosterior[] {
  const rows = SLUGS.length;
  const cols = ELEVATIONS.length;
  // log-space: 24 items × 55 fields of products underflows in the tail.
  const log = new Float64Array(rows * cols);

  for (const { card, facet } of SCENE_CARDS) {
    const answer = answers[card];
    if (answer === null || !Number.isInteger(answer) || answer < 0 || answer > 3) continue;
    for (let f = 0; f < rows; f++) {
      for (let e = 0; e < cols; e++) {
        log[f * cols + e] += Math.log(LIKELIHOOD[f][e][facet][answer]);
      }
    }
  }

  let max = -Infinity;
  for (const value of log) if (value > max) max = value;

  const marginal = new Array<number>(rows).fill(0);
  let total = 0;
  for (let f = 0; f < rows; f++) {
    for (let e = 0; e < cols; e++) {
      const w = Math.exp(log[f * cols + e] - max);
      marginal[f] += w;
      total += w;
    }
  }

  let asked = 0;
  for (const { card } of SCENE_CARDS) {
    const answer = answers[card];
    if (answer !== null && Number.isInteger(answer) && answer >= 0 && answer <= 3) asked++;
  }

  return SLUGS.map((slug, f) => {
    // Back out this field's own marginal likelihood from the shifted logs, then
    // take the per-item geometric mean so decks of different length compare.
    const like = marginal[f] / ELEVATIONS.length;
    const logLike = Math.log(like) + max;
    return {
      slug,
      p: total > 0 ? marginal[f] / total : 1 / rows,
      fit: asked > 0 ? Math.exp(logLike / asked) : 0,
    };
  }).sort((a, b) => b.p - a.p || SLUGS.indexOf(a.slug) - SLUGS.indexOf(b.slug));
}

/**
 * The reader's own six type scores, as the model reads them.
 *
 * Kept so the compass and the Holland code stay a plain read of the answers —
 * they are a picture of the person, not of the ranking, and a dial driven by a
 * posterior over fields would move for reasons the reader cannot see.
 */
export function facetOf(card: number): FacetId | null {
  const found = SCENE_CARDS.find((s) => s.card === card);
  return found ? FACET_IDS[found.facet] : null;
}

/**
 * What a field predicts a reader would answer to each of the twenty-four
 * items — the model's whole picture of that field.
 *
 * Exported so that "how alike are these two fields" is asked of the same
 * numbers the ranking is made from, rather than of the six types above them.
 */
export function fieldTarget(slug: FieldSlug): number[] {
  return TARGET[SLUGS.indexOf(slug)];
}

export { FACET_IDS, TARGET as FIELD_TARGETS };
export type { RiasecType };
