import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { getCambridgeTest } from "@/data/cambridge/queries";
import { getMiniReadingExam } from "@/lib/content/mini-tests";
import { miniIdFromBookId } from "@/lib/mini-tests/types";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiBadRequest, apiError, apiForbidden, apiNotFound, apiUnauthorized } from "@/lib/api-error";
import { normalizeAnswers, scoreListeningExam, scoreReadingExam } from "@/lib/exam-score";
import { canAccessTestPack } from "@/lib/pro/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/exams/attempt?id=<practice_sessions id>
 *
 * A finished Reading/Listening attempt, in the shape `/api/exams/submit`
 * answered with when it was first scored, so the exam shell can reopen it in
 * its submitted state. The session stores only the reader's answers; the key,
 * transcripts and evidence are re-derived here by scoring those answers again
 * — the same code path, so a review can never disagree with the original
 * result beyond a key that has since been corrected.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "exams.attempt",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const id = new URL(req.url).searchParams.get("id");
  if (!id || id.length > 120) return apiBadRequest("Attempt id required");

  try {
    const snap = await db.collection("practice_sessions").doc(id).get();
    const x = snap.exists ? (snap.data() as Record<string, unknown>) : null;
    // Someone else's attempt is reported exactly like a missing one.
    if (!x || x.user_id !== user.uid) return apiNotFound("Attempt not found");

    const examModule = x.tab ?? x.module;
    if (examModule !== "reading" && examModule !== "listening") {
      return apiBadRequest("This attempt cannot be reviewed");
    }
    const m = typeof x.source === "string" ? x.source.match(/^(.+)\/test-(\d+)$/) : null;
    if (!m) return apiBadRequest("This attempt cannot be reviewed");
    const bookId = m[1];
    const testNumber = Number(m[2]);

    const miniId = miniIdFromBookId(bookId);
    if (!miniId) {
      const access = await canAccessTestPack(bookId, testNumber);
      if (!access.allowed) return apiForbidden("Pro required");
    }

    const test = miniId ? await getMiniReadingExam(miniId) : await getCambridgeTest(bookId, testNumber);
    if (!test) return apiNotFound("Test not found");

    const details = x.details as { answers?: unknown } | undefined;
    const answers = normalizeAnswers(details?.answers) ?? {};

    const part = typeof x.activity_type === "string" ? x.activity_type.match(/^(passage|section)-(\d)$/) : null;
    const restrictTo = part ? Number(part[2]) : null;

    let scored;
    if (examModule === "reading") {
      if (!Array.isArray(test.reading) || test.reading.length < 1) return apiNotFound("Test not found");
      scored = scoreReadingExam(
        test,
        answers,
        restrictTo === 1 || restrictTo === 2 || restrictTo === 3 ? restrictTo : undefined,
      );
    } else {
      if (!Array.isArray(test.listening) || test.listening.length < 1) return apiNotFound("Test not found");
      scored = scoreListeningExam(
        test,
        answers,
        restrictTo === 1 || restrictTo === 2 || restrictTo === 3 || restrictTo === 4 ? restrictTo : undefined,
      );
    }

    return NextResponse.json({
      id,
      module: examModule,
      bookId,
      testNumber,
      restrictTo: scored.activityType === "full" ? null : restrictTo,
      answers: Object.fromEntries(Object.entries(answers).map(([k, v]) => [String(k), v])),
      correct: scored.correct,
      total: scored.total,
      band: scored.band,
      correctAnswers: scored.correctAnswersJson,
      ...(scored.transcripts ? { transcripts: scored.transcripts } : {}),
      ...(scored.evidence && Object.keys(scored.evidence).length ? { evidence: scored.evidence } : {}),
      timeUsedSeconds: typeof x.time_spent_seconds === "number" ? x.time_spent_seconds : 0,
      sessionKey: `${examModule}:${x.source}:${scored.activityType}`,
    });
  } catch (e) {
    return apiError(e, "Could not load attempt");
  }
}
