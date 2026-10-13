import { NextResponse } from "next/server";
import { FieldValue } from "@/lib/db";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { isFirestoreQuotaError, isFirestoreTransientError } from "@/lib/firestore-errors";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import {
  applyRating,
  migrateProgressKeys,
  wordKey,
  type VocabProgressEntry,
  type VocabRating,
} from "@/lib/vocab/srs";

export const dynamic = "force-dynamic";

const RATINGS = new Set<VocabRating>(["again", "hard", "good", "easy"]);
/** Max entries per batch flush — keeps payload + transaction small. */
const MAX_BATCH = 80;
/**
 * Ceiling on distinct words one account tracks. The whole map is one document,
 * read and rewritten on every sync, and its keys are client-chosen — so without
 * a ceiling it grows by a batch per request for as long as someone sends them.
 * Several times the corpus (~3,300 words) plus saved words and legacy keys.
 */
const MAX_ENTRIES = 20_000;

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

/** GET — full progress map. Soft-fails on quota. */
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ entries: {} });

  try {
    const snap = await db.collection("vocab_progress").doc(user.uid).get();
    const raw = (snap.data()?.entries ?? {}) as Record<string, unknown>;
    const entries: Record<string, VocabProgressEntry> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!isEntry(v)) continue;
      entries[k] = v;
    }
    // Documents written before progress went deck-independent still hold
    // `deckId:word` keys; collapse them on read. The stored copy converges as
    // the client flushes the new `w:word` keys back.
    return NextResponse.json({ entries: migrateProgressKeys(entries) });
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
 *   { entries: { "w:word": { box, dueAt, lapses, state, updatedAt }, ... } }
 *
 * Legacy single-rating body (still supported):
 *   { deckId, word, rating }  (deckId ignored — progress is per word)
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

      const ref = db.collection("vocab_progress").doc(user.uid);
      const mergedCount = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const existing = (snap.data()?.entries ?? {}) as Record<string, VocabProgressEntry>;
        const next = { ...existing };
        let size = Object.keys(next).length;
        let n = 0;
        for (const [k, v] of Object.entries(incoming)) {
          const cur = isEntry(next[k]) ? next[k] : null;
          // Full: words already tracked still update, new ones are dropped.
          if (!(k in next)) {
            if (size >= MAX_ENTRIES) continue;
            size++;
          }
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
    const word = typeof body.word === "string" ? body.word.trim().slice(0, 80) : "";
    const rating = body.rating as VocabRating;

    if (!word || !RATINGS.has(rating)) {
      return NextResponse.json(
        {
          error:
            "Send { entries: { key: entry } } batch or { word, rating }",
        },
        { status: 400 },
      );
    }

    const key = wordKey(word);
    const ref = db.collection("vocab_progress").doc(user.uid);

    const entry = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const entries = (snap.data()?.entries ?? {}) as Record<string, VocabProgressEntry>;
      const prev = isEntry(entries[key]) ? entries[key] : null;
      const next = applyRating(prev, rating);
      if (!(key in entries) && Object.keys(entries).length >= MAX_ENTRIES) return next;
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
