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
 *   plan `/courses/writing/blueprint/thesis` ← lesson key `writing/blueprint/thesis`
 *   plan `/grammar/relative-clauses`         ← lesson key `curriculum/relative-clauses`
 *
 * Anything with no identity in its href — `/vocabulary`, `/tests/speaking`,
 * a bare `/drills` — is never auto-ticked. A checkbox that closes work the
 * learner did not do is worse than one they have to press: the plan is the
 * record they trust when deciding what is left.
 *
 * The two lesson shapes are recent. A plan could not hold a lesson at all
 * until the generator learned to schedule one, and the join was never taught
 * about them — so a reader who opened a lesson from Today's Route, read it and
 * came back found the row they had just finished still sitting there unticked,
 * with the XP already paid. A completion the product recorded and the plan did
 * not is the one state that makes the plan untrustworthy.
 *
 * Pure, no I/O — `auto-complete.server.ts` is what reads and writes the plan.
 */

import type { PlanTask } from "@/lib/planner/plan";

/** The `/tests/<skill>/…` segments a session can be matched against. */
const EXAM_SKILLS = new Set(["reading", "listening", "writing"]);

/** What a session has to prove. `null` when the href names no single item. */
export type TaskIdentity =
  | { kind: "drill"; drillId: string }
  | { kind: "test"; skill: string; source: string; part: number | null }
  | { kind: "lesson"; lessonKey: string };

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
  /**
   * `profiles.courseProgress` key of a lesson just completed — the evidence a
   * lesson leaves. Lessons record no practice session, so this arrives from
   * the lesson-completion route rather than from `practice_sessions`.
   */
  lessonKey?: string | null;
  /** A set the learner walked out of — proves nothing was finished. */
  incomplete?: boolean | null;
}

/**
 * What `practice_sessions.activity_type` says for a restricted sitting.
 *
 * Reading records `passage-2`, Listening `section-3`, Writing
 * `academic-task-1`. Before the planner could schedule a single passage this
 * only ever needed the writing spelling; a reading task carrying `?part=2`
 * would have gone untickable, and the plan would have kept asking for work the
 * reader had already done.
 */
function partActivity(skill: string, part: number): string {
  if (skill === "reading") return `passage-${part}`;
  if (skill === "listening") return `section-${part}`;
  return `academic-task-${part}`;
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

  // `/courses/<skill>/<course>/<lesson>` — the key is the path, unprefixed,
  // exactly as `courseLessonKey` builds it.
  if (seg[0] === "courses" && seg.length === 4) {
    const [, skill, course, lesson] = seg;
    if (!skill || !course || !lesson) return null;
    return { kind: "lesson", lessonKey: `${skill}/${course}/${lesson}` };
  }

  // `/grammar/<node>` — the grammar road. Its completion key keeps the
  // historical `curriculum/` prefix even though the route no longer does
  // (see `lib/lessons/keys.ts`), so the two cannot be derived from each other
  // by trimming a slash.
  if (seg[0] === "grammar" && seg.length === 2 && seg[1]) {
    return { kind: "lesson", lessonKey: `curriculum/${seg[1]}` };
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

  if (identity.kind === "lesson") {
    return Boolean(ev.lessonKey) && ev.lessonKey === identity.lessonKey;
  }

  if (ev.module !== identity.skill) return false;
  if (!ev.source || ev.source !== identity.source) return false;

  const activity = ev.activityType ?? "";
  // A task that names the whole paper is closed by the whole paper. One
  // passage of it is real practice and earns real XP — it is just not the
  // thing the plan asked for, and ticking it would hide the rest.
  if (identity.part == null) return activity === "full";
  // A part, closed by that part or by the whole sitting that contains it.
  // The runner names the part differently per paper, and all three spellings
  // are schedulable now that the plan deals in timed passages and sections as
  // well as whole papers — `lib/exam-score.ts` is where these are written.
  return activity === "full" || activity === partActivity(identity.skill, identity.part);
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
  if (ev.lessonKey) return true;
  if ((ev.drillIds ?? []).length > 0) return true;
  return Boolean(ev.source) && EXAM_SKILLS.has(ev.module ?? "");
}
