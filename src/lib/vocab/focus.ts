/**
 * What the vocabulary games are drilling, and how long a round of it runs.
 *
 * **This is a setting, not a question.** The obvious build is a dialog in
 * front of every round — pick a category, pick a word count, start — and it is
 * wrong for this surface specifically. The practice board is the ten-minute
 * habit; two decisions in front of every round is a tax paid again on the
 * fourth round of an evening, when the answer has not changed since the first.
 * So the choice is made once, it is visible above the board so it can never be
 * something the app is doing behind the reader's back, and it survives a
 * reload. The common path costs zero clicks and changing it costs one.
 *
 * **The policy half of this file is shared with the phone.** `ROUND`,
 * `LENGTHS`, the labels and `roundWords` are imported by imoramobile through
 * its `@shared` alias, exactly as `srs.ts` and `daily.ts` are: a round table
 * that drifted between the two apps would mean Long meaning ninety seconds on
 * one and sixty on the other, which nobody would notice until someone compared
 * two phones. The storage half below is web-only and the phone leaves it
 * behind — it is `localStorage`, and React Native defines `window` but not
 * `localStorage`, so the guard passes and then throws.
 *
 * Like `daily.ts`, the counters here pace a session and gate nothing: Pro
 * access is still decided server-side, so a reader clearing storage costs
 * themselves a re-pick and nothing else.
 */

import type { VocabGame } from "./seen";
import { MASTERED_BOX, type VocabProgressEntry } from "./srs";

/* ─────────────────────────────── policy ────────────────────────────────── */

/**
 * A deck id, or one of the two sets the corpus cannot name.
 *
 * The dynamic pair is the part worth having. A deck is an editorial grouping
 * decided when the corpus was authored; these two are computed from what this
 * reader has actually done, which is a cut no word list ships because no word
 * list keeps a schedule:
 *
 * - **`weak`** — the words that keep slipping. Lapsed at least once, or still
 *   sitting in the bottom Leitner boxes after being introduced.
 * - **`flight`** — everything currently in the schedule and not yet mastered,
 *   so a game rehearses what the review session is teaching instead of
 *   introducing a thousand strangers alongside it.
 *
 * `all` stays the default. Nobody should have to open the picker to play.
 */
export type FocusId = "all" | "weak" | "flight" | (string & {});

export const DYNAMIC_FOCUS = ["weak", "flight"] as const;
export type DynamicFocus = (typeof DYNAMIC_FOCUS)[number];

export function isDynamicFocus(id: FocusId): id is DynamicFocus {
  return (DYNAMIC_FOCUS as readonly string[]).includes(id);
}

/**
 * A word the reader keeps dropping.
 *
 * Two ways in, and both are needed. `lapses` catches the word that was learned
 * and then lost — the classic weak word, and the one a reader would name
 * themselves. But a word introduced yesterday and answered "Hard" has no lapse
 * yet and is still the shakiest thing in the schedule, which is what the box
 * test catches. Mastered words are excluded outright even if they lapsed once
 * a month ago: box five is a thirty-day interval, and a set called "weak" that
 * deals words the reader demonstrably owns is a set that stops being believed.
 */
export function isWeak(entry: VocabProgressEntry | undefined): boolean {
  if (!entry || entry.box <= 0) return false;
  if (entry.box >= MASTERED_BOX) return false;
  return entry.lapses > 0 || entry.box <= 2;
}

/** In the schedule and not yet finished with. */
export function isInFlight(entry: VocabProgressEntry | undefined): boolean {
  return !!entry && entry.box > 0 && entry.box < MASTERED_BOX;
}

/**
 * How long a round runs — in *time*, never in words.
 *
 * "How many words do you want to practise?" is a question the reader cannot
 * answer: nobody knows whether twenty words is ninety seconds or six minutes,
 * and the count differs per game anyway — twenty True or False cards and
 * twenty Memory tiles are not the same sitting. The control says what it costs
 * and `ROUND` turns that into whatever unit each game actually deals.
 */
export type RoundLength = "short" | "standard" | "long";

export const LENGTHS: readonly RoundLength[] = ["short", "standard", "long"];

export const LENGTH_LABEL: Record<RoundLength, string> = {
  short: "Short",
  standard: "Standard",
  long: "Long",
};

/** What the reader is actually buying, at about four seconds a card — which
 *  is what the games' own pacing works out to once the hold-on-a-wrong-answer
 *  beats are counted. */
export const LENGTH_COST: Record<RoundLength, string> = {
  short: "≈2 min",
  standard: "≈4 min",
  long: "≈7 min",
};

/**
 * One round, per game, per length — in each game's own unit.
 *
 * A table rather than a multiplier over one base number, and the difference
 * matters: Match and Memory deal *boards* of five and a fractional board is
 * not a thing, Speed deals a *clock*, and True or False needs an even count or
 * the alternating truth of `buildVerdictItems` comes out lopsided. A single
 * `Math.round(base * scale)` produced 102-second Speed rounds and 1.7-board
 * Memory games. Every number here is one a game can actually deal.
 */
export const ROUND = {
  /** Boards of five pairs. */
  match: { short: 1, standard: 2, long: 3 },
  /** Boards of five pairs, face down. */
  memory: { short: 1, standard: 2, long: 3 },
  /** Seconds on the clock. */
  speed: { short: 45, standard: 60, long: 90 },
  /** Cards. Even, always. */
  "true-false": { short: 8, standard: 12, long: 20 },
  /** Phrases. */
  collocations: { short: 6, standard: 10, long: 16 },
} as const satisfies Record<VocabGame, Record<RoundLength, number>>;

/**
 * The scheduled session's sitting, which `ROUND` cannot type: it is not one of
 * the five games and its unit is plain cards.
 *
 * Ten was the number before the length control existed, so Standard is ten and
 * nobody's habit changes by upgrading.
 */
export const LEARN_SIZE: Record<RoundLength, number> = {
  short: 6,
  standard: 10,
  long: 16,
};

/** How many words a round of `game` puts in front of the reader. Match and
 *  Memory count boards, so their unit needs converting before it can be
 *  compared with the others or printed on a tile. */
export function roundWords(game: VocabGame, length: RoundLength): number {
  const n = ROUND[game][length];
  if (game === "match" || game === "memory") return n * 5;
  if (game === "speed") return Math.round(n / 2.5);
  return n;
}

export type Focus = { id: FocusId; length: RoundLength };

export const DEFAULT_FOCUS: Focus = { id: "all", length: "standard" };

/* ─────────────────────────────── storage ───────────────────────────────── */
/* Web-only from here down — see the module header. */

const LS_KEY = "imora:vocab_focus_v1";

/**
 * What is actually stored: the focus, plus whether the reader has been shown
 * the picker once.
 *
 * The flag exists because "has never chosen" and "chose All words" are the same
 * `id` and must not be the same state. Without it the board cannot tell a
 * first-time reader from someone who deliberately drills everything, and the
 * one-time introduction would either never appear or appear forever.
 *
 * It is set when the picker is **shown**, not when a set is picked. Someone who
 * closes it has still been told the feature exists, and re-asking on every
 * visit would turn an introduction into the nag this design exists to avoid.
 */
type Stored = Focus & { introDone: boolean };

const EMPTY: Stored = { ...DEFAULT_FOCUS, introDone: false };

function read(): Stored {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<Stored> | null;
    if (!parsed || typeof parsed !== "object") return EMPTY;
    return {
      introDone: parsed.introDone === true,
      id: typeof parsed.id === "string" && parsed.id ? parsed.id : EMPTY.id,
      // Validated rather than trusted: a stored length that is not one of the
      // three would index `ROUND` to `undefined` and deal a round of NaN
      // cards, which is a blank screen rather than an error.
      length: LENGTHS.includes(parsed.length as RoundLength)
        ? (parsed.length as RoundLength)
        : EMPTY.length,
    };
  } catch {
    return EMPTY;
  }
}

/* ── React-facing snapshot ───────────────────────────────────────────────
 * localStorage is client-only, so the focus is exposed as an external store on
 * exactly the pattern `daily.ts` uses: the server (and the first client
 * render) sees the default, and the real choice arrives on hydration without a
 * setState-in-effect round trip. Rendering the stored value on the server
 * instead would be a hydration mismatch on every reader who has ever picked a
 * deck. */

/** Stable default for server rendering — must keep its identity. */
export const SERVER_FOCUS: Stored = EMPTY;

let cached: Stored = EMPTY;
let cachedKey = "";
const listeners = new Set<() => void>();

/** Referentially stable snapshot — re-reads only when the values change. */
export function focusSnapshot(): Stored {
  const next = read();
  const key = `${next.id}:${next.length}:${next.introDone}`;
  if (key !== cachedKey) {
    cached = next;
    cachedKey = key;
  }
  return cached;
}

export function serverFocusSnapshot(): Stored {
  return SERVER_FOCUS;
}

export function subscribeFocus(onChange: () => void): () => void {
  listeners.add(onChange);
  // `storage` fires in *other* tabs, so a deck picked in one window updates
  // the board in the next. Same-tab writes go through `listeners`.
  if (typeof window !== "undefined") window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    if (typeof window !== "undefined") window.removeEventListener("storage", onChange);
  };
}

function write(next: Stored) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(next));
  } catch {
    // quota / private mode — the reader re-picks, nothing breaks
  }
  for (const l of listeners) l();
}

export function setFocusId(id: FocusId) {
  const cur = read();
  if (cur.id === id) return;
  write({ ...cur, id });
}

export function setRoundLength(length: RoundLength) {
  const cur = read();
  if (cur.length === length) return;
  write({ ...cur, length });
}

/** Remember that the introduction has happened. Called as the picker opens, so
 *  a reader who closes it is not asked again. */
export function markIntroDone() {
  const cur = read();
  if (cur.introDone) return;
  write({ ...cur, introDone: true });
}
