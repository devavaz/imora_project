import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { resolveProfile } from "@/lib/profile-server";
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
import {
  computePracticeAccuracy,
  computeSkillStats,
  type SkillKey,
  type SkillMeta,
  type SkillStats,
} from "@/lib/skill-stats";
import { localDateString, profileTimeZone } from "@/lib/local-day";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// ─── GET /api/home ────────────────────────────────────────────────────────────
// Single dashboard payload. Drill type counts are TTL-cached; listening TTS
// counts are local. Scores come from recent fingerprints + skill-stats.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "home.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const uid = user.uid;

    const profileRef = adminDb.collection("profiles").doc(uid);
    const recentRef = profileRef.collection(AGGREGATES_COLLECTION).doc(RECENT_DOC);
    const skillsRef = profileRef.collection(AGGREGATES_COLLECTION).doc(SKILLS_DOC);

    // Profile first so we know local timezone for dailyActivity doc id.
    const [
      profileDoc,
      courseSnapshot,
      recentDoc,
      skillsDoc,
      dailyDrillCounts,
      listeningDrillCounts,
    ] = await Promise.all([
      profileRef.get(),
      adminDb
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

    const profileData = await resolveProfile(user, profileDoc);
    const tz = profileTimeZone(profileData);
    const today = localDateString(tz);

    const activityDoc = await profileRef.collection("dailyActivity").doc(today).get();
    const activityData = activityDoc.exists ? activityDoc.data()! : {};
    const problemsSolved: number = activityData.problemsSolved || 0;
    const lessonsCompleted: number = activityData.lessonsCompleted || 0;

    // Materialised recent sessions (newest-first). Cache miss → one backfill.
    let sessionDatas: SessionFingerprint[] = recentDoc.exists
      ? ((recentDoc.data()?.sessions as SessionFingerprint[]) ?? [])
      : [];
    if (!recentDoc.exists) {
      const snap = await adminDb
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

    // Content pools — TTL-cached counts so new seeds appear within ~10 min.
    const readingTypes = DRILL_TYPES.map((t) => t.type).filter(
      (t) => (dailyDrillCounts[t] ?? 0) > 0,
    );
    const listeningTypes = LISTENING_DRILL_TYPES.map((t) => t.type).filter(
      (t) => (listeningDrillCounts[t] ?? 0) > 0,
    );

    // ── Active course ─────────────────────────────────────────────────────────
    let activeCourse = null;
    if (!courseSnapshot.empty) {
      const pd = courseSnapshot.docs[0].data();
      const course = getCourse(pd.courseSlug);
      if (course) {
        const currentLesson = getLesson(pd.courseSlug, pd.lastLessonSlug);
        const adjacent = getAdjacentLessons(pd.courseSlug, pd.lastLessonSlug);
        const completedCount = pd.completedLessons?.length || 0;
        const totalCount = course.lessons.length;
        activeCourse = {
          ...pd,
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
        activeCourse = pd;
      }
    }

    // ── Skill shape — recompute from fingerprints (write path also materialises) ──
    const liveSkillStats: SkillStats = computeSkillStats(sessionDatas);
    // Prefer live recompute so a failed skills write never strands the dashboard.
    void skillsDoc;
    const skillBands = liveSkillStats.skillBands;
    const skillMeta = liveSkillStats.skillMeta;
    const overallBand = liveSkillStats.overallBand;
    const weakestSkill = liveSkillStats.weakestSkill;

    // ── Practice accuracy ─────────────────────────────────────────────────────
    const {
      questionTypes,
      criteria,
      weakestType,
    } = computePracticeAccuracy(sessionDatas);
    const practiceAccuracy = { questionTypes, criteria };

    // ── Daily Challenge (content-live + score-personalised) ───────────────────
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
    const recentSessions: Array<{
      module: string | null;
      label: string;
      band: number | null;
      correct: number | null;
      total: number | null;
      completed_at: string | null;
    }> = [];

    for (const s of sessionDatas) {
      const mod: string | null = s.module ?? s.mode ?? null;
      const completedDate =
        typeof s.completed_at === "string" ? new Date(s.completed_at) : null;
      const ts = completedDate && !Number.isNaN(completedDate.getTime())
        ? completedDate.getTime()
        : 0;
      const secs = typeof s.time_spent_seconds === "number" ? s.time_spent_seconds : 0;
      if (ts >= weekAgoMs) weeklyXp += typeof s.xp_earned === "number" ? s.xp_earned : 0;
      if (completedDate && ts > 0) {
        // Local calendar day (not UTC) so Daily Challenge matches user midnight.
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
    const dailyMinutes = Math.round(dailySeconds / 60);

    const { remaining: challenges, progress: challengeProgress } =
      resolveChallengeProgress(todaysChallenges, todaysSessions);

    // Last 7 local days of study minutes (oldest → today).
    const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const dailyStudy: { date: string; label: string; minutes: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const [y, m, d] = today.split("-").map(Number);
      const utc = new Date(Date.UTC(y, m - 1, d - i));
      const key = utc.toISOString().slice(0, 10);
      dailyStudy.push({
        date: key,
        label: DOW[utc.getUTCDay()],
        minutes: Math.round((secondsByDay[key] ?? 0) / 60),
      });
    }

    return NextResponse.json({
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
    });
  } catch (error) {
    return apiError(error, "Could not load home");
  }
}
