/**
 * What the games have actually done — the record the practice board did not
 * have.
 *
 * Before this, the *only* thing any of the five games wrote was a miss (see
 * `useGameProgress`): a flawless round recorded nothing at all. No day, no
 * streak, no trace. Six games that leave no mark are an arcade bolted to a
 * study app, and every "how am I doing" surface was blind to them.
 *
 * It stays deliberately the smaller half of the SRS, for the reason
 * `applyPracticeRating` already sets out — recognising a word in a four-up grid
 * is not the evidence that recalling it cold two weeks later is, and a game
 * that could push intervals out would let anyone drill a deck into next month
 * in an afternoon. **Nothing here ever advances a schedule.**
 *
 * It is deliberately *not* part of `useVocabProgress` either. That module is
 * per-word SRS state, batched to Firestore and merged across devices; this is
 * a local record of sessions, on the same footing as `daily.ts` and `seen.ts`
 * beside it. Syncing it would cost a write per round for a figure the reader
 * reads once, and the phone keeps its own for the same reason.
 *
 * **What is deliberately not kept: a round-by-round history.** Measured, a year
 * of ordinary use is 71KB as this stands and 317KB with every round appended —
 * four and a half times, on a blob re-serialised on every answered card. And
 * nobody re-reads a list of four hundred ninety-second games. What a reader
 * wants from that data is "am I getting better", and two integers a day answer
 * it. If server-side analytics are ever wanted, post rounds as they finish
 * rather than hoarding them here.
 */

import { dayStamp } from "./daily";
import { wordKey } from "./srs";

const LS_KEY = "imora:vocab_practice_v1";
/** Retention is a 30-day figure; keep a fortnight of slack for the arithmetic. */
const LOG_DAYS = 45;

export type DayLog = {
  /**
   * Cards graded in the *scheduled* session that day.
   *
   * Written by `noteStudied` from the review session, and kept apart from
   * `drilled` on purpose: retention is measured on scheduled reviews, and a
   * matching game is not one. What a game does earn is the day — `turnedUp`
   * folds the two together for the streak, where the only question is whether
   * the reader showed up.
   */
  seen?: number;
  /** Words a game put in front of the reader, and how many rounds it took. */
  drilled?: number;
  rounds?: number;
  /**
   * Questions attempted in a game, and how many were answered right.
   *
   * Separate from `drilled` because they are not the same quantity: `drilled`
   * is *words shown*, the effort figure, and a wrong pair in Match costs a
   * second attempt at a word already counted. One number cannot be both, and
   * an accuracy on the wrong denominator is the kind of statistic that
   * quietly flatters — every Match round would report 100%.
   */
  tried?: number;
  right?: number;
};

export type PracticeLog = {
  v: 1;
  log: Record<string, DayLog>;
  /**
   * Times a game was answered correctly on a word the schedule has never
   * introduced.
   *
   * The one thing a game writes about a word it does not own, and deliberately
   * not progress: no box, no due date, nothing that could be mistaken for
   * having learned it. It is a queue hint — the review session reads it to
   * decide which unseen word to introduce next, which is the join that was
   * missing. Without it a reader can meet "ubiquitous" in Match on Monday, get
   * it right twice in Speed on Tuesday, and still be introduced to it on
   * Thursday as a stranger behind two hundred words they have never seen.
   */
  met: Record<string, number>;
  /** Best score per `game:focus:length` — see `bestFrom`. */
  best: Record<string, number>;
};

const EMPTY: PracticeLog = { v: 1, log: {}, met: {}, best: {} };

function read(): PracticeLog {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<PracticeLog> | null;
    if (!parsed || typeof parsed !== "object") return EMPTY;
    return {
      v: 1,
      log: (parsed.log ?? {}) as Record<string, DayLog>,
      met: (parsed.met ?? {}) as Record<string, number>,
      best: (parsed.best ?? {}) as Record<string, number>,
    };
  } catch {
    return EMPTY;
  }
}

function write(next: PracticeLog) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(prune(next)));
  } catch {
    // quota / private mode — the trend degrades, nothing breaks
  }
  for (const l of listeners) l();
}

function prune(s: PracticeLog): PracticeLog {
  const cutoff = Date.now() - LOG_DAYS * 86_400_000;
  const log: Record<string, DayLog> = {};
  for (const [day, row] of Object.entries(s.log)) {
    if (new Date(`${day}T00:00:00`).getTime() >= cutoff) log[day] = row;
  }
  return { ...s, log };
}

/* ── React-facing snapshot ───────────────────────────────────────────────
 * Same shape as `daily.ts`: localStorage is client-only, so anything read
 * during render goes through this and the server sees an empty record. The
 * readers below take a snapshot rather than reading storage themselves, so a
 * component cannot accidentally cause a hydration mismatch by calling one. */

export const SERVER_PRACTICE: PracticeLog = EMPTY;

let cached: PracticeLog = EMPTY;
let cachedRaw = "";
const listeners = new Set<() => void>();

/** Referentially stable snapshot — re-parses only when the row changes. */
export function practiceSnapshot(): PracticeLog {
  if (typeof window === "undefined") return SERVER_PRACTICE;
  const raw = (() => {
    try {
      return localStorage.getItem(LS_KEY) ?? "";
    } catch {
      return "";
    }
  })();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = read();
  }
  return cached;
}

export function serverPracticeSnapshot(): PracticeLog {
  return SERVER_PRACTICE;
}

export function subscribePractice(onChange: () => void): () => void {
  listeners.add(onChange);
  if (typeof window !== "undefined") window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    if (typeof window !== "undefined") window.removeEventListener("storage", onChange);
  };
}

/* ─────────────────────────────── reading ───────────────────────────────── */

/**
 * The calendar day `i` days before `now`, in the reader's own zone.
 *
 * Stepped with `setDate`, not by subtracting 24h multiples from midnight: the
 * day after a spring-forward clock change is 23 hours long, so midnight minus
 * 24h lands at 23:00 two days back and the streak walk skips yesterday.
 */
function stampDaysAgo(now: number, i: number): string {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - i);
  return dayStamp(d.getTime());
}

/** Did the reader work at all on this day — studied, or drilled. */
function turnedUp(row: DayLog | undefined): boolean {
  return !!row && ((row.seen ?? 0) > 0 || (row.drilled ?? 0) > 0);
}

/**
 * Consecutive days worked, counting back from today.
 *
 * **Today not having started does not break the streak.** A reader opening the
 * page at nine in the morning on day nine has a nine-day streak they have not
 * yet extended, not a broken one — so an empty today is stepped over once, and
 * only an empty *yesterday* ends the count. Getting this wrong is the classic
 * streak bug: the number reads zero every morning and re-appears at lunchtime,
 * which teaches the reader not to trust it.
 */
export function streakFrom(s: PracticeLog, now: number = Date.now()): number {
  let n = 0;
  for (let i = 0; i < LOG_DAYS; i++) {
    if (turnedUp(s.log[stampDaysAgo(now, i)])) n += 1;
    else if (i > 0) break;
  }
  return n;
}

/** What the games have done today — the continuity line on a finished round. */
export function todayFrom(s: PracticeLog, now: number = Date.now()) {
  const row = s.log[dayStamp(now)];
  return { rounds: row?.rounds ?? 0, drilled: row?.drilled ?? 0 };
}

/**
 * How practice has gone over the last `days` — the figure a single round is
 * measured against.
 *
 * `accuracy` is null until something has been attempted, on the same rule the
 * retention figure follows: a fabricated 100% on an empty record is worse than
 * an honest nothing, and a reader shown "100%" before their first round would
 * rightly stop believing every other number on the screen.
 *
 * Deliberately **not** retention, which is measured on scheduled reviews, first
 * answer only. This is its practice-side counterpart and the two must never be
 * printed as though they were the same thing.
 */
export function trendFrom(
  s: PracticeLog,
  days = 7,
  now: number = Date.now(),
): { drilled: number; tried: number; right: number; accuracy: number | null } {
  let drilled = 0;
  let tried = 0;
  let right = 0;
  for (let i = 0; i < days; i++) {
    const row = s.log[stampDaysAgo(now, i)];
    if (!row) continue;
    drilled += row.drilled ?? 0;
    tried += row.tried ?? 0;
    right += row.right ?? 0;
  }
  return { drilled, tried, right, accuracy: tried > 0 ? right / tried : null };
}

/**
 * Best score on a game, within one focus, at one round length — or 0.
 *
 * All three parts are in the key on purpose, because a best is only a target
 * while it is reachable. One global best becomes a wall the moment a reader
 * narrows from all 1,186 words to a 38-word deck — and it becomes one just as
 * fast when they drop from a 90-second Speed Round to a 45-second one, where
 * half the clock cannot possibly beat the record the long clock set.
 */
export function bestFrom(
  s: PracticeLog,
  game: string,
  focus: string,
  length: string,
): number {
  return s.best[bestKey(game, focus, length)] ?? 0;
}

const bestKey = (game: string, focus: string, length: string) =>
  `${game}:${focus}:${length}`;

/** How many times each unseen word has been answered right in a game. Read by
 *  the review session to decide what to introduce next. */
export function metFrom(s: PracticeLog): Record<string, number> {
  return s.met;
}

/* ─────────────────────────────── writing ───────────────────────────────── */

export type RoundReceipt = {
  /** Rounds played today, this one included. */
  rounds: number;
  /** Words a game has put in front of the reader today. */
  drilled: number;
  /** Consecutive days worked, this one included. */
  streak: number;
  /** Best score on this game and focus, after this round. */
  best: number;
  /** Whether this round set it. */
  isBest: boolean;
  /**
   * Practice accuracy over the trailing week **before** this round, or null on
   * a reader's very first one.
   *
   * Captured before the write on purpose. Read afterwards, a first round would
   * be compared against a week consisting entirely of itself — a benchmark
   * that always equals the score it is benchmarking, which is worse than no
   * benchmark at all.
   */
  priorAccuracy: number | null;
};

/**
 * A round of a game, finished.
 *
 * Misses are not passed in: the games report them the moment they happen,
 * because the correction is the feedback and it must not wait for the round to
 * end. This only counts the round, remembers which unseen words were answered
 * right, and keeps the record.
 */
export function practiceRound({
  game,
  focus,
  length,
  asked,
  attempts,
  right,
  correct,
  score,
  entries,
}: {
  game: string;
  /** The focus id the round was dealt from — see `./focus`. */
  focus: string;
  /** The round length it was dealt at. Part of the personal-best key. */
  length: string;
  /** How many *words* actually reached the reader — the effort figure. */
  asked: number;
  /** How many *answers* the reader gave. Higher than `asked` in the two board
   *  games, where a wrong pair costs another go at a word already counted. */
  attempts: number;
  /** How many of those were right. `right / attempts` is the trend. */
  right: number;
  /** Headwords answered correctly, misses excluded by the caller. */
  correct: readonly string[];
  /** What to rank a personal best on. Defaults to the number answered right. */
  score?: number;
  /**
   * The SRS map, so a word already in a box earns no met-in-play credit — it
   * has a real answer to "how well is this known", and a game's guess must not
   * sit beside it pretending to be a second one. Passed in rather than read
   * here because on the web it lives in React state, not storage.
   */
  entries: Readonly<Record<string, { box: number }>>;
}): RoundReceipt {
  const s = read();
  const day = dayStamp();
  // Before anything is written — see `priorAccuracy`.
  const { accuracy: priorAccuracy } = trendFrom(s);
  const prev = s.log[day] ?? {};

  const met = { ...s.met };
  for (const word of correct) {
    const key = wordKey(word);
    if (entries[key]) continue;
    met[key] = (met[key] ?? 0) + 1;
  }

  const key = bestKey(game, focus, length);
  const value = score ?? correct.length;
  const previousBest = s.best[key] ?? 0;
  const isBest = value > previousBest;

  const next: PracticeLog = {
    ...s,
    log: {
      ...s.log,
      [day]: {
        // Spread first, so a field added to `DayLog` later survives this write
        // by default. The phone learned this the expensive way: its rating
        // path rebuilt the row from named keys and silently erased a whole
        // day's drilling every time a card was graded.
        ...prev,
        drilled: (prev.drilled ?? 0) + Math.max(0, asked),
        rounds: (prev.rounds ?? 0) + 1,
        tried: (prev.tried ?? 0) + Math.max(0, attempts),
        right: (prev.right ?? 0) + Math.max(0, right),
      },
    },
    met,
    best: isBest ? { ...s.best, [key]: value } : s.best,
  };
  write(next);

  return {
    rounds: next.log[day].rounds ?? 1,
    drilled: next.log[day].drilled ?? asked,
    streak: streakFrom(next),
    best: isBest ? value : previousBest,
    isBest,
    priorAccuracy,
  };
}

/**
 * One card graded in the scheduled session.
 *
 * Called beside `bumpDaily`, which paces the day's allowance but keeps no
 * history — so without this the streak would count games and ignore the very
 * work it exists to encourage. It writes `seen` and nothing else: the
 * allowance, the schedule and the retention figure all stay where they are.
 */
export function noteStudied(now: number = Date.now()) {
  const s = read();
  const day = dayStamp(now);
  const prev = s.log[day] ?? {};
  write({ ...s, log: { ...s.log, [day]: { ...prev, seen: (prev.seen ?? 0) + 1 } } });
}
