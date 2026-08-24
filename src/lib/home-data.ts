/**
 * Server-only home dashboard payload.
 * Shared by GET /api/home and the /home RSC so first paint can ship data
 * without waiting for client Firebase auth + a follow-up fetch.
 */

import { db } from "@/lib/db";
import { resolveProfile, type SessionUserLike } from "@/lib/profile-server";
import { getCourse, getLesson, getAdjacentLessons } from "@/lib/courses";
import {
  buildDailyChallenges,
  resolveChallengeProgress,
  type SessionLike,
} from "@/lib/challenges";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import {
  getDailyDrillTypeCounts,
  getListeningDrillTypeCounts,
} from "@/data/drills/queries";
import {
  AGGREGATES_COLLECTION,
  RECENT_DOC,
  RECENT_SESSIONS_LIMIT,
  SKILLS_DOC,
  toFingerprint,
  type SessionFingerprint,
} from "@/lib/aggregates";
import { planStamp } from "@/lib/planner/stamp";
import { isUnavailablePlanTaskHref } from "@/data/cambridge/retired";
import {
  computePracticeAccuracy,
  computeSkillStats,
  type SkillKey,
  type SkillMeta,
  type SkillStats,
} from "@/lib/skill-stats";
import { addCalendarDays, localDateString, profileTimeZone } from "@/lib/local-day";

export type HomePayload = {
  profile: Record<string, unknown>;
  activeCourse: Record<string, unknown> | null;
  dailyActivity: { problemsSolved: number; lessonsCompleted: number };
  challenges: ReturnType<typeof buildDailyChallenges>;
  challengeProgress: ReturnType<typeof resolveChallengeProgress>["progress"];
  skillBands: SkillStats["skillBands"];
  skillMeta: Record<SkillKey, SkillMeta>;
  overallBand: number | null;
  recentSessions: Array<{
    module: string | null;
    label: string;
    band: number | null;
    correct: number | null;
    total: number | null;
    completed_at: string | null;
  }>;
  practiceAccuracy: {
    questionTypes: ReturnType<typeof computePracticeAccuracy>["questionTypes"];
    criteria: ReturnType<typeof computePracticeAccuracy>["criteria"];
  };
  weeklyXp: number;
  dailyMinutes: number;
  dailyStudy: { date: string; label: string; minutes: number }[];
  timezone: string;
  localDate: string;
  planner: { tasks: Record<string, unknown>; config: unknown; updatedAt: string | null };
};

/** JSON-safe clone for RSC props (strips Firestore Timestamps etc.). */
export function toPlainHomePayload(payload: HomePayload): HomePayload {
  return JSON.parse(JSON.stringify(payload)) as HomePayload;
}

/** Drop planner tasks that deep-link to retired books (e.g. removed "101"). */
function scrubRetiredPlanTasks(
  tasks: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [day, list] of Object.entries(tasks ?? {})) {
    if (!Array.isArray(list)) continue;
    const kept = list.filter((t) => {
      const href =
        t && typeof t === "object" && "href" in t
          ? String((t as { href?: unknown }).href ?? "")
          : "";
      return !isUnavailablePlanTaskHref(href);
    });
    if (kept.length > 0) out[day] = kept;
  }
  return out;
}

export async function getHomePayload(user: SessionUserLike): Promise<HomePayload> {
  const uid = user.uid;

  const profileRef = db.collection("profiles").doc(uid);
  const recentRef = profileRef.collection(AGGREGATES_COLLECTION).doc(RECENT_DOC);
  const skillsRef = profileRef.collection(AGGREGATES_COLLECTION).doc(SKILLS_DOC);

  const [
    profileDoc,
    courseSnapshot,
    recentDoc,
    skillsDoc,
    dailyDrillCounts,
    listeningDrillCounts,
  ] = await Promise.all([
    profileRef.get(),
    db
      .collection("users")
      .doc(uid)
      .collection("courses")
      .orderBy("lastAccessedAt", "desc")
      .limit(1)
      .get(),
    recentRef.get(),
    skillsRef.get(),
    getDailyDrillTypeCounts(),
    getListeningDrillTypeCounts(),
  ]);

  const rawProfile = profileDoc.exists ? profileDoc.data() : null;
  const tzHint = profileTimeZone(rawProfile);
  const todayHint = localDateString(tzHint);

  const [profileData, activityDoc, planDoc] = await Promise.all([
    resolveProfile(user, profileDoc),
    profileRef.collection("dailyActivity").doc(todayHint).get(),
    db.collection("study_plans").doc(uid).get(),
  ]);

  const tz = profileTimeZone(profileData);
  const today = localDateString(tz);
  let activityData = activityDoc.exists ? activityDoc.data()! : {};
  if (today !== todayHint) {
    const corrected = await profileRef.collection("dailyActivity").doc(today).get();
    activityData = corrected.exists ? corrected.data()! : {};
  }
  const problemsSolved: number = activityData.problemsSolved || 0;
  const lessonsCompleted: number = activityData.lessonsCompleted || 0;

  // Course lessons are not timed yet — POST /api/courses/lesson-progress credits
  // each completion with the curriculum's declared `minutes`. Pull the week's
  // worth so "Studied · 7 days" counts lesson time alongside practice time.
  const weekDays: string[] = [];
  for (let i = 6; i >= 0; i--) weekDays.push(addCalendarDays(today, -i));
  const lessonSecondsByDay: Record<string, number> = {};
  try {
    const weekSnap = await profileRef
      .collection("dailyActivity")
      .where("date", "in", weekDays)
      .get();
    for (const d of weekSnap.docs) {
      const data = d.data() ?? {};
      const day = typeof data.date === "string" ? data.date : d.id;
      lessonSecondsByDay[day] = (lessonSecondsByDay[day] ?? 0) + (Number(data.lessonSeconds) || 0);
    }
  } catch (e) {
    console.error("dailyActivity week read failed:", e);
  }

  const planData = planDoc.exists
    ? (planDoc.data() as { tasks?: Record<string, unknown>; config?: unknown })
    : null;
  const planner = {
    tasks: scrubRetiredPlanTasks((planData?.tasks ?? {}) as Record<string, unknown>),
    config: planData?.config ?? null,
    // Baseline for the cross-device version check: the home payload is where
    // the web's Today's Route gets its plan, so it is where the client learns
    // which revision it is holding. Without it, the first focus check after a
    // long idle has nothing to compare against and silently does nothing.
    updatedAt: planStamp(planData as Record<string, unknown> | null),
  };

  let sessionDatas: SessionFingerprint[] = recentDoc.exists
    ? ((recentDoc.data()?.sessions as SessionFingerprint[]) ?? [])
    : [];
  if (!recentDoc.exists) {
    const snap = await db
      .collection("practice_sessions")
      .where("user_id", "==", uid)
      .orderBy("completed_at", "desc")
      .limit(RECENT_SESSIONS_LIMIT)
      .get();
    sessionDatas = snap.docs.map((d) => toFingerprint(d.data()));
    recentRef
      .set({ sessions: sessionDatas, updatedAt: new Date().toISOString() })
      .catch((e) => console.error("recent-sessions backfill failed:", e));
    skillsRef
      .set(computeSkillStats(sessionDatas))
      .catch((e) => console.error("skills backfill failed:", e));
  }

  const readingTypes = DRILL_TYPES.map((t) => t.type).filter(
    (t) => (dailyDrillCounts[t] ?? 0) > 0,
  );
  const listeningTypes = LISTENING_DRILL_TYPES.map((t) => t.type).filter(
    (t) => (listeningDrillCounts[t] ?? 0) > 0,
  );

  let activeCourse: Record<string, unknown> | null = null;
  if (!courseSnapshot.empty) {
    const pd = courseSnapshot.docs[0].data();
    const course = getCourse(pd.courseSlug);
    if (course) {
      const currentLesson = getLesson(pd.courseSlug, pd.lastLessonSlug);
      const adjacent = getAdjacentLessons(pd.courseSlug, pd.lastLessonSlug);
      const completedCount = pd.completedLessons?.length || 0;
      const totalCount = course.lessons.length;
      activeCourse = {
        courseSlug: pd.courseSlug,
        lastLessonSlug: pd.lastLessonSlug,
        completedLessons: pd.completedLessons ?? [],
        courseTitle: course.title,
        lessonTitle: currentLesson?.title || "Next Lesson",
        lessonDuration: currentLesson?.duration || null,
        progressPercent: Math.round((completedCount / totalCount) * 100),
        completedCount,
        totalCount,
        remainingLessons: totalCount - completedCount,
        lastAccessedAt: pd.lastAccessedAt?.toDate?.()?.toISOString() ?? null,
        nextLesson: adjacent.next
          ? { slug: adjacent.next.lessonSlug, title: adjacent.next.title }
          : null,
      };
    } else {
      activeCourse = {
        courseSlug: pd.courseSlug,
        lastLessonSlug: pd.lastLessonSlug,
        completedLessons: pd.completedLessons ?? [],
        lastAccessedAt: pd.lastAccessedAt?.toDate?.()?.toISOString() ?? null,
      };
    }
  }

  const liveSkillStats: SkillStats = computeSkillStats(sessionDatas);
  void skillsDoc;
  const skillBands = liveSkillStats.skillBands;
  const skillMeta = liveSkillStats.skillMeta;
  const overallBand = liveSkillStats.overallBand;
  const weakestSkill = liveSkillStats.weakestSkill;

  const { questionTypes, criteria, weakestType } = computePracticeAccuracy(sessionDatas);
  const practiceAccuracy = { questionTypes, criteria };

  const todaysChallenges = buildDailyChallenges(
    today,
    { readingTypes, listeningTypes },
    { weakestSkill, weakestType },
  );

  const weekAgoMs = Date.now() - 7 * 86_400_000;
  let weeklyXp = 0;
  let dailySeconds = 0;
  const secondsByDay: Record<string, number> = {};
  const todaysSessions: SessionLike[] = [];
  const recentSessions: HomePayload["recentSessions"] = [];

  for (const s of sessionDatas) {
    const mod: string | null = s.module ?? s.mode ?? null;
    const completedDate =
      typeof s.completed_at === "string" ? new Date(s.completed_at) : null;
    const ts =
      completedDate && !Number.isNaN(completedDate.getTime()) ? completedDate.getTime() : 0;
    const secs = typeof s.time_spent_seconds === "number" ? s.time_spent_seconds : 0;
    if (ts >= weekAgoMs) weeklyXp += typeof s.xp_earned === "number" ? s.xp_earned : 0;
    if (completedDate && ts > 0) {
      const day = localDateString(tz, completedDate);
      secondsByDay[day] = (secondsByDay[day] ?? 0) + secs;
      if (day === today) {
        dailySeconds += secs;
        todaysSessions.push(s as SessionLike);
      }
    }
    if (recentSessions.length < 6) {
      recentSessions.push({
        module: mod,
        label: s.topic ?? mod ?? "Practice",
        band: typeof s.band_estimate === "number" ? s.band_estimate : null,
        correct: typeof s.correct_count === "number" ? s.correct_count : null,
        total: typeof s.total_questions === "number" ? s.total_questions : null,
        completed_at: s.completed_at ?? null,
      });
    }
  }
  const dailyMinutes = Math.round((dailySeconds + (lessonSecondsByDay[today] ?? 0)) / 60);

  const { remaining: challenges, progress: challengeProgress } = resolveChallengeProgress(
    todaysChallenges,
    todaysSessions,
  );

  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dailyStudy: { date: string; label: string; minutes: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const [y, m, d] = today.split("-").map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d - i));
    const key = utc.toISOString().slice(0, 10);
    dailyStudy.push({
      date: key,
      label: DOW[utc.getUTCDay()],
      minutes: Math.round(((secondsByDay[key] ?? 0) + (lessonSecondsByDay[key] ?? 0)) / 60),
    });
  }

  return {
    profile: profileData,
    activeCourse,
    dailyActivity: { problemsSolved, lessonsCompleted },
    challenges,
    challengeProgress,
    skillBands,
    skillMeta: skillMeta as Record<SkillKey, SkillMeta>,
    overallBand,
    recentSessions,
    practiceAccuracy,
    weeklyXp,
    dailyMinutes,
    dailyStudy,
    timezone: tz,
    localDate: today,
    planner,
  };
}
