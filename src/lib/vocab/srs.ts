/**
 * Leitner-style spaced repetition for vocabulary (pure, no I/O).
 * Boxes 0–5; higher box = longer interval until next review.
 *
 * Progress is keyed by the WORD, not by deck+word. 94 headwords appear in more
 * than one deck ("exacerbate" is in both Essential and Health), and a word
 * saved to "My words" is the same word you met in its home deck — learning it
 * once should count everywhere. Legacy `deckId:word` keys are collapsed by
 * `migrateProgressKeys` on read.
 *
 * **The schedule itself now lives in `lib/srs/leitner.ts`** — boxes, intervals
 * and what a rating does to them, none of which ever knew it was looking at a
 * word. `/grammar` schedules exercises on that same core. Everything it owns is
 * re-exported from here under the names this module has always published, so
 * every importer is untouched; what stays below is
 * the half that is genuinely about words — keying, deck summaries, and the
 * study/practice queues.
 */

import {
  dueLabel,
  isDueForReview,
  isNew,
  stateFromBox,
  type SrsEntry,
  type SrsMap,
  type SrsRating,
  type SrsState,
} from "@/lib/srs/leitner";

export {
  DAY_MS,
  MASTERED_BOX,
  applyRating,
  dueLabel,
  intervalLabelForBox,
  intervalLabelForRating,
  intervalMsForBox,
  isDueForReview,
  isNew,
  needsStudy,
  stateFromBox,
} from "@/lib/srs/leitner";

/** The published names for the shared schedule types. Aliases, not copies. */
export type VocabRating = SrsRating;
export type VocabWordState = SrsState;
export type VocabProgressEntry = SrsEntry;
export type VocabProgressMap = SrsMap;

export function normalizeWord(word: string): string {
  return word.trim().toLowerCase();
}

/** Progress key for a word. Deck-independent — see the module header. */
export function wordKey(word: string): string {
  return `w:${normalizeWord(word)}`;
}

/** Legacy `deckId:word` key written before progress went deck-independent. */
function legacyWordOf(key: string): string | null {
  if (key.startsWith("w:")) return null;
  const i = key.indexOf(":");
  if (i <= 0) return null;
  return key.slice(i + 1);
}

/**
 * Collapse legacy `deckId:word` keys onto the global `w:word` key. Between two
 * legacy copies the furthest-along wins (higher box; ties on `updatedAt`); a
 * canonical `w:` entry always wins over any legacy copy. Idempotent — safe to
 * run on every read.
 */
export function migrateProgressKeys(map: Readonly<VocabProgressMap>): VocabProgressMap {
  const out: VocabProgressMap = {};
  // Whether the entry stored under a canonical key came from a canonical key.
  const canonical = new Set<string>();
  for (const [k, v] of Object.entries(map)) {
    if (!v) continue;
    const legacy = legacyWordOf(k);
    const key = legacy === null ? k : wordKey(legacy);
    const cur = out[key];
    if (!cur) {
      out[key] = v;
      if (legacy === null) canonical.add(key);
      continue;
    }
    // A `w:` entry is what the app has written since the migration, so it is
    // the live record: a legacy copy must never beat it, or a lapse ("again"
    // takes a box-4 word to box 1) is undone on the next read by the stale
    // box-4 the old deck-scoped key still holds.
    if (legacy === null && !canonical.has(key)) {
      out[key] = v;
      canonical.add(key);
      continue;
    }
    if (legacy !== null && canonical.has(key)) continue;
    if (
      v.box > cur.box ||
      (v.box === cur.box && (v.updatedAt ?? 0) > (cur.updatedAt ?? 0))
    ) {
      out[key] = v;
    }
  }
  return out;
}

export type DeckProgressSummary = {
  total: number;
  mastered: number;
  learning: number;
  newCount: number;
  /** Learned words scheduled for review now — new words are NOT counted. */
  dueCount: number;
  /** Words the learner has met at least once. */
  started: number;
  percent: number;
};

/** Summarize a deck given its word list and progress map. */
export function summarizeDeckProgress(
  words: ReadonlyArray<{ word: string }>,
  entries: Readonly<VocabProgressMap>,
  now: number = Date.now(),
): DeckProgressSummary {
  let mastered = 0;
  let learning = 0;
  let newCount = 0;
  let dueCount = 0;

  for (const w of words) {
    const e = entries[wordKey(w.word)];
    const state = e?.state ?? "new";
    if (state === "mastered") mastered++;
    else if (state === "learning") learning++;
    else newCount++;
    if (isDueForReview(e, now)) dueCount++;
  }

  const total = words.length;
  return {
    total,
    mastered,
    learning,
    newCount,
    dueCount,
    started: total - newCount,
    // Progress means "met and retained", not "mastered" — a bar that only
    // moves at box 5 reads as broken for the first three weeks.
    percent: total ? Math.round(((mastered + learning * 0.5) / total) * 100) : 0,
  };
}

/** Merge static word content with live progress for UI. */
export function mergeWordProgress<
  T extends { word: string; box: number; state: VocabWordState; due: string },
>(
  words: T[],
  entries: Readonly<VocabProgressMap>,
  now: number = Date.now(),
): T[] {
  return words.map((w) => {
    const e = entries[wordKey(w.word)];
    if (!e) return { ...w, box: 0, state: "new" as const, due: "New" };
    return {
      ...w,
      box: e.box,
      state: e.state,
      due: dueLabel(e, now),
    };
  });
}

/* ─────────────────────────── session building ──────────────────────────── */

export type StudyKind = "new" | "review";

export type StudyCard<T> = {
  w: T;
  /** Deck the card was drawn from — themes the card in a mixed session. */
  deckId: string;
  kind: StudyKind;
  box: number;
  lapses: number;
};

export type SessionLimits = {
  /** Max unseen words introduced in this session. */
  newLimit: number;
  /** Max scheduled reviews in this session. */
  reviewLimit: number;
};

/**
 * Build a bounded study queue: overdue reviews first (most overdue first),
 * then new words in deck order. Duplicated headwords collapse to one card, so
 * a word that sits in two decks is not asked twice in one sitting.
 *
 * Bounding the session is the point. Handing someone all 1,186 words and a
 * "session complete" modal they can never reach is not a study plan.
 */
export function buildStudyQueue<T extends { word: string }>(
  candidates: ReadonlyArray<{ deckId: string; w: T }>,
  entries: Readonly<VocabProgressMap>,
  limits: SessionLimits,
  now: number = Date.now(),
): Array<StudyCard<T>> {
  const seen = new Set<string>();
  const reviews: Array<StudyCard<T> & { dueAt: number }> = [];
  const fresh: Array<StudyCard<T>> = [];

  for (const { deckId, w } of candidates) {
    const key = wordKey(w.word);
    if (seen.has(key)) continue;
    seen.add(key);

    const e = entries[key];
    const base = { w, deckId, box: e?.box ?? 0, lapses: e?.lapses ?? 0 };

    if (isNew(e)) fresh.push({ ...base, kind: "new" });
    else if (isDueForReview(e, now)) {
      reviews.push({ ...base, kind: "review", dueAt: e!.dueAt });
    }
  }

  reviews.sort((a, b) => a.dueAt - b.dueAt);

  const due: Array<StudyCard<T>> = reviews
    .slice(0, Math.max(0, limits.reviewLimit))
    .map((c) => ({ w: c.w, deckId: c.deckId, kind: c.kind, box: c.box, lapses: c.lapses }));

  return [...due, ...fresh.slice(0, Math.max(0, limits.newLimit))];
}

/** Counts for a candidate pool, before session limits are applied. */
export function countAvailable<T extends { word: string }>(
  candidates: ReadonlyArray<{ deckId: string; w: T }>,
  entries: Readonly<VocabProgressMap>,
  now: number = Date.now(),
): { newCount: number; dueCount: number } {
  const seen = new Set<string>();
  let newCount = 0;
  let dueCount = 0;
  for (const { w } of candidates) {
    const key = wordKey(w.word);
    if (seen.has(key)) continue;
    seen.add(key);
    const e = entries[key];
    if (isNew(e)) newCount++;
    else if (isDueForReview(e, now)) dueCount++;
  }
  return { newCount, dueCount };
}

/* ────────────────────────── extra practice ─────────────────────────────
 * The scheduled queue is rationed on purpose (see lib/vocab/daily): the
 * whole point of spacing is that today's batch ends. But "your batch is
 * done" was the only thing the session had to say once the allowance was
 * spent, and "Study again" reseeded an empty queue — a button that could
 * not do anything. Someone who wants to keep working on words at 9pm
 * should be able to.
 *
 * Extra practice is that second door, and it is deliberately *not* the
 * scheduler: it draws only from words already met and **not** currently
 * due, so it can never eat a card the scheduled session was going to
 * deal, and a success in it does not stretch an interval the learner has
 * not actually waited out (see `applyPracticeRating`). It costs nothing
 * against the daily allowance because it introduces nothing new. */

/** Words dealt per extra-practice round. */
export const PRACTICE_SESSION_SIZE = 20;

/** Rank a met word by how shaky it looks: most-lapsed and lowest box first. */
function practiceRank(e: VocabProgressEntry): number {
  return e.lapses * 10 - e.box;
}

export type PracticeOptions = {
  size?: number;
  /**
   * How many cards to skip before slicing, wrapping round the ranked list.
   * Successive rounds pass `round * size` so a learner who keeps going gets
   * the next slice rather than the same twenty words again.
   */
  offset?: number;
};

/**
 * Build an unscheduled practice round: words the learner has met, weakest
 * first, excluding anything that is due (that belongs to the scheduler).
 * Duplicated headwords collapse to one card, as in `buildStudyQueue`.
 */
export function buildPracticeQueue<T extends { word: string }>(
  candidates: ReadonlyArray<{ deckId: string; w: T }>,
  entries: Readonly<VocabProgressMap>,
  { size = PRACTICE_SESSION_SIZE, offset = 0 }: PracticeOptions = {},
  now: number = Date.now(),
): Array<StudyCard<T>> {
  const seen = new Set<string>();
  const pool: Array<{ card: StudyCard<T>; rank: number }> = [];

  for (const { deckId, w } of candidates) {
    const key = wordKey(w.word);
    if (seen.has(key)) continue;
    seen.add(key);

    const e = entries[key];
    if (isNew(e) || isDueForReview(e, now)) continue;
    pool.push({
      card: { w, deckId, kind: "review", box: e!.box, lapses: e!.lapses },
      rank: practiceRank(e!),
    });
  }

  if (pool.length === 0) return [];
  pool.sort((a, b) => b.rank - a.rank);

  const take = Math.min(Math.max(0, Math.floor(size)), pool.length);
  const start = ((Math.floor(offset) % pool.length) + pool.length) % pool.length;
  const out: Array<StudyCard<T>> = [];
  for (let i = 0; i < take; i++) out.push(pool[(start + i) % pool.length].card);
  return out;
}

/** How many words extra practice could deal right now. */
export function countPracticeable<T extends { word: string }>(
  candidates: ReadonlyArray<{ deckId: string; w: T }>,
  entries: Readonly<VocabProgressMap>,
  now: number = Date.now(),
): number {
  const seen = new Set<string>();
  let n = 0;
  for (const { w } of candidates) {
    const key = wordKey(w.word);
    if (seen.has(key)) continue;
    seen.add(key);
    const e = entries[key];
    if (!isNew(e) && !isDueForReview(e, now)) n++;
  }
  return n;
}

/**
 * Apply a rating given during extra practice.
 *
 * Only a failure counts. "Again" is real evidence — the word is gone, so it
 * drops back to box 1 and becomes due immediately, exactly as in a scheduled
 * session. A success is not the same evidence in reverse: recalling a word you
 * chose to drill twenty minutes after the last one says nothing about whether
 * you would still have it in two weeks, and letting it push the interval out
 * would let anyone inflate their whole schedule in one sitting. So "hard",
 * "good" and "easy" return the entry unchanged — the caller can compare and
 * skip the write entirely.
 */
export function applyPracticeRating(
  prev: VocabProgressEntry | null | undefined,
  rating: VocabRating,
  now: number = Date.now(),
): VocabProgressEntry {
  const base: VocabProgressEntry = prev ?? {
    box: 0,
    dueAt: 0,
    lapses: 0,
    state: "new",
    updatedAt: now,
  };
  if (rating !== "again") return base;
  return {
    box: 1,
    dueAt: now,
    lapses: base.lapses + 1,
    state: stateFromBox(1),
    updatedAt: now,
  };
}
