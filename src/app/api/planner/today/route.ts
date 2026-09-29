import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { readRecentSessions } from "@/lib/recent-sessions";
import { toDaySession, DAY_WINDOW_HOURS, type DaySession } from "@/lib/planner/day-timeline";

export const dynamic = "force-dynamic";

// GET /api/planner/today — what the reader practised in the last day, with
// real start and end times, for the day-planner timeline.
//
// Read from the recent-sessions aggregate — one primary-key lookup of a small
// doc — rather than `practice_sessions`, whose rows carry each session's
// answers and essay text. The timeline needs when, what and how well; the
// aggregate holds exactly that, newest first, capped at the same fifty rows
// the query would have scanned.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.today",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const recent = await readRecentSessions(user.uid);
    const since = Date.now() - DAY_WINDOW_HOURS * 3_600_000;
    const sessions: DaySession[] = [];
    for (const [i, row] of recent.entries()) {
      // The aggregate keeps no document ids; the finish time plus position is
      // unique within one response, which is all a React key needs.
      const s = toDaySession(`${row.completed_at ?? "s"}#${i}`, row as Record<string, unknown>);
      if (!s) continue;
      if (Date.parse(s.endAt) < since) break;
      sessions.push(s);
    }
    return NextResponse.json(
      { sessions },
      // Per-user and changes with every session: never shared, never stored.
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return apiError(error, "Could not load today");
  }
}
