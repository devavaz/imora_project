import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { getCambridgeTest } from "@/data/cambridge/queries";
import { getMiniReadingExam } from "@/lib/content/mini-tests";
import { miniIdFromBookId } from "@/lib/mini-tests/types";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiBadRequest, apiError, apiForbidden, apiNotFound, apiUnauthorized } from "@/lib/api-error";
import {
  normalizeAnswers,
  scoreListeningExam,
  scoreReadingExam,
} from "@/lib/exam-score";
import { canAccessTestPack } from "@/lib/pro/server";
import { trackServerAsync } from "@/lib/analytics/server";
import { writePracticeSession } from "@/lib/session-write";

export const dynamic = "force-dynamic";

/**
 * POST /api/exams/submit
 * Server-side score Reading/Listening against the official answer key, then
 * persist the session. Returns scores + answer key for the results UI.
 *
 * Body:
 *   module: "reading" | "listening"
 *   bookId, testNumber
 *   answers: Record<qNum, string | string[]>
 *   restrictToPart?: 1|2|3  (reading)
 *   restrictToSection?: 1|2|3|4  (listening)
 *   durationSeconds?: number
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "exams.submit",
    limit: 20,
    windowMs: 5 * 60_000,
  });
  if (limited) return limited;

  try {
    const body = await req.json();
    const examModule = body?.module;
    const bookId = body?.bookId;
    const testNumber = Number(body?.testNumber);

    if (examModule !== "reading" && examModule !== "listening") {
      return apiBadRequest("Invalid module");
    }
    if (typeof bookId !== "string" || !bookId || !Number.isFinite(testNumber) || testNumber < 1) {
      return apiBadRequest("Invalid book/test");
    }

    // A reading mini test (`mini-reading:<id>`) is one passage in the same
    // question model, scored by the same code below. Mini tests are free, so
    // there is no pack to gate.
    const miniId = miniIdFromBookId(bookId);
    if (miniId && examModule !== "reading") return apiBadRequest("Mini tests are reading only");

    // Same freemium gate as the exam page / audio route — don't score (or
    // leak keys/transcripts for) packs the user cannot access.
    if (!miniId) {
      const access = await canAccessTestPack(bookId, testNumber);
      if (!access.allowed) return apiForbidden("Pro required");
    }

    const answers = normalizeAnswers(body?.answers);
    if (!answers) return apiBadRequest("Answers required");
    // A blank sheet is a real outcome — the clock ran out, or a section of a
    // full mock was skipped — and refusing it left the paper unsubmittable:
    // the confirm dialog offered Submit, the server said no, and a mock could
    // not advance past that section. It is scored (0) and reviewed like any
    // other, but filed as incomplete: no XP, and no credit towards the streak
    // for handing in nothing.
    const blank = Object.keys(answers).length === 0;

    const test = miniId ? await getMiniReadingExam(miniId) : await getCambridgeTest(bookId, testNumber);
    if (!test) return apiNotFound("Test not found");

    const durationSeconds =
      typeof body?.durationSeconds === "number" && body.durationSeconds >= 0
        ? Math.min(Math.floor(body.durationSeconds), 6 * 3600)
        : 0;

    let scored;
    if (examModule === "reading") {
      const part = body?.restrictToPart;
      const restrictToPart =
        part === 1 || part === 2 || part === 3 ? (part as 1 | 2 | 3) : undefined;
      if (!Array.isArray(test.reading) || test.reading.length < 1) {
        return NextResponse.json({ error: "No reading data" }, { status: 400 });
      }
      scored = scoreReadingExam(test, answers, restrictToPart);
    } else {
      const sec = body?.restrictToSection;
      const restrictToSection =
        sec === 1 || sec === 2 || sec === 3 || sec === 4
          ? (sec as 1 | 2 | 3 | 4)
          : undefined;
      if (!Array.isArray(test.listening) || test.listening.length < 1) {
        return NextResponse.json({ error: "No listening data" }, { status: 400 });
      }
      scored = scoreListeningExam(test, answers, restrictToSection);
    }

    const source = `${bookId}/test-${testNumber}`;
    const label = miniId
      ? "Reading mini test"
      : examModule === "reading"
        ? scored.activityType.startsWith("passage-")
          ? `Reading · Passage ${scored.activityType.split("-")[1]}`
          : "Reading test"
        : scored.activityType.startsWith("section-")
          ? `Listening · Section ${scored.activityType.split("-")[1]}`
          : "Listening test";

    const result = await writePracticeSession({
      uid: user.uid,
      module: examModule,
      topic: label,
      total_questions: scored.total,
      correct_count: scored.correct,
      time_spent_seconds: durationSeconds,
      band_estimate: scored.band,
      source,
      activity_type: scored.activityType,
      // Its own dedupe key: a real attempt minutes after a blank one must not
      // be answered with the blank one's record.
      submit_id: `${examModule}:${source}:${scored.activityType}${blank ? ":blank" : ""}`,
      incomplete: blank,
      details: {
        answers,
        // Keep a compact review payload; full answers already returned to client.
      },
      server_scored: true,
    });

    // Activation, measured where it cannot be faked: the browser reports a
    // drill, but a scored exam only exists because the server scored it.
    // `duplicate` is passed through rather than filtered so a re-submit is
    // visible instead of silently inflating the count.
    trackServerAsync("exam_submitted", user.uid, {
      module: examModule,
      source,
      band: scored.band,
      correct: scored.correct,
      total: scored.total,
      duplicate: result.duplicate ?? false,
    });

    // Client also calls markTestDone; server can't touch localStorage.
    // Return sessionKey so client can mark completion optimistically — but
    // not for a blank sheet, which must not mark the paper Done.
    const sessionKey = `${examModule}:${source}:${scored.activityType}`;

    return NextResponse.json({
      ok: true,
      correct: scored.correct,
      total: scored.total,
      band: scored.band,
      activityType: scored.activityType,
      // A blank sheet earns a score of 0, not the answer key: the key is the
      // reward for an attempt, and three blank "attempts" must not hand over
      // every answer at no cost.
      ...(blank
        ? { incomplete: true }
        : {
            correctAnswers: scored.correctAnswersJson,
            // Listening: reveal transcripts only after a successful submit.
            ...(scored.transcripts ? { transcripts: scored.transcripts } : {}),
            // Stripped from the page payload with the key; review reads it here.
            ...(scored.evidence && Object.keys(scored.evidence).length
              ? { evidence: scored.evidence }
              : {}),
            sessionKey,
          }),
      xp_earned: result.xp_earned,
      duplicate: result.duplicate ?? false,
    });
  } catch (e) {
    return apiError(e, "Could not score exam");
  }
}
