import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { resolveProfile } from "@/lib/profile-server";
import { aiDailyLimit, aiDayKey, canAiToday, type AiUsageDoc } from "@/lib/ai-quota";
import {
  gradePeriodForTier,
  gradeTierOf,
  gradePeriodKey,
  gradeTierLimit,
  canGradeInPeriod,
  type GradeUsageDoc,
} from "@/lib/grade-quota";
import { isProActive } from "@/lib/plans";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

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
    // Three documents, all by primary key. This used to also scan
    // `users/<uid>/courses` and warm the leaderboard cache for a `rank` field:
    // the subcollection came over from the SAT app and nothing in this repo has
    // ever written to it, and the profile page reads `profile` and `aiUsage`
    // and nothing else — so both were paid for on every load and shown nowhere.
    const [profileDoc, aiUsageSnap, gradeUsageSnap] = await Promise.all([
      profileRef.get(),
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

    // ── AI quotas: chat is daily; grades are monthly (Free 0, Pro 50) ──────────
    const today = aiDayKey();
    const gradeTier = gradeTierOf(
      isPro,
      typeof profileData.proPlan === "string" ? profileData.proPlan : null,
    );
    const gradePeriod = gradePeriodForTier(gradeTier);
    const gradeLimit = gradeTierLimit(gradeTier);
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
      resetsAt: gradePeriod === "day" ? ("Tashkent midnight" as const) : ("monthly" as const),
    };

    return NextResponse.json({
      profile: profileData,
      bookmarks,
      aiUsage,
    });
  } catch (error) {
    return apiError(error, "Could not load profile");
  }
}
