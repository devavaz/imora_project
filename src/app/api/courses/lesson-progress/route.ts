import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { apiError, apiUnauthorized, apiBadRequest } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { awardLessonCompletion } from "@/lib/lessons/award";
import { autoCompletePlanTasks } from "@/lib/planner/auto-complete.server";
import { resolveLesson } from "@/lib/lessons/resolve.server";

export const dynamic = "force-dynamic";

/**
 * Course lesson completion. Kept as its own path because the courses client
 * addresses it by name; the write itself is the shared
 * `awardLessonCompletion` that every lesson surface now goes through
 * (`/api/lessons/progress` serves the other three kinds).
 */

// GET /api/courses/lesson-progress — the user's completion map ("skill/course/lesson": true)
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "lesson-progress.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const snap = await db.collection("profiles").doc(user.uid).get();
    const progress = (snap.exists ? snap.data()?.courseProgress : null) || {};
    return NextResponse.json({ progress });
  } catch (error) {
    return apiError(error, "Could not load progress");
  }
}

// POST /api/courses/lesson-progress — mark one lesson complete (idempotent; XP granted once)
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "lesson-progress.post",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const { skill, course, lesson } = await request.json();
    const found = await resolveLesson("course", { skill, course, lesson });
    if (!found) return apiBadRequest("Unknown lesson");

    const result = await awardLessonCompletion({
      uid: user.uid,
      key: found.key,
      minutes: found.minutes,
    });

    // Same plan tick as `/api/lessons/progress`: this is the older door into
    // the same completion, and a lesson finished through it must close the
    // same study-plan row.
    const plannerTicked = await autoCompletePlanTasks(user.uid, result.day, {
      lessonKey: found.key,
    }).catch((err) => {
      console.error("[courses.lesson-progress] plan tick failed", err);
      return [] as string[];
    });

    return NextResponse.json({ ok: true, plannerTicked, ...result });
  } catch (error) {
    return apiError(error, "Could not save progress");
  }
}
