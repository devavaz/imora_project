import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import {
  AGGREGATES_COLLECTION,
  RECENT_DOC,
  SKILLS_DOC,
  type SessionFingerprint,
} from "@/lib/aggregates";
import {
  generatePlan,
  intensityFromWeeklyXp,
  pathHeadline,
  skillGaps,
  weeksUntilExam,
  type PlanConfig,
  type PlanContext,
  type Skill,
} from "@/lib/planner/plan";
import { loadPlanContentCatalog } from "@/lib/planner/content";
import { invalidateHomePayload } from "@/lib/home-data";
import { computePracticeAccuracy, computeSkillStats } from "@/lib/skill-stats";
import { localDateString, profileTimeZone } from "@/lib/local-day";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

const SKILLS: Skill[] = ["listening", "reading", "writing", "speaking"];

function asSkill(s: unknown): s is Skill {
  return typeof s === "string" && (SKILLS as string[]).includes(s);
}

/**
 * The four section bands from a previous official sitting, if the profile
 * carries one. Read defensively rather than cast: this doc predates the
 * field, so most profiles have nothing here, and a partial record written
 * before the route validated it must weight nothing rather than weight a
 * `NaN`. Returns null unless all four are usable.
 */
function readLastTest(raw: unknown): Partial<Record<Skill, number>> | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const out: Partial<Record<Skill, number>> = {};
  for (const s of SKILLS) {
    const n = Number(v[s]);
    if (!Number.isFinite(n) || n < 0 || n > 9) return null;
    out[s] = n;
  }
  return out;
}

/**
 * Lowest-band skills + question types for plan weighting.
 * Prefer materialised aggregates/skills; fall back to recent sessions.
 */
async function loadSignals(uid: string): Promise<{
  weakSkills: Skill[];
  skillBands: Partial<Record<Skill, number | null>>;
  weakTypes: string[];
  overallBand: number | null;
}> {
  const empty = {
    weakSkills: [] as Skill[],
    skillBands: {} as Partial<Record<Skill, number | null>>,
    weakTypes: [] as string[],
    overallBand: null as number | null,
  };

  try {
    const [skillsSnap, recentSnap] = await Promise.all([
      db.collection("profiles").doc(uid).collection(AGGREGATES_COLLECTION).doc(SKILLS_DOC).get(),
      db.collection("profiles").doc(uid).collection(AGGREGATES_COLLECTION).doc(RECENT_DOC).get(),
    ]);

    let skillBands: Partial<Record<Skill, number | null>> = {};
    let overallBand: number | null = null;
    let weakSkills: Skill[] = [];

    if (skillsSnap.exists) {
      const data = skillsSnap.data() as {
        weakestSkill?: string | null;
        skillBands?: Partial<Record<Skill, number | null>>;
        overallBand?: number | null;
      };
      skillBands = data.skillBands ?? {};
      overallBand = typeof data.overallBand === "number" ? data.overallBand : null;
      const hasAnyBand = SKILLS.some((s) => typeof skillBands[s] === "number");
      if (hasAnyBand) {
        const ranked = SKILLS.map((s) => ({
          skill: s,
          band: typeof skillBands[s] === "number" ? (skillBands[s] as number) : 99,
        })).sort((a, b) => a.band - b.band);
        weakSkills = ranked.slice(0, 2).map((r) => r.skill);
      } else if (data.weakestSkill && asSkill(data.weakestSkill)) {
        weakSkills = [data.weakestSkill];
      }
    }

    const sessions = (
      recentSnap.exists
        ? ((recentSnap.data()?.sessions as SessionFingerprint[]) ?? [])
        : []
    );

    if (weakSkills.length === 0 && sessions.length > 0) {
      const stats = computeSkillStats(sessions);
      skillBands = stats.skillBands;
      overallBand = stats.overallBand;
      if (stats.weakestSkill) weakSkills = [stats.weakestSkill as Skill];
    }

    const { weakestType, questionTypes } = computePracticeAccuracy(sessions);
    const weakTypes: string[] = [];
    if (weakestType) weakTypes.push(weakestType);
    const ranked = [...questionTypes]
      .filter((q) => q.attempts >= 3 && q.type !== weakestType)
      .sort((a, b) => a.accuracy - b.accuracy);
    if (ranked[0]) weakTypes.push(ranked[0].type);

    if (weakSkills.length === 0 && sessions.length > 0) {
      const agg: Record<string, { correct: number; total: number }> = {};
      for (const x of sessions) {
        const m = (x.module ?? x.mode) as string | undefined;
        if (!m || !asSkill(m)) continue;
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
      scored.sort((a, b) => a.acc - b.acc);
      weakSkills = scored.slice(0, 2).map((s) => s.skill);
    }

    return { weakSkills, skillBands, weakTypes, overallBand };
  } catch {
    return empty;
  }
}

// POST /api/planner/generate — exam-horizon band-gap plan.
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.generate",
    limit: 8,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const body = (await req.json().catch(() => ({}))) as {
      includeWeekends?: boolean;
      intensity?: PlanConfig["intensity"];
      startDate?: string;
    };

    const profileSnap = await db.collection("profiles").doc(user.uid).get();
    const profile = profileSnap.exists ? (profileSnap.data() as Record<string, unknown>) : {};
    const targetBand = typeof profile.targetBand === "number" ? profile.targetBand : null;
    const examDate = typeof profile.satTestDate === "string" ? profile.satTestDate : null;
    const currentBand = typeof profile.currentBand === "number" ? profile.currentBand : null;
    const lastTest = readLastTest(profile.lastTest);
    const dailyMinutes = typeof profile.dailyMinGoal === "number" ? profile.dailyMinGoal : 30;
    const focusSkills = Array.isArray(profile.focusSkills)
      ? (profile.focusSkills as unknown[]).filter(asSkill)
      : [];

    const [signals, catalog] = await Promise.all([
      loadSignals(user.uid),
      loadPlanContentCatalog(),
    ]);
    const startDate =
      typeof body.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate)
        ? body.startDate
        : localDateString(profileTimeZone(profile));
    const weeks = weeksUntilExam(startDate, examDate);
    const intensity: PlanConfig["intensity"] =
      body.intensity === "light" || body.intensity === "standard" || body.intensity === "intense"
        ? body.intensity
        : intensityFromWeeklyXp(
            typeof profile.weeklyXpGoal === "number" ? profile.weeklyXpGoal : 500,
          );

    const config: PlanConfig = {
      targetBand,
      examDate,
      includeWeekends: body.includeWeekends ?? false,
      intensity,
      startDate,
      weeks,
      dailyMinutes,
      version: 2,
    };

    const ctx: PlanContext = {
      skillBands: signals.skillBands,
      focusSkills,
      weakTypes: signals.weakTypes,
      currentBand,
      lastTest,
      dailyMinutes,
      catalog,
    };

    const tasks = generatePlan(config, signals.weakSkills, ctx);

    const gaps = skillGaps(targetBand, signals.skillBands, currentBand, focusSkills, lastTest);
    const topSkill = ([...SKILLS] as Skill[]).sort((a, b) => gaps[b] - gaps[a])[0] ?? null;
    const daysToExam =
      examDate != null
        ? Math.max(
            0,
            Math.floor(
              (new Date(examDate).setHours(0, 0, 0, 0) - new Date(startDate).setHours(0, 0, 0, 0)) /
                86_400_000,
            ),
          )
        : null;

    let overall = signals.overallBand;
    if (overall == null && currentBand != null) overall = currentBand;
    if (overall == null) {
      const vals = SKILLS.map((s) => signals.skillBands[s]).filter(
        (n): n is number => typeof n === "number",
      );
      if (vals.length > 0) {
        overall = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
      }
    }

    const headline = pathHeadline(overall, targetBand, topSkill, daysToExam);
    const path = {
      overallCurrent: overall,
      target: targetBand,
      gaps,
      focusSkills,
      weakTypes: signals.weakTypes,
      headline,
      topSkill,
    };

    const contentMeta = {
      books: catalog.tests.length,
      readingDrills: catalog.readingDrills.length,
      listeningDrills: catalog.listeningDrills.length,
    };

    const now = new Date().toISOString();
    await db.collection("study_plans").doc(user.uid).set(
      {
        config,
        tasks,
        weakSkills: signals.weakSkills,
        path,
        contentMeta,
        generated_at: now,
        // The version stamp Today's Route compares across devices — see
        // `src/lib/planner/stamp.ts`. A regenerated plan must move it, or a
        // phone holding the old week never learns the week changed.
        updated_at: now,
      },
      { merge: true },
    );

    invalidateHomePayload(user.uid);

    // The freshly built plan travels back with the response. Without it the
    // caller merges `path` over its *stale* cache and shows the previous week
    // — or, on a first generation, an empty planner under a "your path is
    // ready" toast — until something else happens to refetch.
    return NextResponse.json({
      config,
      tasks,
      weakSkills: signals.weakSkills,
      path,
      contentMeta,
      profile: { targetBand, examDate },
    });
  } catch (error) {
    return apiError(error, "Could not generate plan");
  }
}
