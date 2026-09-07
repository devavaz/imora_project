/**
 * Leitner scheduling, with nothing in it that knows what is being scheduled.
 *
 * This is the half of `lib/vocab/srs.ts` that never touched a word: boxes,
 * intervals, and what a rating does to them. It was extracted so `/grammar`
 * could schedule *exercises* on the same maths the vocabulary review has been
 * using — the alternative on the table was renaming that module's key from
 * `word` to something neutral, which is wrong: vocabulary progress really is
 * keyed by headword (94 words sit in more than one deck, and
 * `migrateProgressKeys` exists to collapse the legacy `deckId:word` form).
 *
 * So the split is: this file owns the schedule, and each caller owns its own
 * keys and its own queue. `vocab/srs.ts` re-exports every name below under the
 * names it already published, so nothing that imports it changed.
 *
 * **Zero imports.** No React, no fs, no db — it inherited that rule from what
 * it came out of, and the rule is what keeps a schedule testable.
 */

/** What the learner (or the grader, for `/grammar`) said about a recall. */
export type SrsRating = "again" | "hard" | "good" | "easy";

/** How far along an item is. Derived from the box — never stored independently. */
export type SrsState = "new" | "learning" | "mastered";

export type SrsEntry = {
  /** Leitner box 0 (new) … 5 (long-term). */
  box: number;
  /** Next review time (ms epoch). */
  dueAt: number;
  lapses: number;
  state: SrsState;
  updatedAt: number;
};

/** Progress by key. What the key *is* belongs to the caller, not to this file. */
export type SrsMap = Record<string, SrsEntry>;

export const DAY_MS = 86_400_000;

/**
 * Box an item must reach to count as mastered. Box 5 is a 30-day interval, so
 * it takes at least three successful reps spread over weeks — the old bar
 * (box 4) could be cleared with two taps of "Easy" in the same minute, which
 * made every "mastered" number on the page meaningless.
 */
export const MASTERED_BOX = 5;

/** Interval until next review after landing on this box. */
export function intervalMsForBox(box: number): number {
  const b = Math.max(0, Math.min(5, Math.floor(box)));
  const map: Record<number, number> = {
    0: 0,
    1: DAY_MS,
    2: 3 * DAY_MS,
    3: 7 * DAY_MS,
    4: 14 * DAY_MS,
    5: 30 * DAY_MS,
  };
  return map[b] ?? DAY_MS;
}

/** Human interval for rating button subtitles. */
export function intervalLabelForBox(box: number): string {
  const b = Math.max(0, Math.min(5, Math.floor(box)));
  const map: Record<number, string> = {
    0: "now",
    1: "1 day",
    2: "3 days",
    3: "1 week",
    4: "2 weeks",
    5: "1 month",
  };
  return map[b] ?? "1 day";
}

/**
 * The interval a rating would actually schedule, as a button subtitle.
 *
 * Derived from `applyRating` rather than from a box formula of its own: the
 * review card once printed "3 days" for Good on a new word (real: 1 day) and
 * the full interval for Hard (real: half), because a second copy of the
 * schedule had drifted from the one that writes `dueAt`.
 */
export function intervalLabelForRating(
  prev: Pick<SrsEntry, "box"> | null | undefined,
  rating: SrsRating,
): string {
  if (rating === "again") return "<1 min";
  const now = 0;
  const entry: SrsEntry | null = prev
    ? { box: prev.box, dueAt: 0, lapses: 0, state: stateFromBox(prev.box), updatedAt: 0 }
    : null;
  const ms = applyRating(entry, rating, now).dueAt - now;
  if (ms < DAY_MS) return `${Math.round(ms / 3_600_000)} hours`;
  const days = ms / DAY_MS;
  if (days < 7) return days === 1 ? "1 day" : `${Number.isInteger(days) ? days : days.toFixed(1)} days`;
  if (days < 28) return days === 7 ? "1 week" : days === 14 ? "2 weeks" : `${Math.round(days)} days`;
  return days >= 30 ? "1 month" : `${Math.round(days)} days`;
}

export function stateFromBox(box: number): SrsState {
  if (box >= MASTERED_BOX) return "mastered";
  if (box >= 1) return "learning";
  return "new";
}

/** True when the item has never been rated. */
export function isNew(entry: SrsEntry | null | undefined): boolean {
  return !entry || entry.box <= 0;
}

/** True when the item has been learned and is scheduled for review now. */
export function isDueForReview(
  entry: SrsEntry | null | undefined,
  now: number = Date.now(),
): boolean {
  if (isNew(entry)) return false;
  return entry!.dueAt <= now;
}

/**
 * Anything the learner could study right now — a new item, or a review that
 * has come round. Kept separate from `isDueForReview` on purpose: counting new
 * items as "due" is what made the vocabulary hub greet a first-time visitor
 * with "1,186 words due today".
 */
export function needsStudy(
  entry: SrsEntry | null | undefined,
  now: number = Date.now(),
): boolean {
  return isNew(entry) || isDueForReview(entry, now);
}

export function dueLabel(
  entry: SrsEntry | null | undefined,
  now: number = Date.now(),
): string {
  if (isNew(entry)) return "New";
  if (entry!.dueAt <= now) return "Due today";
  const days = Math.ceil((entry!.dueAt - now) / DAY_MS);
  if (days <= 1) return "in 1d";
  if (days < 14) return `in ${days}d`;
  const weeks = Math.round(days / 7);
  if (weeks < 8) return `in ${weeks}w`;
  return `in ${Math.round(days / 30)}mo`;
}

/**
 * Apply a recall rating. Returns the next box + due time.
 * - again: reset to box 1, due almost immediately (requeue in-session)
 * - hard: keep box (min 1), shorter interval
 * - good: +1 box
 * - easy: +2 boxes
 */
export function applyRating(
  prev: SrsEntry | null | undefined,
  rating: SrsRating,
  now: number = Date.now(),
): SrsEntry {
  const curBox = prev?.box ?? 0;
  const lapses = (prev?.lapses ?? 0) + (rating === "again" ? 1 : 0);

  let nextBox: number;
  let dueAt: number;

  switch (rating) {
    case "again":
      nextBox = 1;
      dueAt = now; // immediately due again
      break;
    case "hard":
      nextBox = Math.max(1, curBox);
      dueAt = now + Math.max(DAY_MS / 2, intervalMsForBox(nextBox) / 2);
      break;
    case "good":
      // New (0) → 1; otherwise +1 (capped at 5).
      nextBox = Math.min(5, curBox + 1 || 1);
      dueAt = now + intervalMsForBox(nextBox);
      break;
    case "easy":
      // New (0) → 2; otherwise +2 (capped at 5).
      nextBox = Math.min(5, Math.max(0, curBox) + 2);
      dueAt = now + intervalMsForBox(nextBox);
      break;
    default:
      nextBox = curBox;
      dueAt = now + intervalMsForBox(nextBox);
  }

  return {
    box: nextBox,
    dueAt,
    lapses,
    state: stateFromBox(nextBox),
    updatedAt: now,
  };
}
