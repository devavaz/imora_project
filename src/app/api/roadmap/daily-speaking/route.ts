import { NextResponse } from "next/server";

import { apiError } from "@/lib/api-error";
import { canUseProFeature } from "@/lib/pro/session";
import { MAX_CHALLENGE_DAY, challengeDay } from "@/lib/roadmap/days";
import { getDailySpeaking } from "@/lib/roadmap/daily-speaking";

export const dynamic = "force-dynamic";

/**
 * One day of the daily Challenge's Speaking step — `?day=1..180`: the
 * Speaking-room turn the day asks, with its rendered model answer and the
 * examiner's clips for her lines on it. Fetched on open, as the other steps
 * are, because the model answers are Pro content and must not sit in a
 * client chunk (`src/lib/content/rules.test.ts`).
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
    return NextResponse.json(getDailySpeaking(day), {
      headers: { "Cache-Control": "private, no-cache", Vary: "Cookie" },
    });
  } catch (error) {
    return apiError(error, "Could not load the day's speaking");
  }
}
