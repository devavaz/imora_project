import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { isFirestoreQuotaError, isFirestoreTransientError } from "@/lib/firestore-errors";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import {
  applyRating,
  wordKey,
  type VocabProgressEntry,
  type VocabRating,
} from "@/lib/vocab/srs";

export const dynamic = "force-dynamic";

const RATINGS = new Set<VocabRating>(["again", "hard", "good", "easy"]);
/** Max entries per batch flush — keeps payload + transaction small. */
const MAX_BATCH = 80;

function isEntry(v: unknown): v is VocabProgressEntry {
  if (!v || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.box === "number" &&
    e.box >= 0 &&
    e.box <= 5 &&
    typeof e.dueAt === "number" &&
    typeof e.lapses === "number" &&
    (e.state === "new" || e.state === "learning" || e.state === "mastered") &&
    typeof e.updatedAt === "number"
  );
}

/** GET — full progress map (or filter by ?deckId=). Soft-fails on quota. */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ entries: {} });

  const deckId = new URL(req.url).searchParams.get("deckId");

  try {
    const snap = await adminDb.collection("vocab_progress").doc(user.uid).get();
    const raw = (snap.data()?.entries ?? {}) as Record<string, unknown>;
    const entries: Record<string, VocabProgressEntry> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!isEntry(v)) continue;
      if (deckId && !k.startsWith(`${deckId}:`)) continue;
      entries[k] = v;
    }
    return NextResponse.json({ entries });
  } catch (e) {
    const quota = isFirestoreQuotaError(e);
    const soft = quota || isFirestoreTransientError(e);
    if (soft) {
      console.warn(
        `[vocab/progress GET] degraded (${quota ? "quota" : "transient"}):`,
        e instanceof Error ? e.message : e,
      );
    } else {
      console.error("[vocab/progress GET]", e);
    }
    return NextResponse.json({ entries: {}, degraded: true });
  }
}

/**
 * POST — sync progress (cost-efficient).
 *
 * Preferred batch body (one Firestore read+write for many cards):
 *   { entries: { "deckId:word": { box, dueAt, lapses, state, updatedAt }, ... } }
 *
 * Legacy single-rating body (still supported):
 *   { deckId, word, rating }
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "vocab.progress",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      entries?: Record<string, unknown>;
      deckId?: string;
      word?: string;
      rating?: string;
    };

    // ── Batch merge (client-computed SRS state) ──
    if (body.entries && typeof body.entries === "object") {
      const incoming: Record<string, VocabProgressEntry> = {};
      for (const [k, v] of Object.entries(body.entries)) {
        if (typeof k !== "string" || k.length > 120 || !k.includes(":")) continue;
        if (!isEntry(v)) continue;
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

      const ref = adminDb.collection("vocab_progress").doc(user.uid);
      const mergedCount = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const existing = (snap.data()?.entries ?? {}) as Record<string, VocabProgressEntry>;
        const next = { ...existing };
        let n = 0;
        for (const [k, v] of Object.entries(incoming)) {
          const cur = isEntry(next[k]) ? next[k] : null;
          // Last-write-wins by updatedAt (client clock; good enough for single-user primary)
          if (!cur || (v.updatedAt ?? 0) >= (cur.updatedAt ?? 0)) {
            next[k] = v;
            n++;
          }
        }
        tx.set(
          ref,
          { entries: next, updatedAt: FieldValue.serverTimestamp() },
          { merge: true },
        );
        return n;
      });

      return NextResponse.json({ ok: true, merged: mergedCount });
    }

    // ── Legacy single rating ──
    const deckId = typeof body.deckId === "string" ? body.deckId.trim() : "";
    const word = typeof body.word === "string" ? body.word.trim() : "";
    const rating = body.rating as VocabRating;

    if (!deckId || !word || !RATINGS.has(rating)) {
      return NextResponse.json(
        {
          error:
            "Send { entries: { key: entry } } batch or { deckId, word, rating }",
        },
        { status: 400 },
      );
    }

    const key = wordKey(deckId, word);
    const ref = adminDb.collection("vocab_progress").doc(user.uid);

    const entry = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const entries = (snap.data()?.entries ?? {}) as Record<string, VocabProgressEntry>;
      const prev = isEntry(entries[key]) ? entries[key] : null;
      const next = applyRating(prev, rating);
      tx.set(
        ref,
        {
          entries: { ...entries, [key]: next },
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      return next;
    });

    return NextResponse.json({ ok: true, key, entry });
  } catch (e) {
    if (isFirestoreQuotaError(e) || isFirestoreTransientError(e)) {
      console.warn(
        "[vocab/progress POST] degraded — local progress kept:",
        e instanceof Error ? e.message : e,
      );
      return NextResponse.json({ ok: true, degraded: true });
    }
    console.error("[vocab/progress POST]", e);
    return NextResponse.json({ ok: true, degraded: true });
  }
}
