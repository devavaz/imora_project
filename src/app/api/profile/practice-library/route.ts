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

export interface SubTopicStat {
  total: number;
  correct: number;
  lastAt: string | null;
}

export interface PracticeLibraryPayload {
  bySubTopic: Record<string, SubTopicStat>;
  byTopic: Record<string, { total: number; correct: number }>;
  lastPracticed: { subTopic: string | null; topic: string | null; at: string } | null;
  overallAccuracy: number | null;
  totalAttempted: number;
  streak: number;
}

// GET /api/profile/practice-library — aggregates question_progress by sub-topic
// for the signed-in user. Powers the /practice/questions library page (signal-
// sorted taxonomy + "what to practice next" recommendations).
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) {
    // Public-ish: return an empty-but-shaped payload so the page still renders
    // for unauthenticated visitors browsing the catalog.
    const empty: PracticeLibraryPayload = {
      bySubTopic: {},
      byTopic: {},
      lastPracticed: null,
      overallAccuracy: null,
      totalAttempted: 0,
      streak: 0,
    };
    return NextResponse.json(empty);
  }

  const limited = checkRateLimit(callerKey(req, user.uid), {
    scope: "practice-library",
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

    const bySubTopic: Record<string, SubTopicStat> = {};
    const byTopic: Record<string, { total: number; correct: number }> = {};
    let totalCorrect = 0;
    let totalAttempted = 0;
    let lastPracticed: PracticeLibraryPayload["lastPracticed"] = null;

    for (const doc of progressSnap.docs) {
      const p = doc.data() as {
        subTopic?: string | null;
        topic?: string | null;
        correct?: boolean;
        attempted_at?: string;
      };

      const sub = (p.subTopic || "").trim();
      const topic = (p.topic || "").trim();
      const at = p.attempted_at || null;
      const ok = p.correct === true;

      totalAttempted++;
      if (ok) totalCorrect++;

      if (sub) {
        const bucket = bySubTopic[sub] ?? { total: 0, correct: 0, lastAt: null };
        bucket.total++;
        if (ok) bucket.correct++;
        // attempted_at is sorted desc, so the first time we see this subTopic is
        // the most recent attempt — only update if not already set.
        if (!bucket.lastAt && at) bucket.lastAt = at;
        bySubTopic[sub] = bucket;
      }

      if (topic) {
        const bucket = byTopic[topic] ?? { total: 0, correct: 0 };
        bucket.total++;
        if (ok) bucket.correct++;
        byTopic[topic] = bucket;
      }

      // First doc (most-recent) becomes lastPracticed.
      if (!lastPracticed && at) {
        lastPracticed = { subTopic: sub || null, topic: topic || null, at };
      }
    }

    const overallAccuracy =
      totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : null;
    const streak: number = profileSnap.exists ? profileSnap.data()?.streak ?? 0 : 0;

    const payload: PracticeLibraryPayload = {
      bySubTopic,
      byTopic,
      lastPracticed,
      overallAccuracy,
      totalAttempted,
      streak,
    };
    return NextResponse.json(payload);
  } catch (error) {
    console.error("[/api/profile/practice-library]", error);
    return NextResponse.json(
      { error: (error as Error).message || "Internal Server Error" },
      { status: 500 },
    );
  }
}
