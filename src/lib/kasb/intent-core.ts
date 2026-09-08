/**
 * What a reader thinks of each job, as a value both halves of the app can hold.
 *
 * Pure — no `"use client"`, no browser globals — so `/api/profile` can validate
 * a posted map with the same code the localStorage store parses one with.
 * `lib/admission/intake.ts` is the precedent: the sanitiser is the contract,
 * and it has to live where both sides can import it.
 *
 * The store in `intent.ts` stays the instant half. This is what makes the
 * account the truth, which is what that file said it was waiting for.
 */

export type Intent = "interested" | "goal" | "no";

export type IntentMap = Readonly<Record<string, Intent>>;

export const EMPTY_INTENTS: IntentMap = Object.freeze({});

const VALID = new Set<string>(["interested", "goal", "no"]);

/**
 * The profile document is read on every dashboard load, so this map cannot be
 * allowed to grow without bound. 240 is well past a third of the 823-job
 * corpus — past any real reader, and short of a script.
 */
export const MAX_INTENTS = 240;

/** A job id is a URL segment: lowercase, hyphenated, short. */
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/**
 * At the cap, keep the marks that mean something over the ones that mean
 * "hide this". A shelf of goals is worth more than a record of every plate the
 * reader waved away — and "no" is what accumulates, since it is the tap you
 * make while browsing rather than while choosing.
 */
function rank(intent: Intent): number {
  return intent === "no" ? 1 : 0;
}

export function sanitizeIntentMap(raw: unknown): IntentMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return EMPTY_INTENTS;

  const kept: Array<[string, Intent]> = [];
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!ID_RE.test(id)) continue;
    if (typeof value !== "string" || !VALID.has(value)) continue;
    kept.push([id, value as Intent]);
  }
  if (kept.length === 0) return EMPTY_INTENTS;

  // Insertion order is preserved unless the cap is hit; only the cap reorders,
  // and only by what a mark is worth.
  if (kept.length > MAX_INTENTS) {
    kept.sort((a, b) => rank(a[1]) - rank(b[1]));
    kept.length = MAX_INTENTS;
  }

  const out: Record<string, Intent> = {};
  for (const [id, value] of kept) out[id] = value;
  return out;
}

/**
 * Fold a device's marks into the account's.
 *
 * The local side wins a disagreement: it is the copy on the screen the reader
 * just tapped, and letting a stale account value overwrite it would undo a tap
 * in front of them. Neither side carries a timestamp — making this a true
 * last-write-wins would cost a stored date per job, for a conflict that needs
 * two devices and the same job to happen at all.
 */
export function mergeIntents(remote: IntentMap, local: IntentMap): IntentMap {
  return sanitizeIntentMap({ ...remote, ...local });
}

export function sameIntents(a: IntentMap, b: IntentMap): boolean {
  if (a === b) return true;
  const ak = Object.keys(a);
  if (ak.length !== Object.keys(b).length) return false;
  return ak.every((k) => a[k] === b[k]);
}

/**
 * The shortlist: what the reader chose, never what they dismissed.
 *
 * Goals first — "Maqsadim" is a decision and "Qiziq" is a maybe, so a card with
 * room for three rows should spend them on the decisions.
 */
export function shortlistIds(intents: IntentMap): string[] {
  const goals: string[] = [];
  const interested: string[] = [];
  for (const [id, value] of Object.entries(intents)) {
    if (value === "goal") goals.push(id);
    else if (value === "interested") interested.push(id);
  }
  return [...goals, ...interested];
}
