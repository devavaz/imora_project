/**
 * Global top-N reads for the leaderboard field chart — weekly, monthly, and
 * the profile join that puts a face and a streak on each row.
 *
 * Raw SQL for the same reason as queries.ts: ranking and jsonb aggregation
 * are not things the Firestore-shaped wrapper models. The WHERE expressions
 * byte-match the ones in scripts/db-init.mjs so the
 * (collection, season_id, …) expression index keeps carrying these queries.
 *
 * None of this ever scans all users: weekly touches one season's score docs,
 * monthly touches the 4–6 seasons overlapping the month (docs exist only for
 * learners who practised), and the profile join is a primary-key ANY() over
 * at most the N returned rows.
 */

import { sql } from "@/lib/db/client";
import { addCalendarDays } from "@/lib/local-day";
import { SCORES_COLLECTION } from "./record";
import { seasonIdFromStart, seasonStartYmd } from "./season";

export interface FieldEntry {
  id: string;
  name: string;
  /** XP inside the board's window (week / month). */
  xp: number;
  rank: number;
  /** Days practised inside the window. */
  days: number;
  /** Filled by joinProfiles; "" / 0 until then. */
  photo: string;
  streak: number;
  lifetimeXp: number;
}

interface WindowRow {
  uid: string | null;
  name: string | null;
  xp: number | null;
  days: number | null;
}

function toEntries(rows: WindowRow[]): FieldEntry[] {
  return rows.map((r, i) => ({
    id: r.uid ?? "",
    name: (r.name || "Student").split(" ")[0],
    xp: Number(r.xp) || 0,
    rank: i + 1,
    days: Number(r.days) || 0,
    photo: "",
    streak: 0,
    lifetimeXp: 0,
  }));
}

/** Global top of the current season (week), across all divisions. */
export async function fetchWeeklyField(seasonId: string, limit: number): Promise<FieldEntry[]> {
  const rows = (await sql().query(
    `SELECT data #>> '{user_id}' AS uid,
            data #>> '{name}' AS name,
            COALESCE((NULLIF(data #>> '{xp}', ''))::numeric, 0)::int AS xp,
            (SELECT COUNT(*) FROM jsonb_object_keys(COALESCE(data #> '{days}', '{}'::jsonb)) AS k)::int AS days
       FROM documents
      WHERE collection = $1
        AND data #>> '{season_id}' = $2
      ORDER BY COALESCE((NULLIF(data #>> '{xp}', ''))::numeric, 0) DESC,
               data #>> '{first_at}' ASC
      LIMIT $3`,
    [SCORES_COLLECTION, seasonId, limit],
  )) as WindowRow[];
  return toEntries(rows);
}

/**
 * Global top of a calendar month, summed from the per-day maps of the seasons
 * overlapping it — day entries outside the month (a week straddling the 1st)
 * are excluded, so boundary weeks cannot double-count.
 */
export async function fetchMonthlyField(
  seasonIds: string[],
  monthPrefix: string,
  limit: number,
): Promise<FieldEntry[]> {
  if (seasonIds.length === 0) return [];
  const rows = (await sql().query(
    `WITH day_rows AS (
       SELECT data #>> '{user_id}' AS uid,
              data #>> '{name}' AS name,
              data #>> '{first_at}' AS first_at,
              d.key AS ymd,
              COALESCE((NULLIF(d.value, ''))::numeric, 0) AS day_xp
         FROM documents
              CROSS JOIN LATERAL jsonb_each_text(COALESCE(data #> '{days}', '{}'::jsonb)) AS d
        WHERE collection = $1
          AND data #>> '{season_id}' = ANY($2::text[])
          AND d.key LIKE $3
     )
     SELECT uid,
            MAX(name) AS name,
            SUM(day_xp)::int AS xp,
            COUNT(DISTINCT ymd)::int AS days
       FROM day_rows
      WHERE day_xp > 0
      GROUP BY uid
      ORDER BY SUM(day_xp) DESC, MIN(first_at) ASC
      LIMIT $4`,
    [SCORES_COLLECTION, seasonIds, `${monthPrefix}-%`, limit],
  )) as WindowRow[];
  return toEntries(rows);
}

/** Season ids whose week overlaps the month containing `todayYmd`. */
export function monthSeasonIds(todayYmd: string): string[] {
  const ids: string[] = [];
  // First Monday at or before the 1st, then every Monday up to today —
  // future weeks of the month cannot have score docs yet.
  for (
    let monday = seasonStartYmd(`${todayYmd.slice(0, 7)}-01`);
    monday <= todayYmd;
    monday = addCalendarDays(monday, 7)
  ) {
    ids.push(seasonIdFromStart(monday));
  }
  return ids;
}

/** Stamps photo, streak and lifetime XP onto entries — one PK query for all rows. */
export async function joinProfiles(entries: FieldEntry[]): Promise<FieldEntry[]> {
  if (entries.length === 0) return entries;
  const rows = (await sql().query(
    `SELECT id,
            COALESCE(data #>> '{photoURL}', '') AS photo,
            COALESCE((NULLIF(data #>> '{streak}', ''))::numeric, 0)::int AS streak,
            COALESCE((NULLIF(data #>> '{xp}', ''))::numeric, 0)::int AS lifetime_xp
       FROM documents
      WHERE collection = 'profiles'
        AND id = ANY($1::text[])`,
    [entries.map((e) => e.id)],
  )) as { id: string; photo: string | null; streak: number | null; lifetime_xp: number | null }[];

  const byId = new Map(rows.map((r) => [r.id, r]));
  return entries.map((e) => {
    const p = byId.get(e.id);
    return p
      ? {
          ...e,
          photo: p.photo || "",
          streak: Number(p.streak) || 0,
          lifetimeXp: Number(p.lifetime_xp) || 0,
        }
      : e;
  });
}
