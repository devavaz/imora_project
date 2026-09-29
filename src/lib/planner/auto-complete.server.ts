import "server-only";

import { db } from "@/lib/db";
import { sql } from "@/lib/db/client";
import { uniqueTaskIds, type PlanTask, type TaskMap } from "@/lib/planner/plan";
import {
  hasMatchableEvidence,
  tasksCompletedBy,
  type SessionEvidence,
} from "@/lib/planner/auto-complete";

/**
 * Tick the plan tasks a finished session just did.
 *
 * Two reads on purpose. `study_plans` bodies run 18–52KB (see
 * `stamp.server.ts`), so pulling the whole plan to discover that a session was
 * unplanned would detoast ~37KB for an answer of "nothing" — and most practice
 * is unplanned. The probe fetches **one day's** task array with a jsonb path,
 * and only a real match pays for the transaction.
 *
 * The transaction re-derives the match from the locked copy rather than
 * trusting the probe's: `PUT /api/planner` (drag-drop) can reorder or delete a
 * task between the two, and a tick applied by position would then land on the
 * wrong row.
 *
 * Failure is swallowed by the caller. The tick is a convenience over work the
 * session already recorded — a learner can press the checkbox — and taking a
 * finished exam's XP down with a plan write would be the wrong trade.
 */
export async function autoCompletePlanTasks(
  uid: string,
  day: string,
  evidence: SessionEvidence,
): Promise<string[]> {
  if (!hasMatchableEvidence(evidence)) return [];

  const probe = (await sql().query(
    `SELECT data -> 'tasks' -> $2 AS tasks
       FROM documents
      WHERE collection = 'study_plans' AND id = $1`,
    [uid, day],
  )) as { tasks: PlanTask[] | null }[];

  if (tasksCompletedBy(probe[0]?.tasks, evidence).length === 0) return [];

  const ref = db.collection("study_plans").doc(uid);
  const updatedAt = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return [];
    const raw = uniqueTaskIds(((snap.data() as { tasks?: TaskMap }).tasks ?? {}) as TaskMap);
    const marked = new Set(tasksCompletedBy(raw[day], evidence));
    if (marked.size === 0) return [];

    const tasks: TaskMap = { ...raw };
    tasks[day] = (raw[day] ?? []).map((t) =>
      marked.has(t.id) ? { ...t, done: true } : t,
    );

    // The stamp travels with every plan write, or the tick reaches this device
    // and stops — the other one's version check has nothing new to see.
    tx.set(ref, { tasks, updated_at: updatedAt }, { merge: true });
    return [...marked];
  });
}
