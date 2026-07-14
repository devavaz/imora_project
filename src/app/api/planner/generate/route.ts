import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import {
  AGGREGATES_COLLECTION,
  RECENT_DOC,
  SKILLS_DOC,
} from "@/lib/aggregates";
import { generatePlan, type PlanConfig, type Skill } from "@/lib/planner/plan";

export const dynamic = "force-dynamic";

const SKILLS: Skill[] = ["listening", "reading", "writing", "speaking"];

/**
 * Lowest-accuracy skills for plan weighting.
 * Prefer materialised aggregates/skills (1 doc) over scanning 300 practice_sessions.
 */
async function weakSkillsFor(uid: string): Promise<Skill[]> {
  try {
    const skillsSnap = await adminDb
      .collection("profiles")
      .doc(uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(SKILLS_DOC)
      .get();
    if (skillsSnap.exists) {
      const data = skillsSnap.data() as {
        weakestSkill?: string | null;
        skillBands?: Partial<Record<Skill, number | null>>;
      };
      const bands = data.skillBands ?? {};
      const hasAnyBand = SKILLS.some((s) => typeof bands[s] === "number");
      if (hasAnyBand || (data.weakestSkill && SKILLS.includes(data.weakestSkill as Skill))) {
        const ranked = SKILLS.map((s) => ({
          skill: s,
          band: typeof bands[s] === "number" ? (bands[s] as number) : 99,
        })).sort((a, b) => a.band - b.band);
        return ranked.slice(0, 2).map((r) => r.skill);
      }
    }

    // Fallback: recent fingerprints only (not full history).
    const recentSnap = await adminDb
      .collection("profiles")
      .doc(uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(RECENT_DOC)
      .get();
    const sessions = (
      recentSnap.exists
        ? ((recentSnap.data()?.sessions as Array<Record<string, unknown>>) ?? [])
        : []
    );
    const agg: Record<string, { correct: number; total: number }> = {};
    for (const x of sessions) {
      const m = (x.module ?? x.mode) as string | undefined;
      if (!m || !SKILLS.includes(m as Skill)) continue;
      const total = typeof x.total_questions === "number" ? x.total_questions : 0;
      const correct = typeof x.correct_count === "number" ? x.correct_count : 0;
      if (total <= 0) continue;
      agg[m] = agg[m] ?? { correct: 0, total: 0 };
      agg[m].correct += correct;
      agg[m].total += total;
    }
    const scored = Object.entries(agg).map(([s, v]) => ({
      skill: s as Skill,
      acc: v.correct / v.total,
    }));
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

    return NextResponse.json({
      config,
      tasks,
      weakSkills: weak,
      profile: { targetBand, examDate },
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
