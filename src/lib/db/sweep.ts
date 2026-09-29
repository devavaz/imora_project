import { sql } from "./client";

/**
 * Deletes rows nothing will ever read again. Run once a day from the hourly
 * Telegram cron (`/api/telegram/daily`) so it rides a compute wake that is
 * happening anyway rather than paying for one of its own.
 *
 * Every target is a row its reader already treats as absent once it is past
 * its window — a missing row and an expired one take the same branch — so
 * deleting them changes storage and scan cost, never behaviour:
 * - `profiles/{uid}/aggregates/dedupe_*`: the submit dedupe marker, consulted
 *   for 3 minutes (`DEDUPE_WINDOW_MS`, src/lib/session-write.ts). Aged by
 *   `updated_at`, which Postgres stamps on every write, and served by the
 *   partial index `documents_dedupe_updated_idx`.
 * - `grade_cache`: `expiresAt` (epoch ms) is checked by `durableGet`.
 * - `loginCodes`, `loginSessions`: `expiresAt` (epoch ms,
 *   mirrored as the ISO `ttlAt`) is checked by every reader. Kept a day past
 *   expiry so a late attempt still gets "expired" rather than "not found".
 *
 * Deletes go in LIMITed batches until a batch comes back short or the deadline
 * passes, so a first run over a long backlog cannot hold the compute for long —
 * the rest simply goes tomorrow.
 */

const BATCH = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** `expiresAt` older than $1 (epoch ms). The CASE keeps a non-numeric value
 *  from ever reaching the cast. */
const EXPIRED = `CASE WHEN jsonb_typeof(data #> '{expiresAt}') = 'number'
            THEN (data #>> '{expiresAt}')::numeric < $1 ELSE false END`;

export const SWEEP_TARGETS: { name: string; where: string; graceMs: number }[] = [
  {
    name: "dedupe",
    where: `starts_with(id, 'dedupe_') AND collection LIKE 'profiles/%/aggregates'
            AND updated_at < to_timestamp($1 / 1000.0)`,
    graceMs: DAY_MS,
  },
  { name: "grade_cache", where: `collection = 'grade_cache' AND ${EXPIRED}`, graceMs: 0 },
  { name: "loginCodes", where: `collection = 'loginCodes' AND ${EXPIRED}`, graceMs: DAY_MS },
  { name: "loginSessions", where: `collection = 'loginSessions' AND ${EXPIRED}`, graceMs: DAY_MS },
];

export function sweepSql(where: string): string {
  return `WITH gone AS (
    DELETE FROM documents WHERE (collection, id) IN (
      SELECT collection, id FROM documents WHERE ${where} LIMIT $2
    ) RETURNING 1
  ) SELECT COUNT(*)::int AS n FROM gone`;
}

export async function sweepExpired(opts: {
  deadline: number;
  now?: number;
}): Promise<Record<string, number>> {
  const now = opts.now ?? Date.now();
  const deleted: Record<string, number> = {};
  for (const t of SWEEP_TARGETS) {
    deleted[t.name] = 0;
    while (Date.now() < opts.deadline) {
      const rows = (await sql().query(sweepSql(t.where), [now - t.graceMs, BATCH])) as {
        n: number;
      }[];
      const n = Number(rows[0]?.n ?? 0);
      deleted[t.name] += n;
      if (n < BATCH) break;
    }
  }
  return deleted;
}
