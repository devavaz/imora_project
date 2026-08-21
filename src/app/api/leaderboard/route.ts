import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { getCachedLeaderboard } from "@/lib/leaderboard-cache";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";
import {
  currentSeason,
  seasonEndsAtMs,
  seasonLabel,
  seasonProgress,
  SEASON_TZ,
} from "@/lib/leaderboard/season";
import { localDateString } from "@/lib/local-day";
import {
  DEFAULT_TIER,
  parseDivisionId,
  tierByKey,
  zonesFor,
} from "@/lib/leaderboard/leagues";
import { SCORES_COLLECTION, scoreDocId, provisionalDivision } from "@/lib/leaderboard/record";
import { fetchDivisionBoard, fetchDivisionCount, type DivisionBoard } from "@/lib/leaderboard/queries";
import { previewBoard } from "@/lib/leaderboard/preview";

export const dynamic = "force-dynamic";

function previewBoardResult(days: string[], uid: string): DivisionBoard {
  const rows = previewBoard(days, uid);
  return {
    rows,
    size: rows.length,
    leaderXp: rows[0]?.xp ?? 0,
    you: rows.find((r) => r.isYou) ?? null,
  };
}

/**
 * The weekly board the signed-in learner is competing in, plus the all-time
 * top ten as a second tab.
 *
 * A learner who hasn't practised yet this season has no score doc and so no
 * division. Rather than showing them nothing, they get their tier's first
 * division as a preview and `you.placed: false` — the board they are about to
 * join, with the door open.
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
    const season = currentSeason();

    // Dev-only: `?preview=1` renders a synthetic board so the ladder can be
    // designed against before real seasons carry scores. Hard-gated on
    // NODE_ENV — never reachable in production, and it writes nothing.
    const params = new URL(req.url).searchParams;
    const preview = process.env.NODE_ENV !== "production" && params.get("preview") === "1";
    // `&tier=silver` previews a mid-ladder league, where relegation is live.
    const previewTier = preview ? tierByKey(params.get("tier")).key : null;


    // One doc read tells us the division and today's ranked XP without
    // touching the board query.
    const [scoreSnap, profileSnap] = await Promise.all([
      uid ? db.collection(SCORES_COLLECTION).doc(scoreDocId(season.id, uid)).get() : null,
      uid ? db.collection("profiles").doc(uid).get() : null,
    ]);
    const scoreData = scoreSnap?.exists ? scoreSnap.data() : null;
    const profileTier = String(profileSnap?.data()?.leagueTier || DEFAULT_TIER);

    const divisionId =
      (typeof scoreData?.division_id === "string" && scoreData.division_id) ||
      provisionalDivision(profileTier);
    const { tier: ownTier, index: divisionIndex } = parseDivisionId(divisionId);
    const tier = previewTier ?? ownTier;

    const [board, divisionCount, allTime] = await Promise.all([
      preview
        ? previewBoardResult(season.days, uid)
        : fetchDivisionBoard({ seasonId: season.id, divisionId, uid, top: 30 }),
      fetchDivisionCount(season.id, tier),
      getCachedLeaderboard(uid),
    ]);

    const zones = zonesFor(board.size, tier);
    const tierDef = tierByKey(tier);
    const todayKey = localDateString(SEASON_TZ);

    return NextResponse.json({
      season: {
        id: season.id,
        number: season.number,
        label: seasonLabel(season),
        days: season.days,
        todayYmd: todayKey,
        endsAt: seasonEndsAtMs(season),
        progress: seasonProgress(season),
      },
      league: {
        tier: tierDef.key,
        tierName: tierDef.name,
        tierHex: tierDef.hex,
        divisionIndex,
        divisionCount: Math.max(divisionCount, divisionIndex),
        size: board.size,
        promote: zones.promote,
        relegate: zones.relegate,
      },
      you: {
        placed: preview || Boolean(scoreData),
        rank: board.you?.rank ?? null,
        xp: board.you?.xp ?? (Number(scoreData?.xp) || 0),
        todayXp: Number(board.you?.days?.[todayKey]) || 0,
      },
      rows: board.rows,
      leaderXp: board.leaderXp,
      allTime,
    });
  } catch (error) {
    return apiError(error, "Could not load leaderboard");
  }
}
