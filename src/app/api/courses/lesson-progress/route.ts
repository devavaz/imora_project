import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { FieldValue } from "@/lib/db";
import { apiError, apiUnauthorized, apiBadRequest } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { getLesson } from "@/data/courses/ielts-curriculum.server";
import { localDateString, profileTimeZone } from "@/lib/local-day";

export const dynamic = "force-dynamic";

// XP granted the first time a curriculum lesson is completed.
const XP_PER_LESSON = 25;

// Study time credited per lesson. Lessons are not timed yet, so the curriculum's
// declared `minutes` stands in — this is what feeds the home "Studied · 7 days"
// graph. Swap for a real on-page timer when lesson telemetry lands.
const FALLBACK_LESSON_MINUTES = 10;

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
    if (
      typeof skill !== "string" ||
      typeof course !== "string" ||
      typeof lesson !== "string" ||
      !skill || !course || !lesson
    ) {
      return apiBadRequest("Missing fields");
    }

    const found = await getLesson(skill, course, lesson);
    if (!found) return apiBadRequest("Unknown lesson");

    const key = `${skill}/${course}/${lesson}`;
    const lessonSeconds =
      Math.max(1, Math.round(Number(found.lesson.minutes) || FALLBACK_LESSON_MINUTES)) * 60;
    const profileRef = db.collection("profiles").doc(user.uid);

    let xpEarned = 0;
    let firstTime = false;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(profileRef);
      const cp = (snap.exists ? snap.data()?.courseProgress : null) || {};
      if (cp[key]) return; // already done — no double XP

      firstTime = true;
      xpEarned = XP_PER_LESSON;

      // Local calendar day, not UTC: home reads dailyActivity by the profile's
      // timezone, so a UTC key would park UZ evening study on the wrong bar.
      const tz = profileTimeZone(snap.exists ? snap.data() : null);
      const today = localDateString(tz);
      const dailyRef = profileRef.collection("dailyActivity").doc(today);

      tx.set(
        profileRef,
        {
          courseProgress: { [key]: true },
          xp: FieldValue.increment(XP_PER_LESSON),
          completedLessons: FieldValue.increment(1),
          last_active_date: today,
        },
        { merge: true },
      );
      tx.set(
        dailyRef,
        {
          lessonsCompleted: FieldValue.increment(1),
          lessonSeconds: FieldValue.increment(lessonSeconds),
          date: today,
          timezone: tz,
        },
        { merge: true },
      );
    });

    return NextResponse.json({ ok: true, firstTime, xpEarned });
  } catch (error) {
    return apiError(error, "Could not save progress");
  }
}
