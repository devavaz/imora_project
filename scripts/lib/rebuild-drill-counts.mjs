/**
 * Recompute the daily drill badge counts into the Neon document
 * `drills_meta/daily` — the one the app reads (`src/data/drills/counts.ts`).
 *
 * One doc replaces 16–48 `count()` queries on home / drills hub cold paths.
 * Called after every reading-drill publish, or via `npm run drills:rebuild-counts`.
 *
 * This used to write the same document to **Firestore**, which the app stopped
 * reading when the product store moved to Neon — so every rebuild since then
 * was a no-op and the badges only refreshed when the app rebuilt them itself.
 * Judge a seed script by its import, not its name.
 */

import { loadEnv } from "./drill-corpus.mjs";
import { bustContentCache } from "./bust-content-cache.mjs";

const QUESTION_TYPES = [
  "true_false_not_given",
  "yes_no_not_given",
  "matching_headings",
  "matching_information",
  "matching_features",
  "matching_sentence_endings",
  "multiple_choice",
  "multiple_choice_multi",
  "sentence_completion",
  "summary_completion",
  "note_completion",
  "form_completion",
  "table_completion",
  "flow_chart_completion",
  "diagram_labeling",
  "short_answer",
  "map_labeling",
];

const LEVELS = ["easy", "medium", "hard"];

/**
 * @param {{ dryRun?: boolean }} [opts]
 * @returns {Promise<{ matrix: Record<string, Record<string, number>>, typeCounts: Record<string, number>, updatedAt: string }>}
 */
export async function rebuildDrillCounts({ dryRun = false } = {}) {
  loadEnv();
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);

  const matrix = Object.fromEntries(
    QUESTION_TYPES.map((t) => [t, { easy: 0, medium: 0, hard: 0 }]),
  );

  // One GROUP BY instead of 51 count() round trips.
  const rows = await sql`
    SELECT data ->> 'question_type' AS type,
           data ->> 'difficulty'    AS level,
           COUNT(*)::int            AS n
      FROM documents
     WHERE collection = 'drills'
     GROUP BY 1, 2`;
  for (const r of rows) {
    if (matrix[r.type] && LEVELS.includes(r.level)) matrix[r.type][r.level] = r.n;
  }

  const typeCounts = Object.fromEntries(
    QUESTION_TYPES.map((type) => {
      const levels = matrix[type];
      return [type, levels.easy + levels.medium + levels.hard];
    }),
  );

  const updatedAt = new Date().toISOString();
  const doc = { matrix, typeCounts, updatedAt };

  if (!dryRun) {
    await sql`
      INSERT INTO documents (collection, id, data, updated_at)
      VALUES ('drills_meta', 'daily', ${JSON.stringify(doc)}::jsonb, now())
      ON CONFLICT (collection, id)
      DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
    await bustContentCache(["drills:daily-level-matrix", "drills:daily-type-counts"]);
  }

  return doc;
}
