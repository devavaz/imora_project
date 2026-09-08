/**
 * Scoring the career quiz — pure, so both halves and the tests share it.
 *
 * `intent-core.ts` is the precedent and the reason: the deck scores itself in
 * the browser to move the compass while the reader answers, and the API route
 * scores the same answers again to resolve them into jobs. Two copies of this
 * arithmetic would drift, and the drift would show as a result page that
 * disagrees with the compass the reader just watched.
 *
 * ## The method is the O*NET Interest Profiler's
 *
 * The U.S. Department of Labor's Interest Profiler scores a person by summing
 * their responses within each of Holland's six types, then compares that
 * profile to each occupation's published profile **by correlation** — on the
 * *shape* of the six scores rather than their level. Both halves of that
 * matter:
 *
 * - **Summing raw responses** (rather than the signed leans an earlier version
 *   used) is enough because the comparison centres both profiles anyway.
 * - **Correlation, not cosine.** Cosine does not centre, so it rewards
 *   magnitude: a reader who answers "Bu men!" to everything scores highly
 *   against every field, and a field carrying weight on all six types scores
 *   highly against every reader. Correlation removes both, which is why it can
 *   answer the only question worth asking — is this field pointing the way
 *   this person is pointing?
 *
 * Nothing here reads a job. Fields are ranked by interest; the constraints are
 * filters over jobs, and that half is `quiz-match.ts`, server-side, where the
 * corpus lives.
 */

import {
  AREAS,
  AREA_COUNT,
  CARDS,
  CARD_INDEX,
  EARLY_EXIT_AFTER,
  FIELD_RIASEC,
  TYPES,
  type RiasecProfile,
  type RiasecType,
} from "@/data/kasb/quiz";
import type { FieldSlug } from "@/data/kasb/layout";

// `quiz-model` takes only the `Answers` *type* back from here, so this reads as
// a cycle to a human and is none to the bundler — the type is erased.
import { fieldPosterior, fieldTarget } from "./quiz-model";

/**
 * One value per card, in card order. Scenes are 0–3, picks index `options`,
 * and the areas card is a bitmask over `AREAS` — see `areaMaskOf`.
 */
export type Answers = readonly number[];

/**
 * A deck mid-answer: `null` where the card has not been dealt with.
 *
 * Everything that scores takes this, so an unfinished deck is scored on what
 * the reader actually said. The compass used to be handed a *filled* deck —
 * every unanswered scene replaced by choice 1, on the reasoning that
 * "Unchamas" leans nothing. It leans nothing in a correlation, whose centring
 * hides it. It is a claim in a likelihood, and at card six it was twenty
 * invented answers against four real ones.
 */
export type DraftAnswers = ReadonlyArray<number | null>;

export const CARD_COUNT = CARDS.length;

/** How many distinct values a card's answer may take. */
function optionCount(index: number): number {
  const card = CARDS[index];
  if (card.kind === "scene") return 4;
  if (card.kind === "areas") return 1 << AREA_COUNT;
  return card.options.length;
}

/** Whether a raw array could have come from this deck. */
export function isValidAnswers(raw: unknown): raw is Answers {
  if (!Array.isArray(raw) || raw.length !== CARD_COUNT) return false;
  return raw.every((v, i) => Number.isInteger(v) && v >= 0 && v < optionCount(i));
}

/* ── The URL code ──────────────────────────────────────────────────────────
 *
 * The answers *are* the result, so they are also the share link: a friend who
 * opens a forwarded code rebuilds the same page with no database row, no id to
 * expire and nothing stored about a person who has not signed up. Three
 * answers pack into one character.
 */

const ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
/**
 * Bumped when the deck changes shape **or when an item changes meaning**; an
 * old code then reads as invalid.
 *
 * "4" was the item-bank rewrite and "5" is the basic-interest one: five scenes
 * were replaced outright so that every one of the twenty-four facets has an
 * item, and the rest changed meaning by being read as facets rather than as
 * four interchangeable readings of a type. The deck is the same twenty-eight
 * cards in the same order throughout, so an old code would decode without
 * complaint and rebuild a page from answers given to different questions —
 * the one failure mode this scheme has, and the reason the version is a
 * property of the *bank* rather than of the packing.
 */
const VERSION = "5";
const GROUPS = Math.ceil(CARD_COUNT / 3);
/**
 * The areas mask rides in its own two characters at the end, outside the
 * three-to-a-character packing.
 *
 * Every other card answers in two bits; this one answers in eight, and widening
 * the packer to the widest card would have cost every card four times the room
 * for the benefit of one. Two characters carry twelve bits, so the mask fits
 * with an area to spare.
 */
const MASK_CHARS = 2;
const CODE_LENGTH = 1 + GROUPS + MASK_CHARS;

export function encodeAnswers(answers: Answers): string {
  let out = VERSION;
  for (let g = 0; g < GROUPS; g++) {
    const a = answers[g * 3] ?? 0;
    const b = answers[g * 3 + 1] ?? 0;
    const c = answers[g * 3 + 2] ?? 0;
    out += ALPHABET[(a & 3) * 16 + (b & 3) * 4 + (c & 3)];
  }
  const mask = (answers[CARD_INDEX.areas] ?? 0) & ((1 << AREA_COUNT) - 1);
  return out + ALPHABET[(mask >> 6) & 63] + ALPHABET[mask & 63];
}

export function decodeAnswers(code: string | null | undefined): Answers | null {
  if (!code || code.length !== CODE_LENGTH || code[0] !== VERSION) return null;
  const out: number[] = [];
  for (let g = 0; g < GROUPS; g++) {
    const n = ALPHABET.indexOf(code[g + 1]);
    if (n < 0) return null;
    out.push((n >> 4) & 3, (n >> 2) & 3, n & 3);
  }
  out.length = CARD_COUNT;

  const hi = ALPHABET.indexOf(code[GROUPS + 1]);
  const lo = ALPHABET.indexOf(code[GROUPS + 2]);
  if (hi < 0 || lo < 0) return null;
  // The areas slot was written as 0 by the packing loop above, since two bits
  // cannot hold it. Its real value is the suffix.
  out[CARD_INDEX.areas] = (hi << 6) | lo;

  return isValidAnswers(out) ? out : null;
}

/* ── The profile ───────────────────────────────────────────────────────── */

/**
 * The reader's six scores.
 *
 * The **mean** of the answers given to each type, not the sum. With a full
 * deck the two are the same ranking, but the deck can be stopped early
 * (`EARLY_EXIT_AFTER`), and the round-robin order means the types are then
 * answered an unequal number of times — by one. Summing would score the type
 * that happened to be asked once more as a fraction of an item higher than the
 * reader's own answers justify. A mean is indifferent to how many times a type
 * was asked, which is what makes a half-finished profile honest rather than
 * merely short.
 *
 * A type with no answers at all scores 0, which the correlation then reads as
 * "not this" — correct, since the only readers in that position have answered
 * nothing.
 */
export function riasecProfile(answers: DraftAnswers): RiasecProfile {
  const sum = Object.fromEntries(TYPES.map((t) => [t, 0])) as Record<RiasecType, number>;
  const seen = Object.fromEntries(TYPES.map((t) => [t, 0])) as Record<RiasecType, number>;

  CARDS.forEach((card, i) => {
    if (card.kind !== "scene") return;
    const value = answers[i];
    if (value === null || value === undefined) return;
    sum[card.type] += value;
    seen[card.type] += 1;
  });

  return Object.fromEntries(
    TYPES.map((t) => [t, seen[t] > 0 ? sum[t] / seen[t] : 0]),
  ) as RiasecProfile;
}

/** The types this reader leans toward, strongest first — their Holland code. */
export function hollandCode(profile: RiasecProfile, n = 3): RiasecType[] {
  return [...TYPES].sort((a, b) => profile[b] - profile[a]).slice(0, n);
}

function values(profile: RiasecProfile): number[] {
  return TYPES.map((t) => profile[t]);
}

function mean(xs: readonly number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/**
 * Pearson correlation between two six-point profiles.
 *
 * Returns 0 rather than NaN for a profile with no variance — a reader who gave
 * every type the same answer has expressed no direction, and the honest score
 * against every field is "nothing to go on", not "undefined".
 */
export function correlate(a: RiasecProfile, b: RiasecProfile): number {
  return correlateVectors(values(a), values(b));
}

/**
 * Pearson correlation between two equal-length vectors.
 *
 * The six-type version above is the one Holland's model is expressed in; this
 * is the same arithmetic over however many numbers it is handed, so that
 * `fieldSimilarity` can compare two fields on all twenty-four basic interests
 * rather than on the six types stacked above them.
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

/**
 * Whether the reader has expressed a direction at all.
 *
 * True for someone who answered every scene the same way, and for someone who
 * has answered none. The result page needs to know: six fields presented as
 * "closest to you" off a flat profile would be six fields presented as a
 * finding when they are alphabetical noise.
 */
export function isFlatProfile(profile: RiasecProfile): boolean {
  const xs = values(profile);
  return Math.max(...xs) - Math.min(...xs) < 0.25;
}

/* ── Comparing fields ──────────────────────────────────────────────────── */

/*
 * Ranking lives in `quiz-model.ts` now. Two measures stood here before it and
 * both were replaced rather than kept as a second opinion — a page that ranks
 * by one number and explains itself with another is two answers to one
 * question:
 *
 * - a **Pearson correlation** between the reader's six type means and the
 *   field's six, which recovered the right field about 34% of the time and
 *   moved the whole shortlist 44% of the time on one changed answer;
 * - **Brown & Gore's C index** over three-letter Holland codes, which is the
 *   measure the congruence literature settles on and did better on both counts
 *   (38%, and 30%) because it reads only the rank order of the top three and so
 *   ignores wobble that does not reorder them.
 *
 * Both are distance measures over six numbers, and six numbers averaged from
 * twenty-four items cannot separate fifty-five fields — the ceiling is in the
 * question they ask, not in how carefully they answer it. What remains here is
 * the one comparison that is still a distance: field against field.
 */

/**
 * How alike two fields are, measured over everything the model knows about
 * them — all twenty-four basic interests, not the six types.
 *
 * This has to be the *same* view the scorer has, and it briefly was not. Read
 * on the six types alone, `aviatsiya` and `oziqovqat` correlate 0.97 and
 * `sanoat` and `dengiz` 0.98, so a dedupe keyed on that would drop one of each
 * pair from the page — throwing away precisely the distinctions the facets
 * were added to make. Flying and food technology are not the same suggestion,
 * and a reader who wants instruments rather than samples should see the
 * difference rather than have it tidied away.
 *
 * Correlation is the right statistic here, where it was not for ranking: this
 * compares two *authored* profiles, which carry no measurement error for a
 * coarser index to protect against.
 */
export function fieldSimilarity(a: FieldSlug, b: FieldSlug): number {
  return correlateVectors(fieldTarget(a), fieldTarget(b));
}

/**
 * Above this, two fields are the same finding twice.
 *
 * 80.6% of readers were being shown at least one pair this alike inside their
 * six plates — `mehmonxona` beside `xizmat`, `sanoat` beside `dengiz` — which
 * spends a slot of a six-slot shortlist on a field the reader has already been
 * offered. The threshold is 0.90 rather than 0.95 because the interesting
 * pairs sit between the two: at 0.95 a quarter of the duplication survived.
 */
export const DISTINCT_BELOW = 0.9;

/**
 * The best `n` fields, with near-duplicates of an already-taken field skipped.
 *
 * A field dropped here is not ruled out — it is *represented*, by the better
 * scoring field it duplicates. The top-up pass at the end means the list is
 * never short: if the catalogue cannot offer `n` distinct shapes, the
 * duplicates come back rather than the page losing a card.
 */
export function distinctFields(ranked: readonly FieldScore[], n: number): FieldScore[] {
  const out: FieldScore[] = [];
  for (const entry of ranked) {
    if (out.length >= n) break;
    if (out.some((kept) => fieldSimilarity(kept.slug, entry.slug) >= DISTINCT_BELOW)) continue;
    out.push(entry);
  }
  for (const entry of ranked) {
    if (out.length >= n) break;
    if (!out.some((kept) => kept.slug === entry.slug)) out.push(entry);
  }
  return out;
}

export type FieldScore = {
  slug: FieldSlug;
  /**
   * `P(this field | the reader's answers)` — see `quiz-model.ts`.
   *
   * A real probability over the 55, so the 55 of them sum to one. This is what
   * ranks, and it replaced Brown & Gore's congruence index, which had itself
   * replaced a correlation. Both of those measured the *distance* between two
   * six-number profiles; asking instead which field the answers most likely
   * came from takes recovering the right field from 38% to 81%.
   */
  p: number;
  /** Goodness of fit per item — what the card prints. See `quiz-model.ts`. */
  fit: number;
  /**
   * The Pearson correlation between the two six-type profiles.
   *
   * No longer ranks anything. It is kept because it is the honest measure of
   * how alike two *fields* are — which is what `distinctFields` needs — and
   * because the result page still speaks in Holland's terms.
   */
  score: number;
};

/**
 * The fields this reader leans toward, best first.
 *
 * Ties are broken by the catalogue's own order — `Object.keys` preserves
 * insertion order and `sort` is stable — so a flat profile returns the
 * catalogue rather than a shuffle, and the same answers always return the same
 * page.
 *
 * **Restricted to the areas the reader picked**, which is what makes the areas
 * card a filter rather than a hint: the compass names its leading field from
 * this list while the deck is still being answered, and a leader from an area
 * the reader has ruled out would be the quiz arguing with the reader's own
 * first answer. `rankAllFields` is the unrestricted list, used only to build
 * the compromise pool when the picked areas cannot fill a result.
 */
export function rankFields(answers: DraftAnswers): FieldScore[] {
  const allowed = allowedFields(answers);
  return rankAllFields(answers).filter((f) => !allowed || allowed.has(f.slug));
}

/** Every field, ignoring the areas card. */
export function rankAllFields(answers: DraftAnswers): FieldScore[] {
  const me = riasecProfile(answers);
  return fieldPosterior(answers).map(({ slug, p, fit }) => ({
    slug,
    p,
    fit,
    score: correlate(me, FIELD_RIASEC[slug]),
  }));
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
 * The profile is **centred before it is plotted**, for the same reason the
 * match is a correlation: without it a reader who likes everything and one who
 * likes nothing both plot as a strong lean toward whichever types happen to
 * sit where the hexagon is densest. Centred, both land in the middle — which
 * is what an undifferentiated profile means.
 */
export function compassPoint(answers: DraftAnswers): { x: number; y: number } {
  const profile = riasecProfile(answers);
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

/**
 * Whether the reader may stop here and take the result they have.
 *
 * Two full passes of the hexagon. Offered rather than forced: the remaining
 * rounds sharpen the profile, and most readers who are still here at card
 * fifteen will finish.
 */
export function canFinishEarly(answers: ReadonlyArray<number | null>): boolean {
  return answeredCount(answers) >= EARLY_EXIT_AFTER;
}

/* ── Constraints ───────────────────────────────────────────────────────── */

export type Route = "remote" | "abroad" | "local" | "any";
export type English = "none" | "some" | "good";

/**
 * How much preparation the reader can take on, as an O*NET **Job Zone**
 * ceiling: 2 is a short course or none, 3 an associate's or real experience, 4
 * a bachelor's, 5 a postgraduate degree.
 *
 * A ceiling and not a preference. Gottfredson's finding is that people give up
 * their field of work before they give up accessibility, so a job needing six
 * years from a reader who has said they need to earn within one is not a
 * slightly worse match — it is not a match.
 */
export type Zone = 2 | 3 | 4 | 5;

const ROUTES: Route[] = ["remote", "abroad", "local", "any"];
const ZONES: Zone[] = [2, 3, 4, 5];
const ENGLISH: English[] = ["none", "some", "good"];

export function routeOf(answers: Answers): Route {
  return ROUTES[answers[CARD_INDEX.route]] ?? "any";
}

/** The highest Job Zone this reader is willing to prepare for. */
export function zoneCeilingOf(answers: Answers): Zone {
  return ZONES[answers[CARD_INDEX.study]] ?? 5;
}

export function englishOf(answers: Answers): English {
  return ENGLISH[answers[CARD_INDEX.english]] ?? "some";
}

/** The raw bitmask over `AREAS`; bit `i` is `AREAS[i]`. */
export function areaMaskOf(answers: DraftAnswers): number {
  const raw = answers[CARD_INDEX.areas];
  if (raw === null || raw === undefined || !Number.isInteger(raw)) return 0;
  return raw & ((1 << AREA_COUNT) - 1);
}

/** The areas the reader picked, in catalogue order. Empty means all of them. */
export function areasOf(answers: DraftAnswers): string[] {
  const mask = areaMaskOf(answers);
  return AREAS.filter((_, i) => (mask >> i) & 1).map((a) => a.id);
}

/**
 * The fields those areas stand for, or `null` for "no filter".
 *
 * Null rather than the full set, so a caller can tell "the reader chose not to
 * narrow" from "the reader chose every area" — the first is the default and
 * costs nothing, the second is a deliberate answer. Both behave the same here;
 * only `matchJobs` cares, and only to decide whether widening the areas is a
 * compromise worth naming.
 */
export function allowedFields(answers: DraftAnswers): Set<FieldSlug> | null {
  const mask = areaMaskOf(answers);
  if (mask === 0) return null;
  const out = new Set<FieldSlug>();
  AREAS.forEach((area, i) => {
    if ((mask >> i) & 1) for (const slug of area.fields) out.add(slug);
  });
  return out.size > 0 ? out : null;
}
