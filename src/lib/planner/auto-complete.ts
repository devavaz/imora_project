/**
 * Which of today's plan tasks a finished session just did.
 *
 * "Start" on Today's Plan is a link — the app never learned that the drill you
 * then finished was the one it asked for, so the tick stayed a manual chore
 * next to work the server had already recorded. This module is the join, and
 * it is deliberately the *narrow* one: a task is closed only when the session
 * is provably the same item, never because it was the same skill.
 *
 *   plan `/drills/note_completion?id=a3f9…`  ← session `drill_ids: [a3f9…]`
 *   plan `/tests/reading/cambridge-18/1`     ← session `cambridge-18/test-1`, `full`
 *   plan `/tests/writing/cambridge-18/1?part=2` ← …, `academic-task-2`
 *
 * Anything with no identity in its href — `/vocabulary`, `/tests/speaking`,
 * a bare `/drills` — is never auto-ticked. A checkbox that closes work the
 * learner did not do is worse than one they have to press: the plan is the
 * record they trust when deciding what is left.
 *
 * Pure, no I/O — `auto-complete.server.ts` is what reads and writes the plan.
 */

import type { PlanTask } from "@/lib/planner/plan";

/** The `/tests/<skill>/…` segments a session can be matched against. */
const EXAM_SKILLS = new Set(["reading", "listening", "writing"]);

/** What a session has to prove. `null` when the href names no single item. */
export type TaskIdentity =
  | { kind: "drill"; drillId: string }
  | { kind: "test"; skill: string; source: string; part: number | null };

/** The subset of a recorded session this match runs on. */
export interface SessionEvidence {
  /** `practice_sessions.module` — "reading", "drill", … */
  module?: string | null;
  /** Exam/drill provenance, e.g. "cambridge-18/test-1". */
  source?: string | null;
  /** "full", "passage-2", "section-3", "academic-task-1", a drill type. */
  activityType?: string | null;
  /** Drill uuids finished in this session. */
  drillIds?: readonly string[] | null;
  /** A set the learner walked out of — proves nothing was finished. */
  incomplete?: boolean | null;
}

export function taskIdentity(href: string): TaskIdentity | null {
  if (typeof href !== "string" || !href.startsWith("/")) return null;
  let url: URL;
  try {
    // Base is a formality: plan hrefs are always same-origin paths.
    url = new URL(href, "https://imora.uz");
  } catch {
    return null;
  }
  const seg = url.pathname.split("/").filter(Boolean);

  if (seg[0] === "drills") {
    const drillId = url.searchParams.get("id");
    return drillId ? { kind: "drill", drillId } : null;
  }

  if (seg[0] === "tests" && seg.length === 4) {
    const [, skill, book, n] = seg;
    const testNumber = Number(n);
    if (!EXAM_SKILLS.has(skill)) return null;
    if (!Number.isInteger(testNumber) || testNumber <= 0) return null;
    if (!book) return null;
    const rawPart = Number(url.searchParams.get("part"));
    const part = Number.isInteger(rawPart) && rawPart > 0 ? rawPart : null;
    return { kind: "test", skill, source: `${book}/test-${testNumber}`, part };
  }

  return null;
}

/** Does this session close this task? */
export function sessionCompletesTask(task: PlanTask, ev: SessionEvidence): boolean {
  if (task.done) return false;
  if (ev.incomplete) return false;

  const identity = taskIdentity(task.href);
  if (!identity) return false;

  if (identity.kind === "drill") {
    return (ev.drillIds ?? []).includes(identity.drillId);
  }

  if (ev.module !== identity.skill) return false;
  if (!ev.source || ev.source !== identity.source) return false;

  const activity = ev.activityType ?? "";
  // A task that names the whole paper is closed by the whole paper. One
  // passage of it is real practice and earns real XP — it is just not the
  // thing the plan asked for, and ticking it would hide the rest.
  if (identity.part == null) return activity === "full";
  // A writing task, closed by that task or by the sitting that contains it.
  return activity === "full" || activity === `academic-task-${identity.part}`;
}

/** Ids of the tasks this session closes. Empty when it closes none. */
export function tasksCompletedBy(
  tasks: readonly PlanTask[] | null | undefined,
  ev: SessionEvidence,
): string[] {
  if (!Array.isArray(tasks)) return [];
  return tasks
    .filter((t) => t && typeof t.id === "string" && sessionCompletesTask(t, ev))
    .map((t) => t.id);
}

/** True when a session carries anything an identity could match — the cheap
 *  guard that keeps unplannable work (vocabulary, free practice) from costing
 *  a plan read at all. */
export function hasMatchableEvidence(ev: SessionEvidence): boolean {
  if (ev.incomplete) return false;
  if ((ev.drillIds ?? []).length > 0) return true;
  return Boolean(ev.source) && EXAM_SKILLS.has(ev.module ?? "");
}
