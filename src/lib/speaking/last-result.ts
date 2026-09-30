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

interface DrillResult {
  /** ms epoch. */
  at: number;
  correct: number;
  outOf: number;
  /** What is being counted — "bullets", "script words", "full slots". */
  unit: string;
}

type ResultMap = Readonly<Record<string, DrillResult>>;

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

function getSnapshot(): ResultMap {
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
