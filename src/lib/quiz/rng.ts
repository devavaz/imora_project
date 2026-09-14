/**
 * Seeded randomness, for anything that must give the same answer twice.
 *
 * Two callers, and they need it for opposite reasons. The **simulator**
 * (`sim.ts`) needs determinism so a committed recovery floor means something:
 * a test whose number moves on its own is a test nobody can act on. The
 * **adaptive deck** needs it so that a reader's card order is a pure function
 * of the answers they have already given — which is what lets the URL code
 * stay short and lets a re-render never reshuffle the deck under a finger.
 *
 * `mulberry32` because it is nine lines, has no state beyond one uint32, and
 * passes the small-scale tests that matter here. Nothing in this file is
 * cryptographic and nothing should ever use it as though it were.
 */

/** A uniform `[0, 1)` generator. */
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a over a string, so a stream can be named rather than numbered. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * A generator named for what it is drawing.
 *
 * **Per-purpose streams, never one shared stream.** With a single stream every
 * measurement depends on how many draws the measurements before it made, so
 * inserting one `it` at the top of a suite silently changes every floor below
 * it — and a floor that moves when unrelated code is added is not a regression
 * detector, it is a chore. Naming the stream makes each measurement
 * independently reproducible and the suite reorderable.
 */
export function streamFor(name: string, seed = 0x5eed): Rng {
  return mulberry32(hash(name) ^ seed);
}

/** Standard normal, Box–Muller. */
export function normal(rng: Rng): number {
  // `1 - rng()` because Math.log(0) is -Infinity and mulberry32 can return 0.
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

/** A normal draw, resampled until it lands inside ±`limit`. */
export function truncatedNormal(rng: Rng, sd: number, limit: number): number {
  for (let i = 0; i < 16; i++) {
    const value = normal(rng) * sd;
    if (Math.abs(value) <= limit) return value;
  }
  return 0;
}

/** A uniform integer in `[0, n)`. */
export function pick(rng: Rng, n: number): number {
  return Math.min(n - 1, Math.floor(rng() * n));
}
