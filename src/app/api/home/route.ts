import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { getCourse, getLesson, getAdjacentLessons } from "@/lib/courses";
import { getCachedLeaderboard } from "@/lib/leaderboard-cache";
import { buildDailyChallenges, sessionFulfils, type SessionLike } from "@/lib/challenges";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import {
  getDailyDrillTypeCounts,
  getListeningDrillTypeCounts,
} from "@/data/drills/queries";
import {
  AGGREGATES_COLLECTION,
  RECENT_DOC,
  RECENT_SESSIONS_LIMIT,
  toFingerprint,
  type SessionFingerprint,
} from "@/lib/aggregates";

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


// ─── GET /api/home ────────────────────────────────────────────────────────────
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const today = new Date().toISOString().split("T")[0];
    const uid = user.uid;

    const profileRef = adminDb.collection("profiles").doc(uid);
    const activityRef = profileRef.collection("dailyActivity").doc(today);
    const recentRef = profileRef.collection(AGGREGATES_COLLECTION).doc(RECENT_DOC);

    // ── Parallel reads + leaderboard (cached) + drill pools (content) ──────────
    // The recent-sessions cache (one doc) replaces a 50-row practice_sessions
    // query on every load. Existing users with no cache yet are backfilled below.
    const [
      profileDoc,
      activityDoc,
      courseSnapshot,
      leaderboard,
      recentDoc,
      dailyDrillCounts,
      listeningDrillCounts,
    ] = await Promise.all([
      profileRef.get(),
      activityRef.get(),
      adminDb.collection("users").doc(uid).collection("courses")
        .orderBy("lastAccessedAt", "desc").limit(1).get(),
      getCachedLeaderboard(uid),
      recentRef.get(),
      getDailyDrillTypeCounts(),
      getListeningDrillTypeCounts(),
    ]);

    // Materialised recent sessions (newest-first). On a cache miss — an existing
    // user from before this cache, or one who hasn't practised since — fall back
    // to the 50-row query once and backfill the cache for next time.
    let sessionDatas: SessionFingerprint[] = recentDoc.exists
      ? ((recentDoc.data()?.sessions as SessionFingerprint[]) ?? [])
      : [];
    if (!recentDoc.exists) {
      const snap = await adminDb.collection("practice_sessions")
        .where("user_id", "==", uid)
        .orderBy("completed_at", "desc")
        .limit(RECENT_SESSIONS_LIMIT)
        .get();
      sessionDatas = snap.docs.map((d) => toFingerprint(d.data()));
      // Best-effort backfill — never block the response on it.
      recentRef
        .set({ sessions: sessionDatas, updatedAt: new Date().toISOString() })
        .catch((e) => console.error("recent-sessions backfill failed:", e));
    }

    // ── Profile ───────────────────────────────────────────────────────────────
    let profileData = profileDoc.exists ? profileDoc.data()! : null;
    if (!profileData) {
      // Fetch the latest Auth user record to get the displayName
      // (session cookie may not have it yet if profile was just created)
      const freshUser = await adminAuth.getUser(uid);
      const now = new Date().toISOString();
      profileData = {
        displayName: freshUser.displayName || user.name || "Student",
        email: user.email || "",
        xp: 0, coins: 0, streak: 0, longest_streak: 0, level: 1,
        joined_date: now, lastLoginDate: now, completedLessons: 0, claimedRewards: [],
      };
      await profileRef.set(profileData);
    } else if (profileData.displayName === "Student") {
      // Fix profiles that were created before displayName was available
      const freshUser = await adminAuth.getUser(uid);
      if (freshUser.displayName) {
        profileData.displayName = freshUser.displayName;
        await profileRef.update({ displayName: freshUser.displayName });
      }
    }

    // ── Daily activity ────────────────────────────────────────────────────────
    const activityData = activityDoc.exists ? activityDoc.data()! : {};
    const problemsSolved: number = activityData.problemsSolved || 0;
    const lessonsCompleted: number = activityData.lessonsCompleted || 0;

    // ── Daily Challenge (concrete actions, finished ones hidden) ──────────────
    // Today's set is one Daily reading drill, one listening drill, and one
    // Writing/Speaking test — drawn from whatever content actually exists, then
    // filtered to drop anything the learner has already finished *today*. The
    // finished check matches against today's practice_sessions further down, so
    // build the set here and resolve `challenges` after the session scan.
    const readingTypes = DRILL_TYPES.map((t) => t.type).filter(
      (t) => (dailyDrillCounts[t] ?? 0) > 0,
    );
    const listeningTypes = LISTENING_DRILL_TYPES.map((t) => t.type).filter(
      (t) => (listeningDrillCounts[t] ?? 0) > 0,
    );
    const todaysChallenges = buildDailyChallenges(today, { readingTypes, listeningTypes });
    // Sessions completed today — used to hide finished challenge items.
    const todaysSessions: SessionLike[] = [];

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
          nextLesson: adjacent.next ? { slug: adjacent.next.lessonSlug, title: adjacent.next.title } : null,
        };
      } else {
        activeCourse = pd;
      }
    }

    // ── Per-skill bands + recent activity (from practice_sessions) ─────────────
    // Sessions are newest-first, so the first one we see per skill that carries a
    // numeric band_estimate is the latest band for that skill.
    const skillBands: Record<string, number | null> = {
      listening: null,
      reading: null,
      writing: null,
      speaking: null,
    };
    const recentSessions: Array<{
      module: string | null;
      label: string;
      band: number | null;
      correct: number | null;
      total: number | null;
      completed_at: string | null;
    }> = [];

    // Weekly XP earned + minutes studied (today + per-day), for the home grid.
    const weekAgoMs = Date.now() - 7 * 86_400_000;
    let weeklyXp = 0;
    let dailySeconds = 0;
    const secondsByDay: Record<string, number> = {};

    // Practice-accuracy accumulators for the "What to sharpen next" card.
    // Objective question types come from drill sessions (activity_type = the
    // QuestionType); band criteria come from graded Writing/Speaking sessions.
    const qTypeAcc: Record<string, { correct: number; total: number; sessions: number }> = {};
    const critAcc: Record<string, { bandSum: number; count: number }> = {};

    for (const s of sessionDatas) {
      const mod: string | null = s.module ?? s.mode ?? null;
      if (
        mod &&
        mod in skillBands &&
        skillBands[mod] === null &&
        typeof s.band_estimate === "number"
      ) {
        skillBands[mod] = s.band_estimate;
      }

      // Drill sessions carry one question type each → real per-type accuracy.
      if (
        mod === "drill" &&
        typeof s.activity_type === "string" &&
        s.activity_type &&
        typeof s.correct_count === "number" &&
        typeof s.total_questions === "number" &&
        s.total_questions > 0
      ) {
        const k = s.activity_type as string;
        const cur = qTypeAcc[k] ?? { correct: 0, total: 0, sessions: 0 };
        cur.correct += s.correct_count;
        cur.total += s.total_questions;
        cur.sessions += 1;
        qTypeAcc[k] = cur;
      }

      // Graded Writing/Speaking sessions carry per-criterion bands → real averages.
      if (Array.isArray(s.criteria)) {
        for (const c of s.criteria as Array<{ name?: unknown; band?: unknown }>) {
          if (typeof c?.name === "string" && typeof c?.band === "number") {
            const cur = critAcc[c.name] ?? { bandSum: 0, count: 0 };
            cur.bandSum += c.band;
            cur.count += 1;
            critAcc[c.name] = cur;
          }
        }
      }
      const ts = typeof s.completed_at === "string" ? new Date(s.completed_at).getTime() : 0;
      const secs = typeof s.time_spent_seconds === "number" ? s.time_spent_seconds : 0;
      if (ts >= weekAgoMs) weeklyXp += typeof s.xp_earned === "number" ? s.xp_earned : 0;
      if (typeof s.completed_at === "string") {
        const day = s.completed_at.slice(0, 10);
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

    // Hide challenge items already finished today — a matching session exists.
    const challenges = todaysChallenges.filter(
      (item) => !todaysSessions.some((s) => sessionFulfils(item, s)),
    );

    // ── Practice accuracy payload (real, sample-sized) ─────────────────────────
    const questionTypes = Object.entries(qTypeAcc).map(([type, v]) => ({
      type,
      accuracy: Math.round((v.correct / v.total) * 100),
      attempts: v.total,
      sessions: v.sessions,
    }));
    const criteria = Object.entries(critAcc).map(([name, v]) => ({
      name,
      band: Math.round((v.bandSum / v.count) * 10) / 10,
      samples: v.count,
    }));
    const practiceAccuracy = { questionTypes, criteria };

    // Last 7 days of study minutes (oldest → today) for the home study graph.
    const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const baseMs = new Date(`${today}T00:00:00Z`).getTime();
    const dailyStudy: { date: string; label: string; minutes: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(baseMs - i * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      dailyStudy.push({
        date: key,
        label: DOW[d.getUTCDay()],
        minutes: Math.round((secondsByDay[key] ?? 0) / 60),
      });
    }

    return NextResponse.json({
      profile: profileData,
      activeCourse,
      leaderboard,
      dailyActivity: { problemsSolved, lessonsCompleted },
      challenges,
      skillBands,
      recentSessions,
      practiceAccuracy,
      weeklyXp,
      dailyMinutes,
      dailyStudy,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
