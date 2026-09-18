import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { getAnswerTimings } from "@/data/tts/timings";
import { isRetryableDbError } from "@/lib/db/client";
import { canAccessDrill } from "@/lib/pro/drills";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import {
  apiBadRequest,
  apiError,
  apiForbidden,
  apiNotFound,
  apiUnauthorized,
  apiUnavailable,
} from "@/lib/api-error";
import { normalizeAnswers } from "@/lib/exam-score";
import { scoreGroup, type AnswerValue } from "@/lib/scoring";
import { collectEvidence, type DrillSubmitResult } from "@/lib/drills-wire";
import { trackServerAsync } from "@/lib/analytics/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/drills/submit
 * Server-side score one drill against its answer key. Answers (and listening
 * transcripts) are not sent on the drill page payload — only returned here.
 *
 * Body: { drillId: string, answers: Record<qNum, string | string[]> }
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "drills.submit",
    limit: 40,
    windowMs: 5 * 60_000,
  });
  if (limited) return limited;

  try {
    const body = await req.json();
    const drillId = body?.drillId;
    if (typeof drillId !== "string" || !drillId || drillId.length > 200) {
      return apiBadRequest("Invalid drillId");
    }

    // Same freemium gate as item load — never return answer keys for locked drills.
    const access = await canAccessDrill(drillId);
    if (!access.found) return apiNotFound("Drill not found");
    // "We could not read your account" is not "you need to buy something". The
    // learner has already done the work at this point; a 403 sends them to the
    // pricing page and loses the attempt, a 503 gets retried.
    if (access.degraded) {
      return apiUnavailable("Could not check your access just now — try again");
    }
    if (!access.allowed) return apiForbidden("Pro required");

    const answers = normalizeAnswers(body?.answers);
    if (!answers) {
      return apiBadRequest("Answers required");
    }

    // The gate already loaded it; loading it again is a second full row read
    // per submit and a window in which the two copies could disagree.
    const drill = access.drill;
    if (!drill) return apiNotFound("Drill not found");

    const [start, end] = drill.group.range;
    const total = Math.max(0, end - start + 1);
    const correct = scoreGroup(drill.group, answers, drill.answers);

    const correctAnswersJson: Record<string, AnswerValue> = {};
    for (const [k, v] of Object.entries(drill.answers)) {
      correctAnswersJson[String(k)] = v;
    }

    // The excerpt each answer turns on. Stripped from the drill payload by
    // `forClientDrill`, so this is where review gets it — the passage groups
    // are included because a reading drill repeats its group there and the
    // evidence may be authored on either copy.
    const evidence = collectEvidence([drill.group, ...(drill.passage?.groups ?? [])]);

    // Typed as the shared wire contract so a drifted field is a compile
    // error here, not a silent surprise in a client.
    const result: DrillSubmitResult = {
      ok: true,
      drillId: drill.id,
      correct,
      total,
      correctAnswers: correctAnswersJson,
      ...(Object.keys(evidence).length ? { evidence } : {}),
      ...(drill.listening?.transcript
        ? { transcript: drill.listening.transcript }
        : {}),
      // Only listening has these, and only once the episode has been aligned.
      ...(drill.skill === "listening"
        ? (() => {
            const t = getAnswerTimings(drill.id);
            return t ? { answerTimings: t as Record<string, { at: number; from: number; to: number }> } : {};
          })()
        : {}),
    };

    // The activation step between signing up and meeting the paywall, and the
    // one the funnel was missing: `exam_submitted` only fires for a full
    // 40-question paper, which most readers never sit. A drill is the thing
    // almost everyone does first, and doing one is what "activated" means here.
    //
    // Fired from the scorer rather than the browser for the same reason
    // `exam_submitted` is — this drill was scored against a key the client
    // never received, so the event cannot be fabricated. `questionType` rides
    // along because the hub already reports per-type accuracy, so the funnel
    // and that panel can be read against each other.
    trackServerAsync("drill_completed", user.uid, {
      drill_id: drill.id,
      skill: drill.skill,
      question_type: drill.questionType,
      difficulty: drill.difficulty ?? "cambridge",
      correct,
      total,
    });

    return NextResponse.json(result);
  } catch (e) {
    // A database that is briefly unreachable is not a bad request and not a
    // missing drill: it is this server, now, and the same submit will work in
    // a moment. Said as a 503, `postJsonWithRetry` on the drill page retries
    // it; said as a 500 the learner is left to press Submit again themselves,
    // and said as a 404 (what a swallowed error used to produce) they are told
    // the drill in front of them does not exist.
    if (isRetryableDbError(e)) {
      return apiError(e, "Could not reach the database — try again", 503);
    }
    return apiError(e, "Could not score drill");
  }
}
