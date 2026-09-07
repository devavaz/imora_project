/**
 * Global top-N reads for the leaderboard field chart — weekly, monthly, and
 * the profile join that puts a face and a streak on each row.
 *
 * Raw SQL for the same reason as queries.ts: ranking and jsonb aggregation
 * are not things the Firestore-shaped wrapper models. The WHERE expressions
 * byte-match the ones in scripts/db/db-init.mjs so the
 * (collection, season_id, …) expression index keeps carrying these queries.
 *
 * None of this ever scans all users: weekly touches one season's score docs,
 * monthly touches the 4–6 seasons overlapping the month (docs exist only for
 * learners who practised), and the profile join is a primary-key ANY() over
 * at most the N returned rows.
 */

import { sql } from "@/lib/db/client";
import { addCalendarDays } from "@/lib/local-day";
import { SCORES_COLLECTION, scoreDocId } from "./record";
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

/* ── Your standing ─────────────────────────────────────────────────────────
 * The field is a top-N, so most learners are not in it. Without these queries
 * the board is a page about other people: no dot, no rank, no number to
 * chase. Each one answers "where am I, and who is directly above me" for one
 * window — the same question `fetchDivisionBoard` answers with neighbours,
 * asked against the global field instead of a division.
 *
 * All three are one round trip: the caller's own row is a primary-key read,
 * and rank is a COUNT of the learners ahead rather than a sort of everyone.
 */

export interface Standing {
  /** 1-based rank across everyone scored in this window. */
  rank: number;
  xp: number;
  /** Days practised in the window (0 for all-time, which has no window). */
  days: number;
  /** The learner directly above — the only gap that is actually chaseable. */
  nextName: string | null;
  /** Their XP, so the gap can be shown as a number. */
  nextXp: number | null;
  /** Everyone with a score in this window. */
  total: number;
}

interface StandingRow {
  xp: number | null;
  days: number | null;
  rank: number | null;
  total: number | null;
  next_name: string | null;
  next_xp: number | null;
}

/**
 * Null when the learner has not scored in the window at all — the caller
 * shows an invitation rather than a rank of "last".
 */
function toStanding(rows: StandingRow[]): Standing | null {
  const r = rows[0];
  if (!r || r.xp == null) return null;
  const xp = Number(r.xp) || 0;
  if (xp <= 0) return null;
  return {
    rank: Number(r.rank) || 1,
    xp,
    days: Number(r.days) || 0,
    nextName: r.next_name ? r.next_name.split(" ")[0] : null,
    nextXp: r.next_xp == null ? null : Number(r.next_xp) || 0,
    total: Number(r.total) || 1,
  };
}

/*
 * "Directly above" in the board's own sort (xp DESC, first_at ASC) is the
 * *smallest* XP among those ahead, and among ties at that XP the one who got
 * there last — hence the mirrored `ORDER BY xp ASC, first_at DESC`.
 */

export async function fetchWeeklyStanding(seasonId: string, uid: string): Promise<Standing | null> {
  if (!uid) return null;
  const rows = (await sql().query(
    `WITH mine AS (
       SELECT COALESCE((NULLIF(data #>> '{xp}', ''))::numeric, 0) AS xp,
              COALESCE(data #>> '{first_at}', '') AS first_at,
              (SELECT COUNT(*) FROM jsonb_object_keys(COALESCE(data #> '{days}', '{}'::jsonb)) AS k)::int AS days
         FROM documents
        WHERE collection = $1 AND id = $2
     ),
     peers AS (
       SELECT COALESCE((NULLIF(data #>> '{xp}', ''))::numeric, 0) AS xp,
              COALESCE(data #>> '{first_at}', '') AS first_at,
              data #>> '{name}' AS name
         FROM documents
        WHERE collection = $1
          AND data #>> '{season_id}' = $3
     ),
     ahead AS (
       SELECT p.xp, p.first_at, p.name
         FROM peers p, mine m
        WHERE p.xp > m.xp OR (p.xp = m.xp AND p.first_at < m.first_at)
     )
     SELECT (SELECT xp FROM mine)                                   AS xp,
            (SELECT days FROM mine)                                 AS days,
            (SELECT COUNT(*) + 1 FROM ahead)::int                   AS rank,
            (SELECT COUNT(*) FROM peers WHERE xp > 0)::int          AS total,
            (SELECT name FROM ahead ORDER BY xp ASC, first_at DESC LIMIT 1) AS next_name,
            (SELECT xp   FROM ahead ORDER BY xp ASC, first_at DESC LIMIT 1) AS next_xp`,
    [SCORES_COLLECTION, scoreDocId(seasonId, uid), seasonId],
  )) as StandingRow[];
  return toStanding(rows);
}

/**
 * Monthly totals are an aggregate, so the caller's row cannot be a key read —
 * the same day-map sum as `fetchMonthlyField`, grouped once and then asked
 * three questions. Cached per learner by the route; it is the most expensive
 * read on the board.
 */
export async function fetchMonthlyStanding(
  seasonIds: string[],
  monthPrefix: string,
  uid: string,
): Promise<Standing | null> {
  if (!uid || seasonIds.length === 0) return null;
  const rows = (await sql().query(
    `WITH totals AS (
       SELECT data #>> '{user_id}' AS uid,
              MAX(data #>> '{name}') AS name,
              SUM(COALESCE((NULLIF(d.value, ''))::numeric, 0)) AS xp,
              MIN(data #>> '{first_at}') AS first_at,
              COUNT(DISTINCT d.key)::int AS days
         FROM documents
              CROSS JOIN LATERAL jsonb_each_text(COALESCE(data #> '{days}', '{}'::jsonb)) AS d
        WHERE collection = $1
          AND data #>> '{season_id}' = ANY($2::text[])
          AND d.key LIKE $3
          AND COALESCE((NULLIF(d.value, ''))::numeric, 0) > 0
        GROUP BY data #>> '{user_id}'
     ),
     mine AS (SELECT xp, days, first_at FROM totals WHERE uid = $4),
     ahead AS (
       SELECT t.xp, t.first_at, t.name
         FROM totals t, mine m
        WHERE t.xp > m.xp OR (t.xp = m.xp AND t.first_at < m.first_at)
     )
     SELECT (SELECT xp FROM mine)                                   AS xp,
            (SELECT days FROM mine)                                 AS days,
            (SELECT COUNT(*) + 1 FROM ahead)::int                   AS rank,
            (SELECT COUNT(*) FROM totals)::int                      AS total,
            (SELECT name FROM ahead ORDER BY xp ASC, first_at DESC LIMIT 1) AS next_name,
            (SELECT xp   FROM ahead ORDER BY xp ASC, first_at DESC LIMIT 1) AS next_xp`,
    [SCORES_COLLECTION, seasonIds, `${monthPrefix}-%`, uid],
  )) as StandingRow[];
  return toStanding(rows);
}

/**
 * All-time reads lifetime profile XP, so the XP expression here drops the
 * COALESCE the score queries carry: `documents_profiles_xp_idx` is built on
 * the bare `((NULLIF(data #>> '{xp}', ''))::numeric)` and Postgres matches
 * expression indexes by parse tree — wrapping it would turn every comparison
 * below into a sequential scan.
 */
export async function fetchAlltimeStanding(uid: string): Promise<Standing | null> {
  if (!uid) return null;
  const rows = (await sql().query(
    `WITH mine AS (
       SELECT (NULLIF(data #>> '{xp}', ''))::numeric AS xp
         FROM documents
        WHERE collection = 'profiles' AND id = $1
     ),
     ahead AS (
       SELECT (NULLIF(p.data #>> '{xp}', ''))::numeric AS xp,
              p.data #>> '{displayName}' AS name
         FROM documents p, mine m
        WHERE p.collection = 'profiles'
          AND (NULLIF(p.data #>> '{xp}', ''))::numeric > m.xp
     )
     SELECT (SELECT xp FROM mine)                                   AS xp,
            0                                                       AS days,
            (SELECT COUNT(*) + 1 FROM ahead)::int                   AS rank,
            (SELECT COUNT(*) FROM documents
              WHERE collection = 'profiles'
                AND (NULLIF(data #>> '{xp}', ''))::numeric > 0)::int AS total,
            (SELECT name FROM ahead ORDER BY xp ASC LIMIT 1)        AS next_name,
            (SELECT xp   FROM ahead ORDER BY xp ASC LIMIT 1)        AS next_xp`,
    [uid],
  )) as StandingRow[];
  return toStanding(rows);
}

/** One profile as a field row, for plotting a learner the top-N left out. */
export async function fetchSelfEntry(
  uid: string,
  standing: Standing,
): Promise<FieldEntry | null> {
  const [entry] = await joinProfiles([
    {
      id: uid,
      name: "You",
      xp: standing.xp,
      rank: standing.rank,
      days: standing.days,
      photo: "",
      streak: 0,
      lifetimeXp: 0,
    },
  ]);
  return entry ?? null;
}
