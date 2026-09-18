import "server-only";

/**
 * Minting and reading share cards.
 *
 * ## The whole point is that the browser cannot write the numbers
 *
 * A share card is social proof. "Imora says this person scored band 8" is
 * worth exactly nothing the moment a `curl` can mint one, and worse than
 * nothing once a forged card is circulating with our name on it. So the
 * request says *which* result to publish and never *what it was*:
 *
 *     POST /api/share/result { sessionKey: "reading:cambridge-19/test-3:full" }
 *
 * and every figure on the card is read out of `profiles/{uid}/aggregates/
 * recent` — the materialised view `writePracticeSession` writes inside the
 * same transaction that scores the paper. A key for a session this account
 * never sat matches nothing and mints nothing.
 *
 * This is the `grade-band-receipt.ts` argument in a second place: the band is
 * not the problem, the band *travelling through the browser* is.
 *
 * ## Why `recent` and not `practice_sessions`
 *
 * It is one document read rather than a query, it is already the read path
 * for the dashboard and `/api/drills/accuracy`, and it carries every field a
 * card needs (`module`, `band_estimate`, `correct_count`, `total_questions`,
 * `source`, `activity_type`). The 50-session cap means only recent results
 * are shareable, which is the behaviour you would choose anyway: a share
 * button on a paper sat four months ago is a feature nobody asked for.
 *
 * ## One card per result, not one per press
 *
 * Pressing share twice must not mint two tokens. The second press would
 * otherwise produce a second URL for the same paper, so a learner who shared,
 * closed the sheet and shared again would have posted two links that count
 * separately and revoke separately. The owner's index doc maps a session key
 * to the token already minted for it.
 */

import { db, FieldValue } from "@/lib/db";
import { AGGREGATES_COLLECTION, RECENT_DOC, type SessionFingerprint } from "@/lib/aggregates";
import { getOrCreateInviteCode } from "@/lib/invites/server";
import { makeShareToken, isValidShareToken } from "./codes";
import type { SharedResult, SharedResultModule } from "./types";

/** `shared_results/{token}` — the public document the card renders from. */
const SHARES = "shared_results";

/**
 * `profiles/{uid}/aggregates/shared_index` — `{ [sessionKey]: token }`.
 *
 * An aggregate doc rather than a query for the same reason `completed_tests`
 * is one: "have I already shared this?" is asked on every submit and must not
 * cost a scan.
 */
const SHARE_INDEX_DOC = "shared_index";

/** Cards one account may mint. Bounds a script that submits in a loop. */
export const MAX_SHARES_PER_ACCOUNT = 200;

export type ShareableSession = {
  module: SharedResultModule;
  band: number | null;
  correct: number;
  total: number;
  moduleLabel: string;
  testLabel: string;
};

/**
 * A session key as `/api/exams/submit` mints it: `module:source:activityType`.
 *
 * Split on the *first* and *last* colon rather than on every one — a source is
 * `bookId/test-N` and a book id is free to contain a colon. Returns null on
 * anything that is not the three-part shape, so a hand-written key never
 * reaches the lookup below.
 */
export function parseSessionKey(
  raw: unknown,
): { module: SharedResultModule; source: string; activityType: string } | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 300) return null;
  const first = raw.indexOf(":");
  const last = raw.lastIndexOf(":");
  if (first < 1 || last <= first) return null;

  // `mod`, not `module`: Next forbids binding that name (it shadows the
  // CommonJS `module` and breaks the bundler's own transform).
  const mod = raw.slice(0, first);
  if (mod !== "reading" && mod !== "listening") return null;

  const source = raw.slice(first + 1, last);
  const activityType = raw.slice(last + 1);
  if (!source || !activityType) return null;

  return { module: mod, source, activityType };
}

/**
 * Turn the session the learner actually sat into the card's figures, or null
 * when this account has no such session.
 *
 * `bookLabel` is passed in rather than derived here: the human name of a book
 * ("Cambridge 19") lives in the Cambridge catalogue, and importing that into
 * a module every share write touches would pull the book index into the
 * route's chunk for one string. The caller already has it on screen.
 */
export function shareableFromRecent(
  sessions: readonly SessionFingerprint[],
  key: { module: SharedResultModule; source: string; activityType: string },
  labels: { moduleLabel: string; testLabel: string },
): ShareableSession | null {
  // Newest first, so the first match is the sitting just finished — a retake
  // shares the attempt that produced the card, not the original.
  const hit = sessions.find(
    (s) =>
      s.module === key.module &&
      s.source === key.source &&
      (s.activity_type ?? "") === key.activityType &&
      !s.incomplete,
  );
  if (!hit) return null;

  const total = Number(hit.total_questions);
  const correct = Number(hit.correct_count);
  if (!Number.isFinite(total) || total <= 0) return null;
  if (!Number.isFinite(correct) || correct < 0 || correct > total) return null;

  const rawBand = hit.band_estimate;
  const band =
    typeof rawBand === "number" && Number.isFinite(rawBand) && rawBand > 0 && rawBand <= 9
      ? rawBand
      : null;

  return {
    module: key.module,
    band,
    correct,
    total,
    moduleLabel: labels.moduleLabel,
    testLabel: labels.testLabel,
  };
}

function indexRef(uid: string) {
  return db.collection("profiles").doc(uid).collection(AGGREGATES_COLLECTION).doc(SHARE_INDEX_DOC);
}

function recentRef(uid: string) {
  return db.collection("profiles").doc(uid).collection(AGGREGATES_COLLECTION).doc(RECENT_DOC);
}

/**
 * Publish a card for a session this account really sat, or return null.
 *
 * `name` is resolved by the caller from the *profile*, never from the request
 * body — a name in the body would let anybody publish a card under somebody
 * else's name.
 */
export async function createSharedResult(opts: {
  uid: string;
  sessionKey: string;
  moduleLabel: string;
  testLabel: string;
  name: string;
}): Promise<SharedResult | null> {
  const key = parseSessionKey(opts.sessionKey);
  if (!key) return null;

  const [recentSnap, indexSnap] = await Promise.all([
    recentRef(opts.uid).get(),
    indexRef(opts.uid).get(),
  ]);

  const index = (indexSnap.data() ?? {}) as Record<string, unknown>;
  const existingToken = index[opts.sessionKey];

  // Already shared: hand back the same card rather than minting a second URL
  // for one paper.
  if (typeof existingToken === "string" && isValidShareToken(existingToken)) {
    const existing = await getSharedResult(existingToken);
    if (existing && existing.ownerUid === opts.uid) return existing;
  }

  if (Object.keys(index).length >= MAX_SHARES_PER_ACCOUNT) return null;

  const sessions = (recentSnap.data()?.sessions ?? []) as SessionFingerprint[];
  const shareable = shareableFromRecent(Array.isArray(sessions) ? sessions : [], key, {
    moduleLabel: opts.moduleLabel,
    testLabel: opts.testLabel,
  });
  if (!shareable) return null;

  const token = makeShareToken(cryptoRandom);
  const inviteCode = await getOrCreateInviteCode(opts.uid);

  const record: SharedResult = {
    token,
    ownerUid: opts.uid,
    inviteCode,
    module: shareable.module,
    band: shareable.band,
    correct: shareable.correct,
    total: shareable.total,
    testLabel: shareable.testLabel.slice(0, 120),
    moduleLabel: shareable.moduleLabel.slice(0, 120),
    name: opts.name.slice(0, 40),
    createdAt: new Date().toISOString(),
    views: 0,
  };

  await db.collection(SHARES).doc(token).set(record);
  // Index second: a card with no index entry costs a duplicate on the next
  // press, a card that is indexed but does not exist is a dead link.
  await indexRef(opts.uid).set({ [opts.sessionKey]: token }, { merge: true });

  return record;
}

export async function getSharedResult(token: string): Promise<SharedResult | null> {
  if (!isValidShareToken(token)) return null;
  const snap = await db.collection(SHARES).doc(token).get();
  if (!snap.exists) return null;
  return (snap.data() ?? null) as SharedResult | null;
}

/**
 * Take a card down. Owner only.
 *
 * The index entry goes with it, so re-sharing the same paper afterwards mints
 * a *new* token — a revoked link stays dead rather than coming back to life
 * for whoever still has it.
 */
export async function deleteSharedResult(uid: string, token: string): Promise<boolean> {
  const existing = await getSharedResult(token);
  if (!existing || existing.ownerUid !== uid) return false;

  await db.collection(SHARES).doc(token).delete();

  const snap = await indexRef(uid).get();
  const index = { ...((snap.data() ?? {}) as Record<string, unknown>) };
  for (const [key, value] of Object.entries(index)) {
    if (value === token) delete index[key];
  }
  await indexRef(uid).set(index);

  return true;
}

/**
 * Count an open, fire-and-forget.
 *
 * Deliberately not awaited by the page and deliberately not transactional: a
 * lost view is a rounding error on a vanity counter, and making a stranger's
 * page load wait on a write — or contend on a row with every other reader of
 * a link that just went into a 200-person group chat — trades the thing that
 * matters for the thing that does not.
 */
export async function countShareView(token: string): Promise<void> {
  if (!isValidShareToken(token)) return;
  try {
    await db.collection(SHARES).doc(token).set({ views: FieldValue.increment(1) }, { merge: true });
  } catch {
    // A card that cannot count is still a card.
  }
}

/** CSPRNG float in [0,1). `Math.random` must never mint a share token. */
function cryptoRandom(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}
