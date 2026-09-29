import { NextResponse } from "next/server";

import { apiError } from "@/lib/api-error";
import { canUseProFeature } from "@/lib/pro/session";
import { MAX_CHALLENGE_DAY, challengeDay } from "@/lib/roadmap/days";
import { checkDailyReading } from "@/lib/roadmap/daily-reading";

export const dynamic = "force-dynamic";

/**
 * After Check: the three answers, where each sits in the text, and the "same
 * meaning" pairs. Its own request because all three name the answers.
 */
export async function GET(req: Request) {
  const day = challengeDay(new URL(req.url).searchParams.get("day"));
  if (day === null) {
    return NextResponse.json({ error: `day must be 1–${MAX_CHALLENGE_DAY}` }, { status: 400 });
  }
  try {
    if (!(await canUseProFeature())) {
      return NextResponse.json({ error: "The Challenge is Pro" }, { status: 403 });
    }
    const result = await checkDailyReading(day);
    if (!result) return NextResponse.json({ error: "No reading for that day" }, { status: 404 });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
  } catch (error) {
    return apiError(error, "Could not check the reading");
  }
}
