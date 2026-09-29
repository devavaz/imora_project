import { NextResponse } from "next/server";
import { db, FieldValue } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import {
  AGGREGATES_COLLECTION,
  COMPLETED_EPISODES_DOC,
  MAX_COMPLETED_EPISODE_IDS,
} from "@/lib/aggregates";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

/**
 * Podcast episode completion — the account's copy of "which episodes are
 * finished", so the check is the same fact on every device the reader opens.
 *
 * The drills and tests aggregates are *derived*: `writePracticeSession` folds
 * them out of the session the runner posts anyway. An episode cannot work that
 * way — dictation records a session every few sentences, so "has a podcast
 * session" would light the check a third of the way through. So this one is
 * written explicitly, by the client, at the moment it shows the finish screen.
 *
 * Both verbs are best-effort by design. A learner who finishes an episode
 * offline keeps the local mark and pushes it on the next reconcile (the client
 * sends the ids the server has not heard of); a failed write here must never
 * be what a finished episode reports.
 */

const MAX_ID_LENGTH = 120;
/** One reconcile can carry a device's whole local backlog, not just today's. */
const MAX_IDS_PER_WRITE = 100;

function readIds(body: unknown): string[] {
  const b = (body ?? {}) as { id?: unknown; ids?: unknown };
  const raw = Array.isArray(b.ids) ? b.ids : b.id !== undefined ? [b.id] : [];
  return [
    ...new Set(
      raw
        .filter((v): v is string => typeof v === "string" && v.length > 0)
        .map((v) => v.slice(0, MAX_ID_LENGTH)),
    ),
  ].slice(0, MAX_IDS_PER_WRITE);
}

// GET /api/podcast/completed — the current user's finished episode ids, read
// from the single per-user aggregate doc. Anonymous callers get an empty set
// (not an error) so the hub renders normally without auth.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ ids: [], uid: null });
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "podcast.completed",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const snap = await db
      .collection("profiles")
      .doc(user.uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(COMPLETED_EPISODES_DOC)
      .get();

    const ids = snap.exists ? snap.data()?.ids : [];
    return NextResponse.json({
      ids: Array.isArray(ids) ? ids.filter((d) => typeof d === "string") : [],
      // Whose list this is — see the note in /api/drills/completed. It matters
      // most here: this is the list a client pushes to.
      uid: user.uid,
    });
  } catch {
    // Best-effort: a read failure just means no checkmarks, never an error page.
    return NextResponse.json({ ids: [], uid: user.uid });
  }
}

// POST /api/podcast/completed { id } | { ids } — mark episodes finished.
// Idempotent: arrayUnion, so re-finishing an episode is a no-op rather than a
// duplicate. Awards nothing — XP and accuracy come from the practice session
// the same screens record, and a checkmark is not practice history.
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "podcast.completed.post",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const ids = readIds(await req.json().catch(() => null));
    if (ids.length === 0) return apiBadRequest("No episode id");

    const ref = db
      .collection("profiles")
      .doc(user.uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(COMPLETED_EPISODES_DOC);

    const updatedAt = new Date().toISOString();
    const snap = await ref.get();
    const existing = (snap.exists ? (snap.data()?.ids as string[]) : []) ?? [];

    if (existing.length + ids.length > MAX_COMPLETED_EPISODE_IDS) {
      // arrayUnion cannot drop the oldest, so past the cap the list is
      // rewritten: newest union, oldest overflow trimmed. The same trim
      // `writePracticeSession` makes for completed drills. Re-read under the
      // row lock: this replaces the whole list, so a concurrent mark landing
      // between the read above and this write would otherwise be erased.
      await db.runTransaction(async (tx) => {
        const locked = await tx.get(ref);
        const current = (locked.exists ? (locked.data()?.ids as string[]) : []) ?? [];
        const merged = [...new Set([...current, ...ids])].slice(
          -MAX_COMPLETED_EPISODE_IDS,
        );
        tx.set(ref, { ids: merged, updatedAt }, { merge: true });
      });
    } else {
      await ref.set(
        { ids: FieldValue.arrayUnion(...ids), updatedAt },
        { merge: true },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, "Could not save episode completion");
  }
}
