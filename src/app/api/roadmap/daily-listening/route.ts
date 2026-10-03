import { NextResponse } from "next/server";

import { apiError } from "@/lib/api-error";
import { getPodcastTable } from "@/lib/content/podcast-table";
import { tableGroup } from "@/lib/podcast-table";
import { canUseProFeature } from "@/lib/pro/session";
import { MAX_CHALLENGE_DAY, challengeDay } from "@/lib/roadmap/days";
import { getDailyListening } from "@/lib/roadmap/daily-listening";

export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-cache", Vary: "Cookie" };

/** The day's plan and its table, or the response that says why not. */
async function load(req: Request) {
  const day = challengeDay(new URL(req.url).searchParams.get("day"));
  if (day === null) {
    return { error: NextResponse.json({ error: `day must be 1–${MAX_CHALLENGE_DAY}` }, { status: 400 }) };
  }
  if (!(await canUseProFeature())) {
    return { error: NextResponse.json({ error: "The Challenge is Pro" }, { status: 403 }) };
  }
  const listening = getDailyListening(day);
  const table = listening ? await getPodcastTable(listening.episodeId) : undefined;
  if (!listening || !table) {
    return { error: NextResponse.json({ error: "No listening for that day" }, { status: 404 }) };
  }
  return { listening, table };
}

/**
 * One day of the daily Challenge's Listening step — `?day=1..180`: the podcast
 * episode to play, its table (no answers), and the timed sentences its
 * dictation replays. Fetched on open, behind the same Pro gate as the page.
 */
export async function GET(req: Request) {
  try {
    const got = await load(req);
    if (got.error) return got.error;
    const { clips: _key, ...listening } = got.listening;
    return NextResponse.json({ ...listening, group: tableGroup(got.table) }, { headers: PRIVATE });
  } catch (error) {
    return apiError(error, "Could not load the day's listening");
  }
}

/**
 * Check: the table's accepted answers and, per question, the line that carried
 * it — sent only now, so the key never reaches the page before the student
 * has written their answers. Marking happens on the page against these.
 */
export async function POST(req: Request) {
  try {
    const got = await load(req);
    if (got.error) return got.error;
    return NextResponse.json(
      { correctAnswers: got.table.answers, clips: got.listening.clips },
      { headers: PRIVATE },
    );
  } catch (error) {
    return apiError(error, "Could not check your answers");
  }
}
