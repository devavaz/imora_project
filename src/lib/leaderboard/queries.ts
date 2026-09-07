/**
 * Leaderboard reads.
 *
 * Raw SQL rather than the document-store query builder: ranking needs
 * `RANK() OVER` and a two-key sort, neither of which the Firestore-shaped
 * wrapper models. Everything still lives in the same `documents` table, so the
 * writes stay transactional with the rest of the session write.
 *
 * IMPORTANT: the WHERE/ORDER expressions below must byte-match the expression
 * index in scripts/db/db-init.mjs (`documents_leaderboard_scores_idx`). Postgres
 * matches expression indexes by parse-tree equality — swapping `#>>` for `->>`
 * silently turns this into a sequential scan over every document in the table.
 */

import { sql } from "@/lib/db/client";
import { SCORES_COLLECTION } from "./record";

export interface BoardRow {
  uid: string;
  name: string;
  xp: number;
  rank: number;
  /** ymd → ranked XP earned that day. */
  days: Record<string, number>;
  isYou: boolean;
}

export interface DivisionBoard {
  rows: BoardRow[];
  /** How many learners are in the division (not how many rows came back). */
  size: number;
  /** The current leader's XP, for scaling the bars. */
  leaderXp: number;
  you: BoardRow | null;
}

interface RawRow {
  uid: string | null;
  name: string | null;
  xp: number | null;
  rank: number | null;
  size: number | null;
  days: Record<string, unknown> | null;
}

/**
 * Top `top` of a division, plus the caller's own row and its two neighbours
 * when they sit outside that window.
 *
 * The neighbours are the point: "40 XP behind Dilnoza" is what a learner at
 * rank 214 can act on, and it costs nothing to return alongside the podium.
 */
export async function fetchDivisionBoard(opts: {
  seasonId: string;
  divisionId: string;
  uid: string;
  top?: number;
}): Promise<DivisionBoard> {
  const top = Math.min(100, Math.max(3, opts.top ?? 30));

  const rows = (await sql().query(
    `WITH board AS (
       SELECT
         data #>> '{user_id}' AS uid,
         data #>> '{name}' AS name,
         COALESCE((NULLIF(data #>> '{xp}', ''))::numeric, 0)::int AS xp,
         data #> '{days}' AS days,
         (COUNT(*) OVER ())::int AS size,
         (RANK() OVER (
            ORDER BY COALESCE((NULLIF(data #>> '{xp}', ''))::numeric, 0) DESC,
                     data #>> '{first_at}' ASC
          ))::int AS rank
       FROM documents
       WHERE collection = $1
         AND data #>> '{season_id}' = $2
         AND data #>> '{division_id}' = $3
     ),
     me AS (SELECT rank FROM board WHERE uid = $4 LIMIT 1)
     SELECT uid, name, xp, days, rank, size
     FROM board
     WHERE rank <= $5
        OR ABS(rank - COALESCE((SELECT rank FROM me), -1000000)) <= 2
     ORDER BY rank ASC, uid ASC`,
    [SCORES_COLLECTION, opts.seasonId, opts.divisionId, opts.uid, top],
  )) as RawRow[];

  const mapped: BoardRow[] = rows.map((r) => ({
    uid: r.uid ?? "",
    name: (r.name || "Student").split(" ")[0],
    xp: Number(r.xp) || 0,
    rank: Number(r.rank) || 0,
    days: normalizeDays(r.days),
    isYou: r.uid === opts.uid,
  }));

  return {
    rows: mapped,
    size: Number(rows[0]?.size) || mapped.length,
    leaderXp: mapped[0]?.xp ?? 0,
    you: mapped.find((r) => r.isYou) ?? null,
  };
}

function normalizeDays(raw: Record<string, unknown> | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [ymd, value] of Object.entries(raw)) {
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) out[ymd] = Math.floor(n);
  }
  return out;
}

/**
 * How many learners are in each division of a tier this season. Used to show
 * "Division 2 of 4" without a second round trip per division.
 */
export async function fetchDivisionCount(seasonId: string, tier: string): Promise<number> {
  const rows = (await sql().query(
    `SELECT COUNT(DISTINCT data #>> '{division_id}')::int AS n
       FROM documents
      WHERE collection = $1
        AND data #>> '{season_id}' = $2
        AND data #>> '{tier}' = $3`,
    [SCORES_COLLECTION, seasonId, tier],
  )) as { n: number | null }[];
  return Number(rows[0]?.n) || 0;
}
