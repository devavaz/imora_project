import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { resolveProfile } from "@/lib/profile-server";
import { getCourse } from "@/lib/courses";
import { getCachedLeaderboard, getUserRankFromCache } from "@/lib/leaderboard-cache";
import { aiDailyLimit, aiDayKey, canAiToday, type AiUsageDoc } from "@/lib/ai-quota";
import {
  gradePeriodForTier,
  gradePeriodKey,
  gradeTierLimit,
  canGradeInPeriod,
  type GradeUsageDoc,
} from "@/lib/grade-quota";
import { isProActive } from "@/lib/plans";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "profile-page.get",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const uid = user.uid;
    const profileRef = db.collection("profiles").doc(uid);

    // ── Parallel reads ────────────────────────────────────────────────────────
    const [profileDoc, coursesSnapshot, aiUsageSnap, gradeUsageSnap] = await Promise.all([
      profileRef.get(),
      db.collection("users").doc(uid).collection("courses").get(),
      db.collection("ai_usage").doc(uid).get(),
      db.collection("grade_usage").doc(uid).get(),
    ]);

    // ── Profile ───────────────────────────────────────────────────────────────
    const profileData = await resolveProfile(user, profileDoc);
    const isPro = isProActive(profileData);

    // Bookmarks live in the profile doc — no extra read needed
    const bookmarks: unknown[] = Array.isArray(profileData.bookmarks)
      ? profileData.bookmarks
      : [];

    // ── AI quotas: chat is daily; grades are Free 50/month or Pro 6/day ────────
    const today = aiDayKey();
    const gradePeriod = gradePeriodForTier(isPro);
    const gradeLimit = gradeTierLimit(isPro);
    const gradeKey = gradePeriodKey(gradePeriod);
    const gradeRaw = gradeUsageSnap.data() as GradeUsageDoc | undefined;
    const chatCheck = canAiToday(
      aiUsageSnap.data() as AiUsageDoc | undefined,
      aiDailyLimit(isPro),
      today,
    );
    const writingCheck = canGradeInPeriod(gradeRaw, gradeLimit, gradePeriod, gradeKey, "writing");
    const speakingCheck = canGradeInPeriod(gradeRaw, gradeLimit, gradePeriod, gradeKey, "speaking");
    const aiUsage = {
      chat: {
        used: chatCheck.used,
        limit: aiDailyLimit(isPro),
        remaining: chatCheck.remaining,
      },
      writing: {
        used: writingCheck.used,
        limit: gradeLimit,
        remaining: writingCheck.remaining,
      },
      speaking: {
        used: speakingCheck.used,
        limit: gradeLimit,
        remaining: speakingCheck.remaining,
      },
      // Back-compat for any client still reading `grade` as writing only
      grade: {
        used: writingCheck.used,
        limit: gradeLimit,
        remaining: writingCheck.remaining,
      },
      gradePeriod,
      resetsAt: gradePeriod === "day" ? ("UTC midnight" as const) : ("monthly" as const),
    };

    // ── Courses ───────────────────────────────────────────────────────────────
    const courses = coursesSnapshot.docs.map(doc => {
      const data = doc.data();
      const courseDef = getCourse(data.courseSlug);
      const totalCount = courseDef?.lessons.length || 1;
      const completedCount = data.completedLessons?.length || 0;
      return {
        courseSlug: data.courseSlug,
        name: courseDef?.title || data.courseSlug,
        progress: Math.round((completedCount / totalCount) * 100),
        completedCount,
        totalCount,
      };
    });

    // ── Rank — try cache first, warm it if cold ───────────────────────────────
    let rank: number | null = getUserRankFromCache(uid);
    if (rank === null) {
      // Cache is cold — warm it (one collection scan, then cached 10 min)
      const leaderboard = await getCachedLeaderboard(uid);
      rank = leaderboard.find(e => e.isYou)?.rank ?? null;
    }

    return NextResponse.json({
      profile: profileData,
      courses,
      bookmarks,
      rank,
      aiUsage,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
