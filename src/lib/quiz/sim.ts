/**
 * A simulated reader — the thing that makes a recovery number checkable.
 *
 * ## Why this exists
 *
 * `lib/kasb/quiz-model.ts` states that its likelihood recovers the right field
 * 81% of the time against a correlation's 34%, that a one-step change to one
 * answer costs 3%, and that shifting every answer up a point leaves the leader
 * standing 84.8% of the time. Those are the numbers the whole design rests on
 * and **not one of them can be re-run**: they are prose records of throwaway
 * measurements. The nearest committed proxy rounds each field's own target to
 * build a *noiseless* ideal reader, which measures something easier and calls
 * it the same thing.
 *
 * So: a real response model, seeded, in a module rather than a test helper, so
 * both banks' suites draw readers the same way.
 *
 * ## It must not generate from the scorer
 *
 * This is the one rule that makes the exercise worth doing. If readers are
 * sampled from the same likelihood the scorer evaluates, then the scorer is by
 * construction optimal, every channel weight tunes to 1, and the harness
 * measures its own assumptions. Recovery would look excellent and would predict
 * nothing about a person.
 *
 * So the model here adds what the scorer does not represent:
 *
 * - **Person idiosyncrasy** (`facetSd`) — a reader is not their field. Two
 *   geologists disagree about whether they want to be outdoors, and the scorer
 *   can only see that as item noise.
 * - **A response style** (`elevationSd`) drawn per reader, which the scorer
 *   marginalises rather than knows.
 * - **Careless readers** (`carelessRate`) who answer uniformly. Their field is
 *   unrecoverable by anyone; they are in the sample so that a calibration
 *   claim has to survive them, rather than being measured on a population that
 *   does not exist.
 *
 * Every parameter is named and defaulted here rather than in a test, so that a
 * suite states which reader population it is claiming a floor over.
 */

import { normal, pick, truncatedNormal, type Rng } from "./rng";

/** The four points of a scene answer. */
const LEVELS = 4;

export interface ReaderOptions {
  /** Spread of the per-reader response style, in answer steps. */
  elevationSd?: number;
  /** How far the style may reach — the scale's own half-width. */
  elevationLimit?: number;
  /** Per-item, per-reader deviation from the option's own profile. */
  facetSd?: number;
  /** Ordinary item noise. */
  noiseSd?: number;
  /** Share of readers who answer uniformly at random. */
  carelessRate?: number;
}

const DEFAULTS: Required<ReaderOptions> = {
  elevationSd: 0.6,
  elevationLimit: 1.5,
  facetSd: 0.5,
  noiseSd: 0.8,
  carelessRate: 0.08,
};

export interface SimReader {
  /** One answer per target entry, on the 0…3 scale. */
  answers: number[];
  /** The response style this reader was drawn with. */
  elevation: number;
  /** True where the reader answered uniformly and is unrecoverable. */
  careless: boolean;
}

function clampLevel(value: number): number {
  return Math.max(0, Math.min(LEVELS - 1, Math.round(value)));
}

/**
 * Draw one reader who genuinely belongs to `target`.
 *
 * `target` is what that option predicts a reader would answer to each item, on
 * the same 0…3 scale the buttons carry — for kasb that is `fieldTarget(slug)`.
 */
export function drawReader(
  target: readonly number[],
  rng: Rng,
  options: ReaderOptions = {},
): SimReader {
  const o = { ...DEFAULTS, ...options };

  if (rng() < o.carelessRate) {
    return {
      answers: target.map(() => pick(rng, LEVELS)),
      elevation: 0,
      careless: true,
    };
  }

  const elevation = truncatedNormal(rng, o.elevationSd, o.elevationLimit);
  const answers = target.map((mu) =>
    clampLevel(mu + elevation + normal(rng) * o.facetSd + normal(rng) * o.noiseSd),
  );
  return { answers, elevation, careless: false };
}

/** Every answer moved by `step`, clamped — the response-style stress test. */
export function shift(answers: readonly number[], step: number): number[] {
  return answers.map((a) => clampLevel(a + step));
}

/** One answer moved by one step — the "what does a misread sentence cost" test. */
export function nudge(answers: readonly number[], at: number, step: number): number[] {
  const out = [...answers];
  out[at] = clampLevel(out[at] + step);
  return out;
}

/** Share of `runs` where `predicate` held. */
export function rateOf(runs: number, predicate: (i: number) => boolean): number {
  let hits = 0;
  for (let i = 0; i < runs; i++) if (predicate(i)) hits++;
  return hits / runs;
}

/**
 * The margin to leave under a measured rate before committing it as a floor.
 *
 * Three standard errors of a binomial proportion. The discipline this encodes:
 * run the harness, take the measured value, set the floor `3·SE` below it, and
 * record the measured number in the comment beside it. A floor set at the
 * measured value fails half the time for no reason; one set by taste tells the
 * next person nothing about how much room they have.
 */
export function margin(rate: number, n: number): number {
  return 3 * Math.sqrt(Math.max(rate * (1 - rate), 0.01) / n);
}
