import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { isFreeAdmissionLesson, isFreeGrammarLesson } from "@/lib/pro/access";
import { canAccessAdmission, getSessionIsPro } from "@/lib/pro/session";
import { isGrammarNodeFree } from "@/lib/pro/grammar-road";
import { awardLessonCompletion } from "@/lib/lessons/award";
import { autoCompletePlanTasks } from "@/lib/planner/auto-complete.server";
import { XP_PER_LESSON } from "@/lib/curriculum-core";
import { PRACTICE_BONUS_XP } from "@/lib/exercises/score";
import { isLessonKind, type LessonKind } from "@/lib/lessons/keys";
import { trackServerAsync } from "@/lib/analytics/server";
import {
  resolveLesson,
  type LessonIds,
  type ResolvedLesson,
} from "@/lib/lessons/resolve.server";

export const dynamic = "force-dynamic";

/**
 * Completion + XP for every lesson surface: courses, admission packages,
 * the `/grammar` curriculum nodes and The Road.
 *
 * One endpoint because there is one completion map and one payout rule (see
 * `lib/lessons/award`). `/api/courses/lesson-progress` still exists and writes
 * through the same helper — the courses client calls it.
 *
 * Paid content is gated here as well as on the page. A lesson the account
 * cannot open must not pay for itself, or the paywall becomes an XP dispenser.
 */

// GET — the whole completion map ("<skill>/<course>/<lesson>", "admission/…", …)
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "lessons-progress.get",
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

/** True when the account may open this lesson — mirrors the page's own gate. */
async function canOpen(lesson: ResolvedLesson): Promise<boolean> {
  if (lesson.kind === "package") {
    if (isFreeAdmissionLesson(lesson.packageSlug ?? "", lesson.index)) return true;
    const { allowed } = await canAccessAdmission();
    return allowed;
  }
  if (lesson.kind === "grammar") {
    if (isFreeGrammarLesson(lesson.index)) return true;
    return getSessionIsPro();
  }
  if (lesson.kind === "curriculum") {
    // The kind matters: checkpoints are free to everyone, and dropping the
    // argument answered "not free" for every one of them.
    if (isGrammarNodeFree(lesson.nodeId ?? "", lesson.nodeKind)) return true;
    return getSessionIsPro();
  }
  // Course lessons keep their historical behaviour (the page gates them).
  return true;
}

// POST — mark one lesson complete. Idempotent; XP is paid once per lesson, ever.
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "lessons-progress.post",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = (await request.json()) as LessonIds & {
      kind?: unknown;
      flawless?: unknown;
    };
    if (!isLessonKind(body.kind)) return apiBadRequest("Unknown lesson kind");
    const kind: LessonKind = body.kind;

    const lesson = await resolveLesson(kind, body);
    if (!lesson) return apiBadRequest("Unknown lesson");

    if (!(await canOpen(lesson))) {
      return NextResponse.json({ error: "Locked" }, { status: 403 });
    }

    // The practice bonus. Client-reported (see `lib/exercises/score`), so it
    // is bounded twice: only a lesson that actually has exercises can claim it,
    // and the award is idempotent per lesson key like everything else here.
    const bonus = lesson.hasPractice && body.flawless === true ? PRACTICE_BONUS_XP : 0;

    const result = await awardLessonCompletion({
      uid: user.uid,
      key: lesson.key,
      minutes: lesson.minutes,
      xp: XP_PER_LESSON + bonus,
    });

    // Tick the study-plan row this lesson answers, if the plan asked for it
    // today. A lesson records no practice session, so it cannot ride the join
    // that drills and exams use (`lib/session-write.ts`) and has to call it
    // here — without this the reader finishes the lesson Today's Route sent
    // them to, is paid the XP, and comes back to find the row still open.
    //
    // Swallowed on failure for the same reason the session path swallows it:
    // the tick is a convenience over a completion that is already recorded,
    // and taking the XP down with a plan write would be the wrong trade.
    const plannerTicked = await autoCompletePlanTasks(user.uid, result.day, {
      lessonKey: lesson.key,
    }).catch((err) => {
      console.error("[lessons.progress] plan tick failed", err);
      return [] as string[];
    });

    // `awarded` is false on a re-finish (the completion map is idempotent), so
    // it carries the difference between "learned something" and "opened it
    // again" without a second event name — which is what this comment claimed
    // while the property was not actually sent, leaving the funnel unable to
    // tell a first completion from a reread.
    trackServerAsync("lesson_completed", user.uid, {
      kind,
      key: lesson.key,
      flawless: body.flawless === true,
      bonus,
      awarded: result.firstTime,
    });

    return NextResponse.json({ ok: true, key: lesson.key, bonus, plannerTicked, ...result });
  } catch (error) {
    return apiError(error, "Could not save progress");
  }
}
