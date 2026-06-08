import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

const SKILLS = ["listening", "reading", "writing", "speaking"] as const;
type Skill = (typeof SKILLS)[number];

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

const round5 = (n: number) => Math.round(n * 2) / 2;

// GET /api/progress/scores — aggregate tests + drills into per-skill bands,
// accuracy, history, and a recent-activity feed.
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const [profileSnap, sessionsSnap] = await Promise.all([
      adminDb.collection("profiles").doc(user.uid).get(),
      adminDb
        .collection("practice_sessions")
        .where("user_id", "==", user.uid)
        .orderBy("completed_at", "desc")
        .limit(300)
        .get(),
    ]);

    const profile = profileSnap.exists ? profileSnap.data()! : {};
    const sessions = sessionsSnap.docs.map((d) => d.data());

    const skills: Record<
      Skill,
      { latestBand: number | null; bestBand: number | null; attempts: number; correct: number; total: number; lastAt: string | null }
    > = {
      listening: { latestBand: null, bestBand: null, attempts: 0, correct: 0, total: 0, lastAt: null },
      reading: { latestBand: null, bestBand: null, attempts: 0, correct: 0, total: 0, lastAt: null },
      writing: { latestBand: null, bestBand: null, attempts: 0, correct: 0, total: 0, lastAt: null },
      speaking: { latestBand: null, bestBand: null, attempts: 0, correct: 0, total: 0, lastAt: null },
    };

    const drills = { sessions: 0, correct: 0, total: 0, lastAt: null as string | null };
    const history: { date: string; module: string; band: number }[] = [];
    const recent: { module: string; label: string; band: number | null; correct: number | null; total: number | null; date: string | null }[] = [];

    let totalQuestions = 0;
    let totalCorrect = 0;
    let totalSeconds = 0;

    for (const s of sessions) {
      const mod: string = s.module ?? s.mode ?? "";
      const band = typeof s.band_estimate === "number" ? s.band_estimate : null;
      const correct = typeof s.correct_count === "number" ? s.correct_count : 0;
      const total = typeof s.total_questions === "number" ? s.total_questions : 0;
      const date: string | null = typeof s.completed_at === "string" ? s.completed_at : null;

      totalQuestions += total;
      totalCorrect += correct;
      totalSeconds += typeof s.time_spent_seconds === "number" ? s.time_spent_seconds : 0;

      if (mod === "drill") {
        drills.sessions += 1;
        drills.correct += correct;
        drills.total += total;
        if (!drills.lastAt && date) drills.lastAt = date;
      } else if (mod in skills) {
        const sk = skills[mod as Skill];
        sk.attempts += 1;
        sk.correct += correct;
        sk.total += total;
        if (!sk.lastAt && date) sk.lastAt = date;
        if (band != null) {
          if (sk.latestBand == null) sk.latestBand = band;
          sk.bestBand = sk.bestBand == null ? band : Math.max(sk.bestBand, band);
          if (date) history.push({ date, module: mod, band });
        }
      }

      if (recent.length < 10) {
        recent.push({
          module: mod,
          label: s.topic ?? mod ?? "Practice",
          band,
          correct: total > 0 ? correct : null,
          total: total > 0 ? total : null,
          date,
        });
      }
    }

    history.reverse();

    const sectionBands = SKILLS.map((k) => skills[k].latestBand).filter((b): b is number => b != null);
    const overallBand = sectionBands.length ? round5(sectionBands.reduce((a, b) => a + b, 0) / sectionBands.length) : null;

    return NextResponse.json({
      overallBand,
      targetBand: typeof profile.targetBand === "number" ? profile.targetBand : null,
      streak: profile.streak || 0,
      skills,
      drills: { ...drills, accuracy: drills.total > 0 ? Math.round((drills.correct / drills.total) * 100) : null },
      totals: {
        sessions: sessions.length,
        questions: totalQuestions,
        correct: totalCorrect,
        accuracy: totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : null,
        minutes: Math.round(totalSeconds / 60),
      },
      history,
      recent,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
