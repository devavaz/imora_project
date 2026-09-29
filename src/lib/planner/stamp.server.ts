import "server-only";

import { httpClient, sql } from "@/lib/db/client";

/**
 * The study plan's version stamp, read without the plan.
 *
 * `GET /api/planner/version` is the most frequently executed query in the
 * product by design — every visible tab asks every 20 seconds — and it wants
 * one ISO string. Fetching the document to get it meant detoasting the whole
 * plan: `study_plans` bodies run 18–52KB (37KB average), so each poll moved
 * ~37KB out of the database to answer with ~40 bytes. Measured on a 52KB
 * plan: 1.77ms and a TOAST read, against 0.098ms projected.
 *
 * The COALESCE order **is** `planStamp`'s field precedence and must stay in
 * step with it (`stamp.test.ts` pins the pair). It deliberately does not read
 * the row's own `updated_at` column, which would be cheaper still and wrong:
 * the client compares this against the `updatedAt` embedded in the home
 * payload, which comes from these body fields, so a different clock would
 * report a change on every poll.
 */
export async function fetchPlanStamp(uid: string): Promise<string | null> {
  const rows = (await sql().query(
    `SELECT COALESCE(data ->> 'updated_at', data ->> 'generated_at') AS stamp
       FROM documents
      WHERE collection = 'study_plans' AND id = $1`,
    [uid],
  )) as { stamp: string | null }[];
  return rows[0]?.stamp ?? null;
}

/** What the dashboard needs from the plan: one day of it, and the scalars. */
export type DayPlanRow = {
  /** `{ [day]: tasks }` — or the whole map when ids repeat (see below). */
  tasks: Record<string, unknown> | null;
  config: unknown;
  updated_at: unknown;
  generated_at: unknown;
};

/**
 * The study plan as `/home` reads it: one day's tasks, the config and the two
 * stamp fields — not the whole ~37KB body.
 *
 * The dashboard draws today and nothing else (Today's Route, the dock's
 * progress ring). It used to read the whole document on every home load, so
 * the entire future of the plan crossed the wire to render one day of it.
 *
 * One exception keeps the ids honest. `uniqueTaskIds` repairs a plan where two
 * tasks share an id, and whether today's copy gets renamed depends on the
 * days *before* it — so a day read alone could hand out an id the tick route
 * (which repairs the whole plan) does not know. When any id repeats anywhere,
 * this returns the whole task map and the caller repairs it exactly as before.
 * The first write after such a read stores repaired ids, so that path is the
 * legacy plans' one-time cost. The EXISTS mirrors `uniqueTaskIds`' notion of
 * an id: a string `id` on an element of an array-valued day.
 *
 * `null` when there is no plan. Postgres still detoasts the body to project
 * from it; what this saves is the transfer and the parse.
 */
export async function fetchPlanDay(uid: string, day: string): Promise<DayPlanRow | null> {
  const rows = await httpClient().query<DayPlanRow>(
    `SELECT data -> 'updated_at' AS updated_at,
            data -> 'generated_at' AS generated_at,
            data -> 'config' AS config,
            CASE WHEN EXISTS (
                   SELECT 1
                     FROM jsonb_each(CASE WHEN jsonb_typeof(data -> 'tasks') = 'object'
                                          THEN data -> 'tasks' ELSE '{}'::jsonb END) AS d(day, list),
                          jsonb_array_elements(CASE WHEN jsonb_typeof(d.list) = 'array'
                                                    THEN d.list ELSE '[]'::jsonb END) AS t(task)
                    WHERE jsonb_typeof(t.task -> 'id') = 'string'
                    GROUP BY t.task ->> 'id'
                   HAVING count(*) > 1
                 )
                 THEN data -> 'tasks'
                 ELSE jsonb_build_object($2::text, data -> 'tasks' -> $2::text)
            END AS tasks
       FROM documents
      WHERE collection = 'study_plans' AND id = $1`,
    [uid, day],
  );
  return rows[0] ?? null;
}
