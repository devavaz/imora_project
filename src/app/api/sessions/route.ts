import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import {
  maxTotalFor,
  writePracticeSession,
} from "@/lib/session-write";

export const dynamic = "force-dynamic";

// POST /api/sessions — save a completed practice session.
// Reading/Listening full exams MUST use /api/exams/submit (server-side scoring).
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "sessions.post",
    limit: 30,
    windowMs: 5 * 60_000,
  });
  if (limited) return limited;

  try {
    const body = await request.json();
    const {
      mode,
      topic,
      total_questions,
      correct_count,
      time_spent_seconds,
      module,
      band_estimate,
      source,
      activity_type,
      criteria,
      skill,
      incomplete,
      drill_ids,
      submit_id,
      details,
    } = body;

    if (
      typeof correct_count !== "number" ||
      typeof total_questions !== "number" ||
      !Number.isInteger(correct_count) ||
      !Number.isInteger(total_questions) ||
      correct_count < 0 ||
      total_questions < 0 ||
      correct_count > total_questions
    ) {
      return NextResponse.json({ error: "Invalid session data" }, { status: 400 });
    }

    const rawModule =
      typeof module === "string" && module
        ? module
        : typeof mode === "string"
          ? mode
          : "";

    // Objective Cambridge exams: scores are only accepted via /api/exams/submit.
    if (rawModule === "reading" || rawModule === "listening") {
      return NextResponse.json(
        {
          error:
            "Reading and Listening sessions must be submitted via /api/exams/submit for server-side scoring",
        },
        { status: 400 },
      );
    }

    const maxTotal = maxTotalFor(rawModule || "drill");
    if (total_questions > maxTotal) {
      return NextResponse.json(
        { error: `total_questions exceeds max ${maxTotal} for this activity` },
        { status: 400 },
      );
    }

    const result = await writePracticeSession({
      uid: user.uid,
      module: rawModule || "drill",
      mode,
      topic,
      total_questions,
      correct_count,
      time_spent_seconds,
      band_estimate,
      source,
      activity_type,
      skill,
      incomplete: incomplete === true,
      drill_ids: Array.isArray(drill_ids) ? drill_ids : undefined,
      criteria: Array.isArray(criteria) ? criteria : undefined,
      submit_id:
        typeof submit_id === "string"
          ? submit_id
          : typeof source === "string" && typeof activity_type === "string"
            ? `${rawModule}:${source}:${activity_type}${incomplete ? ":i" : ""}`
            : null,
      details: details && typeof details === "object" ? details : null,
      server_scored: false,
    });

    return NextResponse.json({
      ok: true,
      xp_earned: result.xp_earned,
      ...(result.duplicate ? { duplicate: true } : {}),
    });
  } catch (error) {
    return apiError(error, "Could not save session");
  }
}
