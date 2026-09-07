import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { AGGREGATES_COLLECTION, RECENT_DOC, type SessionFingerprint } from "@/lib/aggregates";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import { sessionsToTypeAccuracy, weakestType } from "@/lib/drills/type-accuracy";

export const dynamic = "force-dynamic";

/**
 * GET /api/drills/accuracy
 *
 * A learner's accuracy per question type, so the hub can show them their own
 * numbers instead of the same grid of drill counts it shows everyone.
 *
 * **One document read.** `profiles/{uid}/aggregates/recent` already holds the
 * last 50 session fingerprints for the dashboard, and a drill session already
 * carries its question type in `activity_type` — so this needs no query, no new
 * column and no write path. Fetched by the client after paint rather than
 * awaited in the page, so the hub still renders without a per-user read.
 *
 * `?skill=reading|listening` scopes the fold. The hubs are separate rooms and
 * almost every question type appears in both, so an unscoped answer credits a
 * reader's reading record to the listening grid. Absent, the answer is the
 * unscoped one — which is what the planner and the dashboard want.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "drills.accuracy",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const doc = await db
      .collection("profiles")
      .doc(user.uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(RECENT_DOC)
      .get();

    const sessions = doc.exists
      ? ((doc.data()?.sessions ?? []) as SessionFingerprint[])
      : [];
    const asked = new URL(req.url).searchParams.get("skill");
    const skill = asked === "reading" || asked === "listening" ? asked : undefined;
    const byType = sessionsToTypeAccuracy(sessions, skill);

    return NextResponse.json({
      ok: true,
      byType,
      weakest: weakestType(byType),
      // How far back the numbers reach, so the client can say so rather than
      // implying this is a lifetime record.
      sessions: sessions.length,
    });
  } catch (e) {
    return apiError(e, "Could not load drill accuracy");
  }
}
