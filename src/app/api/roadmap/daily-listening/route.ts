import { NextResponse } from "next/server";

import { apiError } from "@/lib/api-error";
import { canUseProFeature } from "@/lib/pro/session";
import { MAX_CHALLENGE_DAY, challengeDay } from "@/lib/roadmap/days";
import { getDailyListening } from "@/lib/roadmap/daily-listening";

export const dynamic = "force-dynamic";

/**
 * One day of the daily Challenge's Listening step — `?day=1..180`: the drill to
 * take and the timed sentences its dictation replays. Fetched on open, like
 * the Words step, and behind the same Pro gate as the page.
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
    const listening = getDailyListening(day);
    if (!listening) return NextResponse.json({ error: "No listening for that day" }, { status: 404 });
    return NextResponse.json(listening, { headers: { "Cache-Control": "private, no-cache", Vary: "Cookie" } });
  } catch (error) {
    return apiError(error, "Could not load the day's listening");
  }
}
