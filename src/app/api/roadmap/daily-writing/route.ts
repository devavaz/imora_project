import { NextResponse } from "next/server";

import { apiError } from "@/lib/api-error";
import { canUseProFeature } from "@/lib/pro/session";
import { MAX_CHALLENGE_DAY, challengeDay } from "@/lib/roadmap/days";
import { getDailyWriting } from "@/lib/roadmap/daily-writing";

export const dynamic = "force-dynamic";

/**
 * One day of the daily Challenge's Writing step — `?day=1..180`: the question
 * type and its content. Fetched on open, as the other steps are, because the
 * writing corpus is server-only (`session.ts` reads the whole paper's sets).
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
    return NextResponse.json(await getDailyWriting(day), {
      headers: { "Cache-Control": "private, no-cache", Vary: "Cookie" },
    });
  } catch (error) {
    return apiError(error, "Could not load the day's writing");
  }
}
