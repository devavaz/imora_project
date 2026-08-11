/**
 * Recompute daily drill badge counts into Firestore `drills_meta/daily`.
 *
 * One doc replaces 16–48 `count()` queries on home / drills hub cold paths.
 * Call after seeding reading drills, or via `npm run drills:rebuild-counts`.
 */

import { db } from "./fb.mjs";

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

async function countFor(type, difficulty) {
  let query = db.collection("drills").where("question_type", "==", type);
  if (difficulty) query = query.where("difficulty", "==", difficulty);
  const snap = await query.count().get();
  return snap.data().count;
}

/**
 * @param {{ dryRun?: boolean }} [opts]
 * @returns {Promise<{ matrix: Record<string, Record<string, number>>, typeCounts: Record<string, number>, updatedAt: string }>}
 */
export async function rebuildDrillCounts({ dryRun = false } = {}) {
  const matrix = Object.fromEntries(
    QUESTION_TYPES.map((t) => [t, { easy: 0, medium: 0, hard: 0 }]),
  );

  await Promise.all(
    QUESTION_TYPES.flatMap((type) =>
      LEVELS.map(async (level) => {
        matrix[type][level] = await countFor(type, level);
      }),
    ),
  );

  const typeCounts = Object.fromEntries(
    QUESTION_TYPES.map((type) => {
      const levels = matrix[type];
      return [type, levels.easy + levels.medium + levels.hard];
    }),
  );

  const updatedAt = new Date().toISOString();
  const doc = { matrix, typeCounts, updatedAt };

  if (!dryRun) {
    await db.doc("drills_meta/daily").set(doc);
  }

  return doc;
}
