/**
 * What a finished Writing or Speaking drill files as a practice session.
 *
 * Pure, and separated from the receipt that calls it, because the identity it
 * builds is the part with consequences: `activity_type` is what the home
 * accuracy card aggregates by, `source` is what the retake reduction is keyed
 * on, and `submit_id` is what stops a double-click paying twice. A receipt is
 * a screen and can be eyeballed; none of these three can.
 */
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import type { TaskType } from "@/data/drills/productive/task-types";
import type { RecordSessionInput } from "@/lib/activity/record";

/**
 * What a finished set proved, for the practice log.
 *
 * `worked` is the honesty gate. A drill's receipt is reached by finishing it,
 * not by doing it well — five silent twenty-second clips reach the same
 * screen as five real answers — so a drill passes `false` when nothing it can
 * grade came back, and the session is written `incomplete`. That is not a new
 * mechanism: `computeSessionXp` already pays an incomplete attempt nothing,
 * while the attempt still lands in the history where the reader can see it.
 * Anything else would make "Another set" a button that prints XP.
 */
export interface DrillRecord {
  /**
   * What the drill scored, in its own units — bullets covered out of four,
   * script words matched out of sixty, markers hit out of fifteen.
   *
   * This does **not** go on the wire as `correct`/`total`, and the reason is
   * worth keeping. `POST /api/sessions` caps `total_questions` at four for
   * module `speaking` and at **two** for `writing` — a writing session is Task
   * 1 and Task 2, not questions — so a drill reporting "8" was rejected
   * outright with a 400 and nothing was logged at all. Nor could it be
   * relabelled `module: "drill"` to lift the cap: that pays five XP per
   * "correct", and a shadowing run matching sixty words of script would have
   * printed the fifty-XP ceiling for four minutes of reading aloud. Writing
   * and speaking XP is a flat participation award by design. So the score
   * travels as `details`, where the history can show it and no scoring policy
   * reads it.
   */
  score?: { correct: number; outOf: number; unit: string };
  durationSeconds?: number;
  /** Did the reader produce something this drill could actually grade? */
  worked: boolean;
  /**
   * Everything else the run proved, filed on the session for the attempts
   * feed to print back.
   *
   * A Task 2 run is four activities deep — the deck, the paragraph rebuild,
   * the examiner pick, the timed introduction — and only the last of them
   * shows a receipt. Without this, three quarters of what the reader did
   * would be finished, closed and never written anywhere.
   */
  details?: Record<string, unknown>;
}

/**
 * How a drill is named in the practice log.
 *
 * Task 1's "bar chart" and Task 2's "opinion" are both `kind.slug`, and the
 * paper sets both, so the task number rides in the id: without it the two
 * halves of the writing paper could be aggregated as one activity by anything
 * that groups on `activity_type`. Speaking kinds have no task number and are
 * spelled exactly as they were before this existed, which is what keeps every
 * session already filed under `drill:speaking/rapid-fire` continuous with the
 * ones filed after it.
 */
export function drillActivityId(kind: ProductiveKind): string {
  const task = (kind as Partial<TaskType>).task;
  return task ? `task-${task}/${kind.slug}` : kind.slug;
}

/** The label the attempts feed prints. A type's own label omits the paper half. */
export function drillLabel(kind: ProductiveKind): string {
  const task = (kind as Partial<TaskType>).task;
  return task ? `Task ${task} · ${kind.label}` : kind.label;
}

export function drillSessionInput(
  kind: ProductiveKind,
  record: DrillRecord,
  now: number,
): RecordSessionInput {
  const id = drillActivityId(kind);
  const task = (kind as Partial<TaskType>).task;
  return {
    module: kind.skill,
    skill: kind.skill,
    activityType: id,
    source: `drill:${kind.skill}/${id}`,
    label: drillLabel(kind),
    durationSeconds: record.durationSeconds,
    // The drill's own keys land last: a run that logged a field called `drill`
    // must not be able to file itself as a different drill.
    details: {
      ...record.details,
      drill: kind.slug,
      ...(task ? { task } : {}),
      ...(record.score
        ? { correct: record.score.correct, outOf: record.score.outOf, unit: record.score.unit }
        : {}),
    },
    incomplete: !record.worked,
    // Explicit, and unique per set: the default key is derived from
    // module+source+activityType, which every set of the same drill shares, so
    // a second honest set finished inside the three-minute dedupe window would
    // be swallowed as a double-click.
    submitId: `${kind.skill}:${id}:${now}`,
  };
}
