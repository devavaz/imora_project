import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { getDrillById } from "@/data/drills/queries";
import { canAccessDrill } from "@/lib/pro/server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import { normalizeAnswers } from "@/lib/exam-score";
import { scoreGroup, type AnswerValue } from "@/lib/scoring";
import type { DrillSubmitResult } from "@/lib/drills-wire";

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
      return NextResponse.json({ error: "Invalid drillId" }, { status: 400 });
    }

    // Same freemium gate as item load — never return answer keys for locked drills.
    const access = await canAccessDrill(drillId);
    if (!access.found) {
      return NextResponse.json({ error: "Drill not found" }, { status: 404 });
    }
    if (!access.allowed) {
      return NextResponse.json({ error: "Pro required" }, { status: 403 });
    }

    const answers = normalizeAnswers(body?.answers);
    if (!answers) {
      return NextResponse.json({ error: "Answers required" }, { status: 400 });
    }

    const drill = await getDrillById(drillId);
    if (!drill) {
      return NextResponse.json({ error: "Drill not found" }, { status: 404 });
    }

    const [start, end] = drill.group.range;
    const total = Math.max(0, end - start + 1);
    const correct = scoreGroup(drill.group, answers, drill.answers);

    const correctAnswersJson: Record<string, AnswerValue> = {};
    for (const [k, v] of Object.entries(drill.answers)) {
      correctAnswersJson[String(k)] = v;
    }

    // Typed as the shared wire contract so a drifted field is a compile
    // error here, not a silent surprise in a client.
    const result: DrillSubmitResult = {
      ok: true,
      drillId: drill.id,
      correct,
      total,
      correctAnswers: correctAnswersJson,
      ...(drill.listening?.transcript
        ? { transcript: drill.listening.transcript }
        : {}),
    };
    return NextResponse.json(result);
  } catch (e) {
    return apiError(e, "Could not score drill");
  }
}
