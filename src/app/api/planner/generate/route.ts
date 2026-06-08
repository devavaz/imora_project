import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { generatePlan, type PlanConfig, type Skill } from "@/lib/planner/plan";

export const dynamic = "force-dynamic";

const SKILLS: Skill[] = ["listening", "reading", "writing", "speaking"];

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

/** Lowest-accuracy skills from the user's practice history (for weighting). */
async function weakSkillsFor(uid: string): Promise<Skill[]> {
  try {
    const snap = await adminDb
      .collection("practice_sessions")
      .where("user_id", "==", uid)
      .orderBy("completed_at", "desc")
      .limit(300)
      .get();
    const agg: Record<string, { correct: number; total: number }> = {};
    snap.docs.forEach((d) => {
      const x = d.data() as Record<string, unknown>;
      const m = (x.module ?? x.mode) as string | undefined;
      if (!m || !SKILLS.includes(m as Skill)) return;
      const total = typeof x.total_questions === "number" ? x.total_questions : 0;
      const correct = typeof x.correct_count === "number" ? x.correct_count : 0;
      if (total <= 0) return;
      agg[m] = agg[m] ?? { correct: 0, total: 0 };
      agg[m].correct += correct;
      agg[m].total += total;
    });
    const scored = Object.entries(agg).map(([s, v]) => ({ skill: s as Skill, acc: v.correct / v.total }));
    if (scored.length === 0) return [];
    scored.sort((a, b) => a.acc - b.acc);
    return scored.slice(0, 2).map((s) => s.skill);
  } catch {
    return [];
  }
}

// POST /api/planner/generate — build a personalised 2-week plan, save it, return it.
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = (await req.json().catch(() => ({}))) as {
      includeWeekends?: boolean;
      intensity?: PlanConfig["intensity"];
      startDate?: string;
    };

    const profileSnap = await adminDb.collection("profiles").doc(user.uid).get();
    const profile = profileSnap.exists ? (profileSnap.data() as Record<string, unknown>) : {};
    const targetBand = typeof profile.targetBand === "number" ? profile.targetBand : null;
    const examDate = typeof profile.satTestDate === "string" ? profile.satTestDate : null;

    const weak = await weakSkillsFor(user.uid);

    const config: PlanConfig = {
      targetBand,
      examDate,
      includeWeekends: body.includeWeekends ?? false,
      intensity: body.intensity ?? "standard",
      startDate: body.startDate ?? new Date().toISOString().slice(0, 10),
      weeks: 2,
    };

    const tasks = generatePlan(config, weak);

    await adminDb.collection("study_plans").doc(user.uid).set(
      { config, tasks, weakSkills: weak, generated_at: new Date().toISOString() },
      { merge: true },
    );

    return NextResponse.json({ config, tasks, weakSkills: weak });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
