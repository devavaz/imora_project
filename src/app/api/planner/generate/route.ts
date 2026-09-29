import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import {
  AGGREGATES_COLLECTION,
  COMPLETED_DRILLS_DOC,
  COMPLETED_TESTS_DOC,
  RECENT_DOC,
  SKILLS_DOC,
  type SessionFingerprint,
} from "@/lib/aggregates";
import {
  generatePlan,
  intensityFromWeeklyXp,
  mergePlans,
  pathHeadline,
  skillGaps,
  skillShares,
  studyWeekdaysOf,
  weeksUntilExam,
  type CriterionBand,
  type PlanConfig,
  type PlanContext,
  type Skill,
  type TaskMap,
  type WeakType,
} from "@/lib/planner/plan";
import { loadPlanContentCatalog } from "@/lib/planner/content";
import { PlanLibrary } from "@/lib/planner/library";
import { buildWeek, normalizeWeekSetup, weekSummary } from "@/lib/planner/week";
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
 * Per-question-type accuracy, kept **per skill**.
 *
 * `computePracticeAccuracy` pools them, which is right for the dashboard's one
 * "weakest type" chip and wrong for a plan: eleven of the seventeen types are
 * set in both Reading and Listening, and a reader who cannot do Matching
 * Information on a 900-word passage may be fine doing it off audio. The plan
 * schedules a reading drill or a listening drill, never a "type", so the
 * signal it needs is per skill too.
 *
 * `attempts >= 4` is the floor. Under it a bad run of one drill would rewrite
 * a month of someone's evenings.
 */
function weakTypesFrom(sessions: SessionFingerprint[]): WeakType[] {
  const agg = new Map<string, { correct: number; total: number }>();
  for (const s of sessions) {
    if (s.incomplete === true) continue;
    const mod = s.module ?? s.mode;
    if (mod !== "drill") continue;
    const skill = s.skill === "listening" ? "listening" : s.skill === "reading" ? "reading" : null;
    if (!skill) continue;
    const type = typeof s.activity_type === "string" ? s.activity_type : null;
    if (!type) continue;
    const total = typeof s.total_questions === "number" ? s.total_questions : 0;
    const correct = typeof s.correct_count === "number" ? s.correct_count : 0;
    if (total <= 0) continue;
    const key = `${skill}:${type}`;
    const cur = agg.get(key) ?? { correct: 0, total: 0 };
    cur.correct += correct;
    cur.total += total;
    agg.set(key, cur);
  }

  const out: WeakType[] = [];
  for (const [key, v] of agg) {
    if (v.total < 4) continue;
    const [skill, type] = key.split(":");
    out.push({
      skill: skill as "reading" | "listening",
      type,
      accuracy: Math.round((v.correct / v.total) * 100),
      attempts: v.total,
    });
  }
  return out.sort((a, b) => a.accuracy - b.accuracy);
}

/**
 * Lowest-band skills, per-type accuracy and graded criteria for plan weighting.
 * Prefer materialised aggregates/skills; fall back to recent sessions.
 */
async function loadSignals(uid: string): Promise<{
  weakSkills: Skill[];
  skillBands: Partial<Record<Skill, number | null>>;
  weakTypes: WeakType[];
  criteria: CriterionBand[];
  overallBand: number | null;
}> {
  const empty = {
    weakSkills: [] as Skill[],
    skillBands: {} as Partial<Record<Skill, number | null>>,
    weakTypes: [] as WeakType[],
    criteria: [] as CriterionBand[],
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

    const weakTypes = weakTypesFrom(sessions);
    // Criteria are the only per-criterion signal the product has — they come
    // off every AI-graded writing and speaking answer, and they are what turns
    // "your Writing is 6" into "your Coherence & Cohesion is 5.5, drill the
    // paragraph order".
    const { criteria } = computePracticeAccuracy(sessions);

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

    return {
      weakSkills,
      skillBands,
      weakTypes,
      criteria: criteria.map((c) => ({ name: c.name, band: c.band })),
      overallBand,
    };
  } catch {
    return empty;
  }
}

function asStrings(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
}

/**
 * What the reader has already finished.
 *
 * The plan should never hand someone a drill they completed last week while a
 * type they have never opened sits in the corpus. Three aggregate docs and one
 * profile field, all of which are already maintained on write.
 */
async function loadCompleted(
  uid: string,
  profile: Record<string, unknown>,
): Promise<{ drillIds: string[]; testKeys: string[]; lessonKeys: string[] }> {
  try {
    const agg = db.collection("profiles").doc(uid).collection(AGGREGATES_COLLECTION);
    const [drills, tests] = await Promise.all([
      agg.doc(COMPLETED_DRILLS_DOC).get(),
      agg.doc(COMPLETED_TESTS_DOC).get(),
    ]);
    const progress = profile.courseProgress;
    const lessonKeys =
      progress && typeof progress === "object"
        ? Object.entries(progress as Record<string, unknown>)
            .filter(([, v]) => Boolean(v))
            .map(([k]) => k)
        : [];
    return {
      drillIds: asStrings(drills.exists ? drills.data()?.ids : []),
      testKeys: asStrings(tests.exists ? tests.data()?.keys : []),
      lessonKeys,
    };
  } catch (err) {
    // A plan that repeats a finished drill is worse than one built without the
    // list; a plan that fails to build is worse than both.
    console.error("[planner.generate] completion read failed", err);
    return { drillIds: [], testKeys: [], lessonKeys: [] };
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
      studyWeekdays?: unknown;
      intensity?: PlanConfig["intensity"];
      startDate?: string;
      dailyMinutes?: number;
      /** Default true: keep finished and hand-added tasks. */
      preserve?: boolean;
      /** "week": seven days from the reader's own counts — see `lib/planner/week.ts`. */
      mode?: string;
      week?: unknown;
    };

    const [profileSnap, planSnap] = await Promise.all([
      db.collection("profiles").doc(user.uid).get(),
      db.collection("study_plans").doc(user.uid).get(),
    ]);
    const profile = profileSnap.exists ? (profileSnap.data() as Record<string, unknown>) : {};
    const targetBand = typeof profile.targetBand === "number" ? profile.targetBand : null;
    const examDate = typeof profile.satTestDate === "string" ? profile.satTestDate : null;
    const currentBand = typeof profile.currentBand === "number" ? profile.currentBand : null;
    const lastTest = readLastTest(profile.lastTest);
    const profileMinutes = typeof profile.dailyMinGoal === "number" ? profile.dailyMinGoal : 30;
    const dailyMinutes =
      typeof body.dailyMinutes === "number" && body.dailyMinutes >= 10 && body.dailyMinutes <= 240
        ? Math.round(body.dailyMinutes)
        : profileMinutes;
    const focusSkills = Array.isArray(profile.focusSkills)
      ? (profile.focusSkills as unknown[]).filter(asSkill)
      : [];

    const [signals, catalog, completed] = await Promise.all([
      loadSignals(user.uid),
      loadPlanContentCatalog(),
      loadCompleted(user.uid, profile),
    ]);
    const startDate =
      typeof body.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate)
        ? body.startDate
        : localDateString(profileTimeZone(profile));

    if (body.mode === "week") {
      const week = normalizeWeekSetup(body.week);
      const lib = new PlanLibrary({
        catalog,
        weakTypes: signals.weakTypes,
        criteria: signals.criteria,
        completed,
        seed: user.uid,
      });
      const fresh = buildWeek(week, lib, startDate);
      const previous = planSnap.exists
        ? ((planSnap.data() as { tasks?: TaskMap }).tasks ?? {})
        : {};
      // Ticked and hand-added tasks survive; so does every day behind today.
      // Anything else still sitting on an old multi-week plan goes — the
      // reader asked for one week, not one week on top of twelve.
      const tasks = mergePlans(previous, fresh, startDate);
      const previousConfig = planSnap.exists
        ? ((planSnap.data() as { config?: PlanConfig | null }).config ?? null)
        : null;
      const config: PlanConfig = {
        targetBand,
        examDate,
        includeWeekends: true,
        studyWeekdays: [1, 2, 3, 4, 5, 6, 7],
        intensity: previousConfig?.intensity ?? "standard",
        startDate,
        weeks: 1,
        dailyMinutes: weekSummary(week).minutesPerPracticeDay,
        version: 4,
        week,
      };
      const path = { headline: "Your week is planned", target: targetBand };
      const now = new Date().toISOString();
      await db.collection("study_plans").doc(user.uid).set(
        {
          config,
          tasks,
          weakSkills: signals.weakSkills,
          path,
          generated_at: now,
          updated_at: now,
        },
        { merge: true },
      );
      invalidateHomePayload(user.uid);
      return NextResponse.json({
        config,
        tasks,
        weakSkills: signals.weakSkills,
        path,
        profile: { targetBand, examDate },
      });
    }

    const weeks = weeksUntilExam(startDate, examDate);
    const intensity: PlanConfig["intensity"] =
      body.intensity === "light" || body.intensity === "standard" || body.intensity === "intense"
        ? body.intensity
        : intensityFromWeeklyXp(
            typeof profile.weeklyXpGoal === "number" ? profile.weeklyXpGoal : 500,
          );

    const includeWeekends = body.includeWeekends ?? false;
    const studyWeekdays = studyWeekdaysOf({
      includeWeekends,
      studyWeekdays: Array.isArray(body.studyWeekdays)
        ? (body.studyWeekdays as unknown[]).map(Number)
        : null,
    });

    const config: PlanConfig = {
      targetBand,
      examDate,
      includeWeekends,
      studyWeekdays,
      intensity,
      startDate,
      weeks,
      dailyMinutes,
      version: 3,
    };

    const ctx: PlanContext = {
      skillBands: signals.skillBands,
      focusSkills,
      weakTypes: signals.weakTypes,
      criteria: signals.criteria,
      currentBand,
      lastTest,
      dailyMinutes,
      catalog,
      completed,
      seed: user.uid,
    };

    const fresh = generatePlan(config, signals.weakSkills, ctx);
    // Regenerating is not a reset. Finished ticks, hand-added tasks and every
    // day already behind the reader survive it — see `mergePlans`.
    const previous = planSnap.exists
      ? ((planSnap.data() as { tasks?: TaskMap }).tasks ?? {})
      : {};
    const tasks = body.preserve === false ? fresh : mergePlans(previous, fresh, startDate);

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
      // The realised split the plan is built to, so the setup screen can show
      // what it promised rather than counting tasks after the fact.
      shares: skillShares(gaps),
      focusSkills,
      weakTypes: signals.weakTypes,
      criteria: signals.criteria,
      headline,
      topSkill,
    };

    const contentMeta = {
      books: catalog.tests.length,
      readingDrills: catalog.readingDrills.length,
      listeningDrills: catalog.listeningDrills.length,
      lessons: catalog.lessons.length,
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
