import "server-only";

import { sql } from "@/lib/db/client";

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
