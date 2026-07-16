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

function isEntry(v: unknown): v is VocabProgressEntry {
  if (!v || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.box === "number" &&
    typeof e.dueAt === "number" &&
    typeof e.lapses === "number" &&
    (e.state === "new" || e.state === "learning" || e.state === "mastered") &&
    typeof e.updatedAt === "number"
  );
}

/** GET — full progress map (or filter by ?deckId=). Auth required. */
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
    // Never 500 this optional read — client falls back to localStorage.
    // Quota (code 8) is the usual cause in free-tier / exhausted projects.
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
 * POST — rate one card.
 * Body: { deckId, word, rating }
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "vocab.progress",
    limit: 120,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      deckId?: string;
      word?: string;
      rating?: string;
    };

    const deckId = typeof body.deckId === "string" ? body.deckId.trim() : "";
    const word = typeof body.word === "string" ? body.word.trim() : "";
    const rating = body.rating as VocabRating;

    if (!deckId || !word || !RATINGS.has(rating)) {
      return NextResponse.json(
        { error: "deckId, word, and rating (again|hard|good|easy) required" },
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
    // Client already wrote optimistically to localStorage — always ok to soft-succeed.
    if (isFirestoreQuotaError(e) || isFirestoreTransientError(e)) {
      console.warn(
        "[vocab/progress POST] degraded — local progress kept:",
        e instanceof Error ? e.message : e,
      );
      return NextResponse.json({ ok: true, degraded: true });
    }
    console.error("[vocab/progress POST]", e);
    // Still soft-succeed so the review session doesn't break mid-rating.
    return NextResponse.json({ ok: true, degraded: true });
  }
}
