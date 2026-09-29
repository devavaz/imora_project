import "server-only";

/**
 * Reading a learner's recent practice: one document, not a query.
 *
 * `profiles/{uid}/aggregates/recent` is the materialised view of their last
 * `RECENT_SESSIONS_LIMIT` sessions that `POST /api/sessions` maintains on
 * write (see `aggregates.ts`). Every reader that only needs *when, what and
 * how well* should come through here: the alternative is a 50-row
 * `practice_sessions` query whose rows carry `details` — the answers, the
 * essay text, the transcript — which is the bulk of the bytes and none of
 * what a dashboard or a timeline draws.
 *
 * A learner who has never had the doc written (they predate it) gets the
 * query once, and the doc is written back so the next read is the cheap one.
 */

import { db } from "@/lib/db";
import {
  AGGREGATES_COLLECTION,
  RECENT_DOC,
  RECENT_SESSIONS_LIMIT,
  SKILLS_DOC,
  toFingerprint,
  type SessionFingerprint,
} from "@/lib/aggregates";
import { computeSkillStats } from "@/lib/skill-stats";

function aggregates(uid: string) {
  return db.collection("profiles").doc(uid).collection(AGGREGATES_COLLECTION);
}

/**
 * Build the recent-sessions doc from `practice_sessions` and write it (and
 * the skills mirror beside it) back, without waiting on either write — the
 * caller has what it needs, and a failed backfill only means the next read
 * backfills again.
 */
export async function backfillRecentSessions(uid: string): Promise<SessionFingerprint[]> {
  const snap = await db
    .collection("practice_sessions")
    .where("user_id", "==", uid)
    .orderBy("completed_at", "desc")
    .limit(RECENT_SESSIONS_LIMIT)
    .get();
  const sessions = snap.docs.map((d) => toFingerprint(d.data()));
  aggregates(uid)
    .doc(RECENT_DOC)
    .set({ sessions, updatedAt: new Date().toISOString() })
    .catch((e) => console.error("recent-sessions backfill failed:", e));
  aggregates(uid)
    .doc(SKILLS_DOC)
    .set(computeSkillStats(sessions))
    .catch((e) => console.error("skills backfill failed:", e));
  return sessions;
}

/** The learner's recent sessions, newest first. One primary-key read. */
export async function readRecentSessions(uid: string): Promise<SessionFingerprint[]> {
  const doc = await aggregates(uid).doc(RECENT_DOC).get();
  if (!doc.exists) return backfillRecentSessions(uid);
  return (doc.data()?.sessions as SessionFingerprint[] | undefined) ?? [];
}
