import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { isFirestoreQuotaError } from "@/lib/firestore-errors";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { normalizeWordKey, type SavedWord } from "@/lib/vocab/saved";

export const dynamic = "force-dynamic";

const MAX_SAVED = 500;

function sanitizeWord(body: Record<string, unknown>): SavedWord | null {
  const word = typeof body.word === "string" ? body.word.trim() : "";
  if (!word || word.length > 80) return null;

  const str = (k: string, max: number, fallback = "") => {
    const v = body[k];
    if (typeof v !== "string") return fallback;
    return v.trim().slice(0, max);
  };

  let collocations: string[] = [];
  if (Array.isArray(body.collocations)) {
    collocations = body.collocations
      .filter((c): c is string => typeof c === "string")
      .map((c) => c.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 8);
  }

  return {
    word,
    ipa: str("ipa", 80),
    pos: str("pos", 40, "—"),
    band: str("band", 24, "Band 7+"),
    definition: str("definition", 500),
    example: str("example", 500),
    collocations,
    sourceDeckId:
      typeof body.sourceDeckId === "string" ? body.sourceDeckId.slice(0, 64) : null,
    savedAt: Date.now(),
  };
}

function mapToList(words: Record<string, SavedWord> | undefined): SavedWord[] {
  if (!words || typeof words !== "object") return [];
  return Object.values(words)
    .filter((w) => w && typeof w.word === "string")
    .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
}

/** GET — list saved words (newest first). Guests get []. */
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ words: [] as SavedWord[] });

  try {
    const snap = await adminDb.collection("vocab_saved").doc(user.uid).get();
    const words = mapToList(snap.data()?.words as Record<string, SavedWord> | undefined);
    return NextResponse.json({ words });
  } catch (e) {
    if (isFirestoreQuotaError(e)) {
      console.warn("[vocab/saved GET] Firestore quota exceeded — empty list");
      return NextResponse.json({ words: [] as SavedWord[], degraded: true });
    }
    console.error("[vocab/saved GET]", e);
    return NextResponse.json({ error: "Failed to load saved words" }, { status: 500 });
  }
}

/** POST — save / update one word. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in to save words" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "vocab.saved",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const entry = sanitizeWord(body);
    if (!entry) {
      return NextResponse.json({ error: "Valid word required" }, { status: 400 });
    }

    const key = normalizeWordKey(entry.word);
    const ref = adminDb.collection("vocab_saved").doc(user.uid);

    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = (snap.data()?.words ?? {}) as Record<string, SavedWord>;
      const count = Object.keys(existing).length;
      if (!existing[key] && count >= MAX_SAVED) {
        throw new Error("LIMIT");
      }
      // Keep original savedAt on update
      const prev = existing[key];
      const next: SavedWord = {
        ...entry,
        savedAt: prev?.savedAt ?? entry.savedAt,
      };
      tx.set(
        ref,
        {
          words: { ...existing, [key]: next },
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    return NextResponse.json({ ok: true, word: entry.word });
  } catch (e) {
    if (e instanceof Error && e.message === "LIMIT") {
      return NextResponse.json(
        { error: `You can save up to ${MAX_SAVED} words` },
        { status: 400 },
      );
    }
    if (isFirestoreQuotaError(e)) {
      console.warn("[vocab/saved POST] Firestore quota exceeded — local only");
      return NextResponse.json({ ok: true, degraded: true });
    }
    console.error("[vocab/saved POST]", e);
    return NextResponse.json({ error: "Failed to save word" }, { status: 500 });
  }
}

/** DELETE — ?word=... */
export async function DELETE(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const word = new URL(req.url).searchParams.get("word")?.trim() ?? "";
  if (!word) return NextResponse.json({ error: "word required" }, { status: 400 });

  try {
    const key = normalizeWordKey(word);
    const ref = adminDb.collection("vocab_saved").doc(user.uid);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ ok: true });
    await ref.update({
      [`words.${key}`]: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[vocab/saved DELETE]", e);
    return NextResponse.json({ error: "Failed to remove word" }, { status: 500 });
  }
}
