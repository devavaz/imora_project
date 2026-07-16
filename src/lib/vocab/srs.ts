/**
 * Leitner-style spaced repetition for vocabulary (pure, no I/O).
 * Boxes 0–5; higher box = longer interval until next review.
 */

export type VocabRating = "again" | "hard" | "good" | "easy";
export type VocabWordState = "new" | "learning" | "mastered";

export type VocabProgressEntry = {
  /** Leitner box 0 (new) … 5 (long-term). */
  box: number;
  /** Next review time (ms epoch). */
  dueAt: number;
  lapses: number;
  state: VocabWordState;
  updatedAt: number;
};

const DAY_MS = 86_400_000;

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

export function stateFromBox(box: number): VocabWordState {
  if (box >= 4) return "mastered";
  if (box >= 1) return "learning";
  return "new";
}

export function wordKey(deckId: string, word: string): string {
  return `${deckId}:${word.trim().toLowerCase()}`;
}

export function parseWordKey(key: string): { deckId: string; word: string } | null {
  const i = key.indexOf(":");
  if (i <= 0) return null;
  return { deckId: key.slice(0, i), word: key.slice(i + 1) };
}

export function isDue(
  entry: VocabProgressEntry | null | undefined,
  now: number = Date.now(),
): boolean {
  // Never reviewed → available to learn.
  if (!entry) return true;
  return entry.dueAt <= now;
}

export function dueLabel(
  entry: VocabProgressEntry | null | undefined,
  now: number = Date.now(),
): string {
  if (!entry || entry.box === 0) return "New";
  if (entry.dueAt <= now) return "Due today";
  const days = Math.ceil((entry.dueAt - now) / DAY_MS);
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
  prev: VocabProgressEntry | null | undefined,
  rating: VocabRating,
  now: number = Date.now(),
): VocabProgressEntry {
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

export type DeckProgressSummary = {
  total: number;
  mastered: number;
  learning: number;
  newCount: number;
  dueCount: number;
  percent: number;
};

/** Summarize a deck given its word list and progress map. */
export function summarizeDeckProgress(
  words: ReadonlyArray<{ word: string }>,
  deckId: string,
  entries: Readonly<Record<string, VocabProgressEntry>>,
  now: number = Date.now(),
): DeckProgressSummary {
  let mastered = 0;
  let learning = 0;
  let newCount = 0;
  let dueCount = 0;

  for (const w of words) {
    const e = entries[wordKey(deckId, w.word)];
    const state = e?.state ?? "new";
    if (state === "mastered") mastered++;
    else if (state === "learning") learning++;
    else newCount++;
    if (isDue(e, now)) dueCount++;
  }

  const total = words.length;
  return {
    total,
    mastered,
    learning,
    newCount,
    dueCount,
    percent: total ? Math.round((mastered / total) * 100) : 0,
  };
}

/** Merge static word content with live progress for UI. */
export function mergeWordProgress<
  T extends { word: string; box: number; state: VocabWordState; due: string },
>(
  words: T[],
  deckId: string,
  entries: Readonly<Record<string, VocabProgressEntry>>,
  now: number = Date.now(),
): T[] {
  return words.map((w) => {
    const e = entries[wordKey(deckId, w.word)];
    if (!e) return { ...w, box: 0, state: "new" as const, due: "New" };
    return {
      ...w,
      box: e.box,
      state: e.state,
      due: dueLabel(e, now),
    };
  });
}
