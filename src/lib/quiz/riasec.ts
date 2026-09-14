/**
 * The arithmetic over Holland's hexagon — pure, bank-agnostic, shared.
 *
 * Everything here takes a `RiasecProfile` or a plain vector and knows nothing
 * about *which* quiz produced it. That is the whole point: `lib/kasb/quiz-core.ts`
 * held this code and reached into `@/data/kasb/quiz` for `CARDS` while doing it,
 * which pinned the compass — a picture of a person — to one item bank.
 *
 * **The seam that mattered was `compassPoint`.** It used to take `DraftAnswers`
 * and walk `CARDS` to build the profile before plotting it, so a second quiz
 * could not draw the same dial without forking the file. It is split in two
 * here: each bank owns `riasecProfile(answers)`, because reading answers is a
 * property of the bank, and `compassPointOf(profile)` is pure and shared,
 * because plotting six numbers on a hexagon is not.
 *
 * Nothing in this directory may import from `src/data/kasb/**` or
 * `src/data/majors/**`. `rules.test.ts` enforces it.
 */

import { TYPES, type RiasecProfile, type RiasecType } from "@/data/quiz/riasec";

/* ── Vector helpers ────────────────────────────────────────────────────── */

/** A profile as the six numbers, in hexagon order. */
export function values(profile: RiasecProfile): number[] {
  return TYPES.map((t) => profile[t]);
}

export function mean(xs: readonly number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/**
 * Pearson correlation between two equal-length vectors.
 *
 * Returns 0 rather than NaN for a vector with no variance — a reader who gave
 * every type the same answer has expressed no direction, and the honest score
 * is "nothing to go on", not "undefined".
 */
export function correlateVectors(xs: readonly number[], ys: readonly number[]): number {
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i] - mx;
    const y = ys[i] - my;
    num += x * y;
    dx += x * x;
    dy += y * y;
  }
  const den = Math.sqrt(dx * dy);
  return den === 0 ? 0 : num / den;
}

/** The same, over the six types Holland's model is expressed in. */
export function correlate(a: RiasecProfile, b: RiasecProfile): number {
  return correlateVectors(values(a), values(b));
}

/** The types this reader leans toward, strongest first — their Holland code. */
export function hollandCode(profile: RiasecProfile, n = 3): RiasecType[] {
  return [...TYPES].sort((a, b) => profile[b] - profile[a]).slice(0, n);
}

/**
 * Whether the reader has expressed a direction at all.
 *
 * True for someone who answered every scene the same way, and for someone who
 * has answered none. A result page needs to know: six plates presented as
 * "closest to you" off a flat profile would be six plates presented as a
 * finding when they are alphabetical noise.
 */
export function isFlatProfile(profile: RiasecProfile): boolean {
  const xs = values(profile);
  return Math.max(...xs) - Math.min(...xs) < 0.25;
}

/* ── The compass ───────────────────────────────────────────────────────── */

/**
 * Where each type sits on the hexagon: 60° apart, in RIASEC order.
 *
 * This is Holland's own calculus — the order is the model, and it is why R
 * lands opposite S and I opposite E. Everything the dial draws comes from
 * these six angles, so the picture cannot disagree with the scoring.
 */
const ANGLE: Record<RiasecType, number> = Object.fromEntries(
  TYPES.map((t, i) => [t, (i * Math.PI) / 3]),
) as Record<RiasecType, number>;

/**
 * A type's place on the dial, in the −1…1 space the SVG draws in.
 *
 * The axes are **Prediger's (1982)**: People–Things across, Data–Ideas up. They
 * are not a second model bolted on — they are the standard two-dimensional
 * reduction of this same hexagon, and taking them straight off the angles is
 * what reproduces his mapping exactly: Social is pure People, Realistic pure
 * Things, Investigative a blend of Things and Ideas, Enterprising a blend of
 * People and Data, Conventional of Data and Things.
 */
export function typePoint(type: RiasecType): { x: number; y: number } {
  return { x: -Math.cos(ANGLE[type]), y: Math.sin(ANGLE[type]) };
}

export const TYPE_POINTS = TYPES.map((type) => ({ type, ...typePoint(type) }));

/** Nobody answers the extremes, so the dial would never leave its middle. */
const GAIN = 1.7;
/** The dot stays inside the face rather than sitting on the rim. */
const MAX_R = 0.92;

/**
 * Where this reader sits: x from Things (−1) to People (+1), y from Data (−1)
 * to Ideas (+1).
 *
 * The profile is **centred before it is plotted**, for the same reason a match
 * is a correlation: without it a reader who likes everything and one who likes
 * nothing both plot as a strong lean toward whichever types happen to sit where
 * the hexagon is densest. Centred, both land in the middle — which is what an
 * undifferentiated profile means.
 */
export function compassPointOf(profile: RiasecProfile): { x: number; y: number } {
  const centre = mean(values(profile));

  let x = 0;
  let y = 0;
  let weight = 0;
  for (const type of TYPES) {
    const w = profile[type] - centre;
    const at = typePoint(type);
    x += w * at.x;
    y += w * at.y;
    weight += Math.abs(w);
  }
  if (weight === 0) return { x: 0, y: 0 };

  x = (x / weight) * GAIN;
  y = (y / weight) * GAIN;
  const r = Math.hypot(x, y);
  if (r > MAX_R) {
    x = (x / r) * MAX_R;
    y = (y / r) * MAX_R;
  }
  return { x, y };
}

/* ── Progress ──────────────────────────────────────────────────────────── */

/** How many cards have been dealt with. */
export function answeredCount(answers: ReadonlyArray<number | null>): number {
  return answers.filter((v) => v !== null).length;
}
