import "server-only";

import { sql } from "@/lib/db/client";

/**
 * One page of reminder candidates for the hourly cron — the four fields its
 * gate reads, for only the profiles whose reminder hour is (about) now.
 *
 * The sweep used to page through every profile with reminders on, 200 full
 * documents at a time, to keep the ~1 in 24 whose local hour matched. The
 * local hour is computed here instead, in Postgres, from each row's own zone —
 * so there is no stored "UTC hour" to keep in step with every writer, nothing
 * to backfill, and a DST shift is simply the zone's offset on the day.
 *
 * This is a **superset** filter; the route's luxon gate stays the source of
 * truth. Two things let rows through that the gate may still drop:
 * - A window of ±1 hour, so a zone whose rules differ between Postgres's tz
 *   database and Node's ICU (a country that changed its offset recently), or a
 *   run that straddles the top of the hour, still reaches the gate.
 * - A zone name Postgres does not know is passed through unfiltered rather
 *   than guessed at — and never reaches `AT TIME ZONE`, which would throw and
 *   take the whole page with it. The CASE is what guarantees that ordering.
 *
 * The enabled filter is written `data #> '{telegramRemindersEnabled}'` to
 * byte-match `documents_profiles_tg_idx` (scripts/db/db-init.mjs).
 */
export type ReminderRow = { id: string; data: Record<string, unknown> };

export const DUE_PROFILES_SQL = `SELECT p.id,
       jsonb_build_object(
         'telegramChatId', p.data #> '{telegramChatId}',
         'telegramTimezone', p.data #> '{telegramTimezone}',
         'telegramReminderHour', p.data #> '{telegramReminderHour}',
         'telegramLastSentDate', p.data #> '{telegramLastSentDate}'
       ) AS data
  FROM (
    SELECT id, data,
           COALESCE(NULLIF(data #>> '{telegramTimezone}', ''), $2) AS tz,
           COALESCE(
             CASE WHEN jsonb_typeof(data #> '{telegramReminderHour}') = 'number' THEN
               CASE WHEN (data #>> '{telegramReminderHour}')::numeric BETWEEN 0 AND 23
                    THEN floor((data #>> '{telegramReminderHour}')::numeric)::int END
             END,
             $3::int
           ) AS hour
      FROM documents
     WHERE collection = 'profiles'
       AND data #> '{telegramRemindersEnabled}' = 'true'::jsonb
       AND id > $1
  ) p
  LEFT JOIN pg_timezone_names z ON z.name = p.tz
 WHERE $4::boolean
    OR CASE WHEN z.name IS NULL THEN true
            ELSE (extract(hour FROM now() AT TIME ZONE p.tz)::int - p.hour + 24) % 24 IN (0, 1, 23)
       END
 ORDER BY p.id
 LIMIT $5`;

export async function loadDueReminderPage(opts: {
  cursor: string | undefined;
  limit: number;
  /** `?force=1`: every enabled profile, ignoring the hour. */
  anyHour: boolean;
  defaultTz: string;
  defaultHour: number;
}): Promise<ReminderRow[]> {
  return (await sql().query(DUE_PROFILES_SQL, [
    opts.cursor ?? "",
    opts.defaultTz,
    opts.defaultHour,
    opts.anyHour,
    opts.limit,
  ])) as ReminderRow[];
}
