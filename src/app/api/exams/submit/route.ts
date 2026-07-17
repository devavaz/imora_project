import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { getCambridgeTest } from "@/data/cambridge/queries";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import {
  normalizeAnswers,
  scoreListeningExam,
  scoreReadingExam,
} from "@/lib/exam-score";
import { canAccessTestPack } from "@/lib/pro/server";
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
      return NextResponse.json({ error: "Invalid module" }, { status: 400 });
    }
    if (typeof bookId !== "string" || !bookId || !Number.isFinite(testNumber) || testNumber < 1) {
      return NextResponse.json({ error: "Invalid book/test" }, { status: 400 });
    }

    // Same freemium gate as the exam page / audio route — don't score (or
    // leak keys/transcripts for) packs the user cannot access.
    const access = await canAccessTestPack(bookId, testNumber);
    if (!access.allowed) {
      return NextResponse.json({ error: "Pro required" }, { status: 403 });
    }

    const answers = normalizeAnswers(body?.answers);
    if (!answers || Object.keys(answers).length === 0) {
      return NextResponse.json({ error: "Answers required" }, { status: 400 });
    }

    const test = await getCambridgeTest(bookId, testNumber);
    if (!test) {
      return NextResponse.json({ error: "Test not found" }, { status: 404 });
    }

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
    const label =
      examModule === "reading"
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
      submit_id: `${examModule}:${source}:${scored.activityType}`,
      details: {
        answers,
        // Keep a compact review payload; full answers already returned to client.
      },
      server_scored: true,
    });

    // Client also calls markTestDone; server can't touch localStorage.
    // Return sessionKey so client can mark completion optimistically.
    const sessionKey = `${examModule}:${source}:${scored.activityType}`;

    return NextResponse.json({
      ok: true,
      correct: scored.correct,
      total: scored.total,
      band: scored.band,
      activityType: scored.activityType,
      correctAnswers: scored.correctAnswersJson,
      // Listening: reveal transcripts only after a successful submit.
      ...(scored.transcripts ? { transcripts: scored.transcripts } : {}),
      xp_earned: result.xp_earned,
      duplicate: result.duplicate ?? false,
      sessionKey,
    });
  } catch (e) {
    return apiError(e, "Could not score exam");
  }
}
