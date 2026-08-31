import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { cached } from "@/lib/content-cache";
import { getCachedLeaderboard } from "@/lib/leaderboard-cache";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";
import { currentSeason, SEASON_TZ } from "@/lib/leaderboard/season";
import { localDateString } from "@/lib/local-day";
import {
  fetchMonthlyField,
  fetchWeeklyField,
  joinProfiles,
  monthSeasonIds,
  type FieldEntry,
} from "@/lib/leaderboard/field-queries";
import { previewField, type FieldBoard } from "@/lib/leaderboard/preview";

export const dynamic = "force-dynamic";

/** How many learners each board carries. */
const FIELD_LIMIT = 60;

/**
 * The leaderboard field, one board per request: `?board=weekly` (default),
 * `monthly`, or `alltime`.
 *
 * Weekly reads one season's score docs, monthly aggregates the 4–6 seasons
 * overlapping the month, all-time reads the profiles top-N — none of them
 * ever scans all users. The global row lists are cached across instances;
 * only the isYou stamp is per-request.
 */
export async function GET(req: Request) {
  const user = await getUser();
  const limited = await checkRateLimit(callerKey(req, user?.uid), {
    scope: "leaderboard.get",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const uid = user?.uid ?? "";
    const params = new URL(req.url).searchParams;
    const board: FieldBoard =
      params.get("board") === "monthly"
        ? "monthly"
        : params.get("board") === "alltime"
          ? "alltime"
          : "weekly";

    // Dev-only: `?preview=1` renders a synthetic board so the field can be
    // designed against before real seasons carry scores. Hard-gated on
    // NODE_ENV — never reachable in production, and it writes nothing.
    if (process.env.NODE_ENV !== "production" && params.get("preview") === "1") {
      return NextResponse.json({ board, rows: previewField(board, uid) });
    }

    let rows: (FieldEntry & { isYou?: boolean })[];
    if (board === "alltime") {
      rows = (await getCachedLeaderboard(uid)).map((e) => ({
        id: e.id,
        name: e.name,
        xp: e.xp,
        rank: e.rank,
        days: 0,
        photo: e.photo,
        streak: e.streak,
        lifetimeXp: e.xp,
        isYou: e.isYou,
      }));
    } else if (board === "weekly") {
      const seasonId = currentSeason().id;
      rows = await cached(
        `lbfield:w:${seasonId}`,
        async () => joinProfiles(await fetchWeeklyField(seasonId, FIELD_LIMIT)),
        5 * 60 * 1000,
      );
    } else {
      const today = localDateString(SEASON_TZ);
      const month = today.slice(0, 7);
      rows = await cached(
        `lbfield:m:${month}`,
        async () =>
          joinProfiles(await fetchMonthlyField(monthSeasonIds(today), month, FIELD_LIMIT)),
        10 * 60 * 1000,
      );
    }

    return NextResponse.json({
      board,
      rows: rows.map((r) => ({ ...r, isYou: r.isYou ?? r.id === uid })),
    });
  } catch (error) {
    return apiError(error, "Could not load leaderboard");
  }
}
