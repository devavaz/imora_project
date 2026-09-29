import { NextResponse } from "next/server";

import { apiError } from "@/lib/api-error";
import { canUseProFeature } from "@/lib/pro/session";
import { MAX_CHALLENGE_DAY, challengeDay } from "@/lib/roadmap/days";
import { getDailyWords } from "@/lib/roadmap/daily-words";

export const dynamic = "force-dynamic";

/**
 * One day's cards for the daily Challenge's Words step — `?day=1..180`.
 *
 * Fetched when the card is opened rather than sent with the page, because the
 * day is picked on the client and a 30-day road would otherwise carry 300
 * words nobody opens. The Challenge is a whole-surface Pro feature, so the
 * gate is the same one the page applies.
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
    const words = await getDailyWords(day);
    if (!words) return NextResponse.json({ error: "No words for that day" }, { status: 404 });
    return NextResponse.json(words, { headers: { "Cache-Control": "private, no-cache", Vary: "Cookie" } });
  } catch (error) {
    return apiError(error, "Could not load the day's words");
  }
}
