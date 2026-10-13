/**
 * Changing one task that is already in the plan — what `PATCH /api/planner`
 * accepts and what each field does to the stored task. Pure, like
 * `quick-add.ts` beside it, so the rules are tested without a database and
 * the route is left holding only the transaction.
 *
 * Two kinds of change, and the split is the point of the file:
 *
 * - `done`, `at`, `dateKey` say *when* a task happens or whether it has. They
 *   apply to any task.
 * - `title`, `minutes`, `type`, `todo` say *what the task is*. They apply only
 *   to a task the reader added (`custom`). A generated task points at one
 *   piece of content — its title, length and link describe that passage or
 *   that recording — so renaming it or calling it a different skill would
 *   leave a card that says one thing and opens another.
 */

import { defaultTaskHref } from "./plan";
import {
  DEFAULT_TITLE,
  QUICK_MINUTES,
  QUICK_TYPES,
  TITLE_MAX,
  TODO_TITLE,
  estimate,
} from "./quick-add";
import type { PlanTask, TaskMap, TaskType } from "./types";
import { clockMinutes } from "./week";

export interface TaskPatch {
  done?: boolean;
  /** `HH:mm`, or null to clear the start time. */
  at?: string | null;
  /** Already collapsed, trimmed and cut to length; "" means "use the default". */
  title?: string;
  minutes?: number;
  type?: TaskType;
  todo?: boolean;
  /** Move the task to this day (`YYYY-MM-DD`). */
  dateKey?: string;
}

const FIELDS = ["done", "at", "title", "minutes", "type", "todo", "dateKey"] as const;
/** The fields that describe the task itself — see the file header. */
const CUSTOM_ONLY = ["title", "minutes", "type", "todo"] as const;

/** A real calendar day, not merely ten characters in the right places. */
function isDateKey(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export type ParsedTaskPatch =
  | { ok: true; taskId: string; patch: TaskPatch }
  | { ok: false; error: string };

/**
 * Read a PATCH body. Anything it does not recognise is an error rather than
 * something to skip: a client that sent `minutes: 25` and got `ok` back would
 * show a length the server never stored.
 */
export function parseTaskPatch(raw: unknown): ParsedTaskPatch {
  const bad = (error: string): ParsedTaskPatch => ({ ok: false, error });
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return bad("taskId and done or at are required");
  }
  const v = raw as Record<string, unknown>;
  if (typeof v.taskId !== "string" || !v.taskId) return bad("taskId and done or at are required");

  const patch: TaskPatch = {};
  for (const key of Object.keys(v)) {
    if (key === "taskId" || v[key] === undefined) continue;
    if (!(FIELDS as readonly string[]).includes(key)) return bad(`Unknown field: ${key.slice(0, 40)}`);
  }

  if (v.done !== undefined) {
    if (typeof v.done !== "boolean") return bad("done must be true or false");
    patch.done = v.done;
  }
  if (v.at !== undefined) {
    if (v.at !== null && clockMinutes(v.at) === null) return bad("at must be HH:mm");
    patch.at = v.at as string | null;
  }
  if (v.title !== undefined) {
    if (typeof v.title !== "string") return bad("title must be text");
    patch.title = v.title.replace(/\s+/g, " ").trim().slice(0, TITLE_MAX);
  }
  if (v.minutes !== undefined) {
    if (typeof v.minutes !== "number" || !(QUICK_MINUTES as readonly number[]).includes(v.minutes)) {
      return bad(`minutes must be one of ${QUICK_MINUTES.join(", ")}`);
    }
    patch.minutes = v.minutes;
  }
  if (v.type !== undefined) {
    if (!QUICK_TYPES.includes(v.type as TaskType)) {
      return bad(`type must be one of ${QUICK_TYPES.join(", ")}`);
    }
    patch.type = v.type as TaskType;
  }
  if (v.todo !== undefined) {
    if (typeof v.todo !== "boolean") return bad("todo must be true or false");
    patch.todo = v.todo;
  }
  if (v.dateKey !== undefined) {
    if (!isDateKey(v.dateKey)) return bad("dateKey must be YYYY-MM-DD");
    patch.dateKey = v.dateKey;
  }

  if (Object.keys(patch).length === 0) return bad("taskId and done or at are required");
  return { ok: true, taskId: v.taskId, patch };
}

/** The name a task gets when the reader leaves it blank — as `quickTask` names it. */
function defaultTitle(type: TaskType, todo: boolean): string {
  return todo ? TODO_TITLE : (DEFAULT_TITLE[type] ?? "");
}

/** One task after the patch. `dateKey` is not its business — see `applyTaskPatch`. */
function patchTask(task: PlanTask, patch: TaskPatch): PlanTask {
  const next: PlanTask = { ...task };
  if (patch.done !== undefined) next.done = patch.done;
  if (patch.at === null) delete next.at;
  else if (patch.at !== undefined) next.at = patch.at;

  const wasTodo = task.todo === true;
  const type = patch.type ?? task.type;
  const todo = patch.todo ?? wasTodo;

  if (patch.minutes !== undefined) {
    next.minutes = patch.minutes;
    next.timeEstimate = estimate(patch.minutes);
  }
  if (patch.type !== undefined) next.type = type;
  if (patch.todo !== undefined) {
    if (todo) next.todo = true;
    else delete next.todo;
  }
  // The link follows the skill, and a to-do has no drill to link to.
  if (patch.type !== undefined || patch.todo !== undefined) {
    next.href = todo ? "/planner" : defaultTaskHref(type);
  }

  if (patch.title !== undefined) {
    next.title = patch.title || defaultTitle(type, todo);
  } else if (
    (patch.type !== undefined || patch.todo !== undefined) &&
    task.title === defaultTitle(task.type, wasTodo)
  ) {
    // Never named by the reader, so it was called after what it used to be:
    // "Listening practice" turned into a reading task should not keep the name.
    next.title = defaultTitle(type, todo);
  }
  return next;
}

export type AppliedTaskPatch =
  | { ok: true; tasks: TaskMap; task: PlanTask }
  | { ok: false; reason: "not-found" | "not-custom" };

/**
 * Apply a parsed patch to the plan's task map, returning a new map.
 *
 * A move (`dateKey`) takes the task out of its day and appends it to the end
 * of the target day; a day that leaves empty is dropped rather than kept as
 * an empty list. A `dateKey` naming the day the task is already on moves
 * nothing — it keeps its place in the list. Other days are left as they were
 * found, so a patch without `dateKey` writes back exactly what it always did.
 */
export function applyTaskPatch(raw: TaskMap, taskId: string, patch: TaskPatch): AppliedTaskPatch {
  const tasks: TaskMap = {};
  let hit: { day: string; index: number } | null = null;
  for (const [day, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    tasks[day] = [...list];
    // First match only. Ids are unique by the time they get here
    // (`uniqueTaskIds`), so this is belt and braces.
    if (hit) continue;
    const index = list.findIndex((t) => t?.id === taskId);
    if (index >= 0) hit = { day, index };
  }
  if (!hit) return { ok: false, reason: "not-found" };

  const source = hit.day;
  const before = tasks[source][hit.index];
  if (before.custom !== true && CUSTOM_ONLY.some((k) => patch[k] !== undefined)) {
    return { ok: false, reason: "not-custom" };
  }
  const task = patchTask(before, patch);
  tasks[source][hit.index] = task;

  if (patch.dateKey !== undefined && patch.dateKey !== source) {
    const left = tasks[source].filter((t) => t !== task);
    if (left.length > 0) tasks[source] = left;
    else delete tasks[source];
    tasks[patch.dateKey] = [...(tasks[patch.dateKey] ?? []), task];
  }
  return { ok: true, tasks, task };
}
