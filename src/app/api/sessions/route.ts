import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import {
  maxTotalFor,
  writePracticeSession,
} from "@/lib/session-write";
import { claimGradedBand, type BandedModule } from "@/lib/grade-band-receipt";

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

    // The session's own dedupe key, computed here because the band claim is
    // keyed on it too — the same submission may spend a grade receipt twice
    // (a retry), a different one may not.
    const submitId =
      typeof submit_id === "string" && submit_id
        ? submit_id
        : typeof source === "string" && typeof activity_type === "string"
          ? `${rawModule}:${source}:${activity_type}${incomplete ? ":i" : ""}`
          : null;

    // ── The band XP is paid from is not the caller's to assert ──
    // Writing and speaking are paid from the band and ignore `correct_count`
    // entirely, so an unclamped body field was an XP dispenser (see
    // `lib/grade-band-receipt.ts`). What is clamped is the *payout* band, not
    // the reported one: the estimate still lands on the session record and in
    // the attempts feed, because an optimistic number on a progress screen
    // costs nothing, and a learner whose receipt expired should not also lose
    // the band they can see. With no recent grade behind it the session files
    // and earns the participation award instead.
    const xpBand =
      rawModule === "writing" || rawModule === "speaking"
        ? await claimGradedBand(user.uid, rawModule as BandedModule, submitId).then((ceiling) =>
            ceiling != null && typeof band_estimate === "number"
              ? Math.min(band_estimate, ceiling)
              : null,
          )
        : undefined;

    const result = await writePracticeSession({
      uid: user.uid,
      module: rawModule || "drill",
      mode,
      topic,
      total_questions,
      correct_count,
      time_spent_seconds,
      band_estimate,
      xp_band: xpBand,
      source,
      activity_type,
      skill,
      incomplete: incomplete === true,
      drill_ids: Array.isArray(drill_ids) ? drill_ids : undefined,
      criteria: Array.isArray(criteria) ? criteria : undefined,
      submit_id: submitId,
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
