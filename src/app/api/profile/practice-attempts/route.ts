import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    return await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch {
    return null;
  }
}

export interface PracticeAttempt {
  id: string;
  correct: boolean;
  // Latest attempt timestamp (ISO).
  at: string | null;
}

export interface PracticeAttemptsPayload {
  attempted: PracticeAttempt[];
  savedIds: string[];
}

// GET /api/profile/practice-attempts — returns the user's question_progress
// flattened to one row per question_id (latest attempt wins) plus their saved
// (bookmarked) question IDs. Used by the practice page to apply
// "show previous attempts / completed / answer status / saved" filters.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) {
    // Anonymous users — return empty payload so the page still works.
    const empty: PracticeAttemptsPayload = { attempted: [], savedIds: [] };
    return NextResponse.json(empty);
  }

  const limited = checkRateLimit(callerKey(req, user.uid), {
    scope: "practice-attempts",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const [progressSnap, profileSnap] = await Promise.all([
      adminDb
        .collection("question_progress")
        .where("user_id", "==", user.uid)
        .orderBy("attempted_at", "desc")
        .limit(2000)
        .get(),
      adminDb.collection("profiles").doc(user.uid).get(),
    ]);

    // Collapse to latest-attempt-per-question. Snapshot is ordered desc, so
    // the first time we see an id is the most recent.
    const seen = new Set<string>();
    const attempted: PracticeAttempt[] = [];
    for (const d of progressSnap.docs) {
      const p = d.data() as {
        question_id?: string | number;
        correct?: boolean;
        attempted_at?: string;
      };
      const id = p.question_id !== undefined && p.question_id !== null
        ? String(p.question_id)
        : null;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      attempted.push({
        id,
        correct: p.correct === true,
        at: p.attempted_at ?? null,
      });
    }

    const profileBookmarks: Array<{ id?: string | number }> = profileSnap.exists
      ? (profileSnap.data()?.bookmarks ?? [])
      : [];
    const savedIds = profileBookmarks
      .map((b) => (b?.id !== undefined && b?.id !== null ? String(b.id) : null))
      .filter((x): x is string => !!x);

    const payload: PracticeAttemptsPayload = { attempted, savedIds };
    return NextResponse.json(payload);
  } catch (err) {
    console.error("[/api/profile/practice-attempts]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}
