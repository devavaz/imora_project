"use client";

/**
 * The last thing each speaking drill proved about this reader, on this device.
 *
 * The hub can only route someone to the right drill if it knows something
 * about them, and until now it knew nothing: six identical invitations, in a
 * fixed order, for a reader on their fortieth visit as much as their first.
 *
 * Device-local on purpose, and not a thin client for the practice log. The
 * server already has these sessions — the receipt writes them — but reading
 * them back would mean an authenticated round trip before the hub can render
 * its first useful sentence, a loading state on a page whose whole job is to
 * get out of the way, and nothing at all for a signed-out reader, who is
 * exactly the person most likely to be looking at this page. What is stored
 * here is not a claim about anybody (no XP, no leaderboard, no streak) — it is
 * "you scored 4 of 8 on this two days ago", which is only worth anything on
 * the device you scored it on.
 *
 * Same external-store shape as `lib/lessons/local-done.ts`, for the same
 * reasons: the server snapshot is empty, the client snapshot is whatever is
 * stored, React reconciles the two with no setState cascade on mount, and it
 * syncs across tabs for free. `getSnapshot` caches the parsed object against
 * the raw string so the reference is stable while nothing has changed.
 */

const KEY = "imora:speaking:last:v1";

export interface DrillResult {
  /** ms epoch. */
  at: number;
  correct: number;
  outOf: number;
  /** What is being counted — "bullets", "script words", "full slots". */
  unit: string;
}

export type ResultMap = Readonly<Record<string, DrillResult>>;

const EMPTY: ResultMap = Object.freeze({});

function parse(raw: string | null): ResultMap {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return EMPTY;
    const out: Record<string, DrillResult> = {};
    for (const [slug, v] of Object.entries(parsed)) {
      const r = v as Partial<DrillResult>;
      if (
        typeof r?.at === "number" &&
        typeof r.correct === "number" &&
        typeof r.outOf === "number" &&
        r.outOf > 0 &&
        typeof r.unit === "string"
      ) {
        out[slug] = { at: r.at, correct: r.correct, outOf: r.outOf, unit: r.unit };
      }
    }
    return out;
  } catch {
    return EMPTY;
  }
}

let rawCache: string | null | undefined;
let value: ResultMap = EMPTY;
/** Fallback when localStorage throws (private mode, blocked storage). */
let memory: ResultMap | null = null;
const listeners = new Set<() => void>();

const emit = () => {
  for (const fn of listeners) fn();
};

const onStorage = (e: StorageEvent) => {
  if (e.key === null || e.key === KEY) {
    rawCache = undefined;
    emit();
  }
};

export function subscribe(onChange: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function getSnapshot(): ResultMap {
  if (memory) return memory;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== rawCache) {
    rawCache = raw;
    value = parse(raw);
  }
  return value;
}

export function getServerSnapshot(): ResultMap {
  return EMPTY;
}

/** Record a finished set. The newest result for a drill replaces the last. */
export function recordResult(slug: string, result: Omit<DrillResult, "at">) {
  const next = { ...getSnapshot(), [slug]: { ...result, at: Date.now() } };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    rawCache = undefined;
    // Storage took the write, so it is the record again — leaving `memory`
    // set would keep `getSnapshot` short-circuiting on the object from the
    // last failure, and every set finished after one full disk would stay
    // invisible until a reload.
    memory = null;
  } catch {
    memory = next;
  }
  emit();
}

/**
 * "2 days ago", and nothing finer.
 *
 * A drill result is not a timestamp anyone needs to the minute; what the
 * reader is asking is "is this still true of me?", which today / yesterday /
 * n days answers exactly. Computed from calendar days rather than elapsed
 * hours, so a set finished last night at 11pm reads "yesterday" this morning
 * rather than "today".
 */
export function agoLabel(at: number, now = Date.now()): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "last week";
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return "a while ago";
}
