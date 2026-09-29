import { NextResponse } from "next/server";

import { apiError } from "@/lib/api-error";
import { canUseProFeature } from "@/lib/pro/session";
import { MAX_CHALLENGE_DAY, challengeDay } from "@/lib/roadmap/days";
import { getDailyReading } from "@/lib/roadmap/daily-reading";

export const dynamic = "force-dynamic";

/** One day of the daily Challenge's Reading step — `?day=1..180`: the short text and its questions. */
export async function GET(req: Request) {
  const day = challengeDay(new URL(req.url).searchParams.get("day"));
  if (day === null) {
    return NextResponse.json({ error: `day must be 1–${MAX_CHALLENGE_DAY}` }, { status: 400 });
  }
  try {
    if (!(await canUseProFeature())) {
      return NextResponse.json({ error: "The Challenge is Pro" }, { status: 403 });
    }
    const reading = await getDailyReading(day);
    if (!reading) return NextResponse.json({ error: "No reading for that day" }, { status: 404 });
    return NextResponse.json(reading, { headers: { "Cache-Control": "private, no-cache", Vary: "Cookie" } });
  } catch (error) {
    return apiError(error, "Could not load the day's reading");
  }
}
