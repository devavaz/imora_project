/**
 * Answers ⇄ a short URL code, for any quiz in the product.
 *
 * The answers *are* the result, so they are also the share link: a friend who
 * opens a forwarded code rebuilds the same page with no database row, no id to
 * expire and nothing stored about a person who has not signed up.
 *
 * ## Two packings, because the two decks have different shapes
 *
 * `packFixed` is the career quiz's: every reader answers the same cards in the
 * same order, so an answer's *position* identifies its question and three
 * two-bit answers ride in one character.
 *
 * `packSparse` is for an adaptive deck, where two readers answer different
 * subsets of the bank in different orders. It carries a **presence bitmap** and
 * then the answers **in bank order** — which is exact, and not merely
 * convenient, because the scorer is a bag-of-items likelihood: the posterior is
 * invariant to the order the items were asked in, so discarding the ask order
 * discards nothing the result depends on. What the code has to record is *which*
 * questions were answered and *how*, and that is the sufficient statistic.
 *
 * The rejected alternative was to encode in ask order and have the decoder
 * replay the selection algorithm to recover attribution. It costs zero bits and
 * it couples the codec to every constant that feeds selection — change a
 * stopping threshold or one authored weight, and every code already in the wild
 * silently decodes into answers attributed to *different questions*. That is the
 * one failure mode this scheme has (see `version` below) and replay would have
 * armed it on every tuning commit.
 *
 * ## The version is a property of the bank
 *
 * Bumped when a deck changes shape **or when an item changes meaning** — an old
 * code then reads as invalid instead of rebuilding a page from answers given to
 * different questions. Each bank owns its own version namespace, and because the
 * character is checked first, a code from one quiz can never decode as another's.
 */

export const ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";

const BITS_PER_CHAR = 6;

/** How many characters carry `n` answers at three to a character. */
function charsFor(n: number): number {
  return Math.ceil(n / 3);
}

/* ── Fixed decks ───────────────────────────────────────────────────────── */

export interface FixedSpec {
  /** One character. Distinct per bank, and checked before anything else. */
  version: string;
  /** Cards in the deck. */
  count: number;
  /** How many distinct values card `i` may take. */
  optionCount: (index: number) => number;
  /**
   * A single wide card whose answer is a bitmask rather than an option index,
   * carried in its own characters at the end.
   *
   * Every other card answers in two bits; widening the packer to the widest
   * card would cost every card four times the room for the benefit of one.
   */
  mask?: { at: number; bits: number; chars: number };
}

function fixedLength(spec: FixedSpec): number {
  return 1 + charsFor(spec.count) + (spec.mask?.chars ?? 0);
}

/** Whether a raw array could have come from this deck. */
export function isValidFor(raw: unknown, spec: FixedSpec): raw is readonly number[] {
  if (!Array.isArray(raw) || raw.length !== spec.count) return false;
  return raw.every(
    (v, i) => Number.isInteger(v) && v >= 0 && v < spec.optionCount(i),
  );
}

export function packFixed(answers: readonly number[], spec: FixedSpec): string {
  let out = spec.version;
  const groups = charsFor(spec.count);
  for (let g = 0; g < groups; g++) {
    const a = answers[g * 3] ?? 0;
    const b = answers[g * 3 + 1] ?? 0;
    const c = answers[g * 3 + 2] ?? 0;
    out += ALPHABET[(a & 3) * 16 + (b & 3) * 4 + (c & 3)];
  }
  if (spec.mask) {
    const mask = (answers[spec.mask.at] ?? 0) & ((1 << spec.mask.bits) - 1);
    for (let c = spec.mask.chars - 1; c >= 0; c--) {
      out += ALPHABET[(mask >> (c * BITS_PER_CHAR)) & 63];
    }
  }
  return out;
}

export function unpackFixed(
  code: string | null | undefined,
  spec: FixedSpec,
): readonly number[] | null {
  if (!code || code.length !== fixedLength(spec) || code[0] !== spec.version) return null;

  const groups = charsFor(spec.count);
  const out: number[] = [];
  for (let g = 0; g < groups; g++) {
    const n = ALPHABET.indexOf(code[g + 1]);
    if (n < 0) return null;
    out.push((n >> 4) & 3, (n >> 2) & 3, n & 3);
  }
  out.length = spec.count;

  if (spec.mask) {
    let mask = 0;
    for (let c = 0; c < spec.mask.chars; c++) {
      const n = ALPHABET.indexOf(code[1 + groups + c]);
      if (n < 0) return null;
      mask = (mask << BITS_PER_CHAR) | n;
    }
    // The mask's slot was written as 0 by the packing loop above, since two
    // bits cannot hold it. Its real value is the suffix.
    out[spec.mask.at] = mask;
  }

  return isValidFor(out, spec) ? out : null;
}

/* ── Adaptive decks ────────────────────────────────────────────────────── */

export interface SparseSpec {
  /** One character, distinct per bank. */
  version: string;
  /** Leading cards every reader answers, in order. Packed positionally. */
  fixed: number;
  /** Scored items behind them. The bitmap's width. */
  bank: number;
  /** How many distinct values item `i` may take, over `fixed + bank` indices. */
  optionCount: (index: number) => number;
}

/**
 * A deck mid-answer or finished: `null` where an item was never dealt.
 *
 * The leading `fixed` entries must all be present — they are the constraints,
 * and a deck that has not answered them has not started.
 */
export type SparseAnswers = ReadonlyArray<number | null>;

function bitmapChars(bank: number): number {
  return Math.ceil(bank / BITS_PER_CHAR);
}

export function packSparse(answers: SparseAnswers, spec: SparseSpec): string {
  let out = spec.version;

  const groups = charsFor(spec.fixed);
  for (let g = 0; g < groups; g++) {
    const a = answers[g * 3] ?? 0;
    const b = answers[g * 3 + 1] ?? 0;
    const c = answers[g * 3 + 2] ?? 0;
    out += ALPHABET[(a & 3) * 16 + (b & 3) * 4 + (c & 3)];
  }

  const answered: number[] = [];
  const chars = bitmapChars(spec.bank);
  for (let c = 0; c < chars; c++) {
    let bits = 0;
    for (let b = 0; b < BITS_PER_CHAR; b++) {
      const item = c * BITS_PER_CHAR + b;
      if (item >= spec.bank) break;
      const value = answers[spec.fixed + item];
      if (value === null || value === undefined) continue;
      bits |= 1 << b;
      answered.push(value);
    }
    out += ALPHABET[bits];
  }

  for (let g = 0; g < charsFor(answered.length); g++) {
    const a = answered[g * 3] ?? 0;
    const b = answered[g * 3 + 1] ?? 0;
    const c = answered[g * 3 + 2] ?? 0;
    out += ALPHABET[(a & 3) * 16 + (b & 3) * 4 + (c & 3)];
  }

  return out;
}

export function unpackSparse(
  code: string | null | undefined,
  spec: SparseSpec,
): SparseAnswers | null {
  const groups = charsFor(spec.fixed);
  const chars = bitmapChars(spec.bank);
  const head = 1 + groups + chars;
  if (!code || code.length < head || code[0] !== spec.version) return null;

  const out: (number | null)[] = new Array(spec.fixed + spec.bank).fill(null);

  for (let g = 0; g < groups; g++) {
    const n = ALPHABET.indexOf(code[g + 1]);
    if (n < 0) return null;
    const at = g * 3;
    if (at < spec.fixed) out[at] = (n >> 4) & 3;
    if (at + 1 < spec.fixed) out[at + 1] = (n >> 2) & 3;
    if (at + 2 < spec.fixed) out[at + 2] = n & 3;
  }

  const asked: number[] = [];
  for (let c = 0; c < chars; c++) {
    const bits = ALPHABET.indexOf(code[1 + groups + c]);
    if (bits < 0) return null;
    for (let b = 0; b < BITS_PER_CHAR; b++) {
      const item = c * BITS_PER_CHAR + b;
      if (item >= spec.bank) {
        // A bit set past the end of the bank is a code from another deck, or a
        // corrupted one. Either way it is not ours.
        if ((bits >> b) & 1) return null;
        continue;
      }
      if ((bits >> b) & 1) asked.push(spec.fixed + item);
    }
  }

  // Variable length, so it is *derived* from the bitmap rather than checked up
  // front: the popcount is what says how many answer characters must follow.
  if (code.length !== head + charsFor(asked.length)) return null;

  for (let g = 0; g < charsFor(asked.length); g++) {
    const n = ALPHABET.indexOf(code[head + g]);
    if (n < 0) return null;
    const trio = [(n >> 4) & 3, (n >> 2) & 3, n & 3];
    for (let k = 0; k < 3; k++) {
      const at = asked[g * 3 + k];
      if (at === undefined) break;
      out[at] = trio[k];
    }
  }

  for (let i = 0; i < out.length; i++) {
    const value = out[i];
    if (value === null) {
      // A constraint is never optional.
      if (i < spec.fixed) return null;
      continue;
    }
    if (!Number.isInteger(value) || value < 0 || value >= spec.optionCount(i)) return null;
  }

  return out;
}
