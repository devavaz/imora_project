/**
 * The grammar review schedule — one document per reader.
 *
 * Deliberately its own collection rather than a field on `profiles`. That
 * document is the hot one: `home-data` reads it on every dashboard load and the
 * hourly Telegram cron pages through every profile to decide who is due, so a
 * map that grows to ~400 entries has no business riding along. `planner_canvas`
 * was split out for exactly this reason.
 *
 * Shaped after `/api/vocab/progress`, and for the same reasons: the client
 * computes the next box (the scheduling core is pure and shared), batches a
 * whole set into one round trip, and the server merges last-write-wins inside a
 * transaction. Quota failures degrade to an empty map rather than a 500 —
 * losing a review schedule must never take the lesson down with it.
 */

import { NextResponse } from "next/server";

import { FieldValue, db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { isFirestoreQuotaError, isFirestoreTransientError } from "@/lib/firestore-errors";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import type { SrsEntry } from "@/lib/srs/leitner";

export const dynamic = "force-dynamic";

/**
 * Nodes the AI examiner named in a graded response, written from the grade
 * route and read back by the board.
 *
 * Server-written on purpose: a flag puts unanswered exercises into the review
 * deck, which is the one thing here that bypasses "only what has been answered
 * before". If a client could set it, the rule would be advisory.
 */
export interface FlaggedNode {
  /** When the grade that named it was produced. */
  at: number;
}

/** Bounded so a run of essays cannot turn the deck into the whole course. */
const MAX_FLAGGED = 12;

export function flaggedFrom(raw: unknown): Record<string, FlaggedNode> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, FlaggedNode> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!GRAMMAR_NODE_RE.test(k)) continue;
    const at = (v as { at?: unknown })?.at;
    if (typeof at !== "number" || !Number.isFinite(at)) continue;
    out[k] = { at };
  }
  // Newest first, then cut — an old flag the reader never acted on is the one
  // worth dropping.
  return Object.fromEntries(
    Object.entries(out)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, MAX_FLAGGED),
  );
}

const GRAMMAR_NODE_RE = /^[a-z0-9-]{1,64}$/;

const COLLECTION = "grammar_review";
/** One set is at most 8 exercises; a checkpoint 10. This is room to spare. */
const MAX_BATCH = 40;
/** `<nodeId>::<exerciseId>`, both of which are authored slugs. */
const KEY_RE = /^[a-z0-9-]{1,64}::[A-Za-z0-9_-]{1,96}$/;

function isEntry(v: unknown): v is SrsEntry {
  if (!v || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.box === "number" &&
    e.box >= 0 &&
    e.box <= 5 &&
    typeof e.dueAt === "number" &&
    Number.isFinite(e.dueAt) &&
    typeof e.lapses === "number" &&
    (e.state === "new" || e.state === "learning" || e.state === "mastered") &&
    typeof e.updatedAt === "number" &&
    Number.isFinite(e.updatedAt)
  );
}

export async function GET() {
  const user = await getUser();
  // Signed out is not an error here: the rail hides the tile, and the lesson
  // itself works without an account.
  // One shape on every path, so the client never branches on which it got.
  if (!user) return NextResponse.json({ entries: {}, flagged: {} });

  try {
    const snap = await db.collection(COLLECTION).doc(user.uid).get();
    const data = snap.data() ?? {};
    const raw = (data.entries ?? {}) as Record<string, unknown>;
    const entries: Record<string, SrsEntry> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (KEY_RE.test(k) && isEntry(v)) entries[k] = v;
    }
    return NextResponse.json({ entries, flagged: flaggedFrom(data.flagged) });
  } catch (e) {
    const quota = isFirestoreQuotaError(e);
    if (quota || isFirestoreTransientError(e)) {
      console.warn(
        `[grammar/review GET] degraded (${quota ? "quota" : "transient"}):`,
        e instanceof Error ? e.message : e,
      );
    } else {
      console.error("[grammar/review GET]", e);
    }
    return NextResponse.json({ entries: {}, flagged: {}, degraded: true });
  }
}

/** POST `{ entries: { "<node>::<exercise>": SrsEntry } }` — merge a finished set. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "grammar.review",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      entries?: Record<string, unknown>;
    };
    if (!body.entries || typeof body.entries !== "object") {
      return NextResponse.json({ error: "Bad request" }, { status: 400 });
    }

    const incoming: Record<string, SrsEntry> = {};
    for (const [k, v] of Object.entries(body.entries)) {
      if (!KEY_RE.test(k) || !isEntry(v)) continue;
      incoming[k] = {
        box: Math.max(0, Math.min(5, Math.floor(v.box))),
        dueAt: v.dueAt,
        lapses: Math.max(0, Math.floor(v.lapses)),
        state: v.state,
        updatedAt: v.updatedAt,
      };
      if (Object.keys(incoming).length >= MAX_BATCH) break;
    }
    if (Object.keys(incoming).length === 0) {
      return NextResponse.json({ ok: true, merged: 0 });
    }

    const ref = db.collection(COLLECTION).doc(user.uid);
    const merged = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = (snap.data()?.entries ?? {}) as Record<string, SrsEntry>;
      const next = { ...existing };
      let n = 0;
      for (const [k, v] of Object.entries(incoming)) {
        const cur = isEntry(next[k]) ? next[k] : null;
        // Last write wins by the client's own clock. Single-user data, and the
        // alternative — trusting the server clock — would let a stale tab
        // resurrect an entry the reader has since advanced.
        if (!cur || (v.updatedAt ?? 0) >= (cur.updatedAt ?? 0)) {
          next[k] = v;
          n++;
        }
      }
      tx.set(ref, { entries: next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return n;
    });

    return NextResponse.json({ ok: true, merged });
  } catch (e) {
    const quota = isFirestoreQuotaError(e);
    if (quota || isFirestoreTransientError(e)) {
      console.warn(
        `[grammar/review POST] degraded (${quota ? "quota" : "transient"}):`,
        e instanceof Error ? e.message : e,
      );
      // The reader finished the set; the lesson and its XP already landed.
      // Losing the schedule is a smaller failure than an error toast.
      return NextResponse.json({ ok: false, degraded: true });
    }
    console.error("[grammar/review POST]", e);
    return NextResponse.json({ error: "Could not save review progress" }, { status: 500 });
  }
}
