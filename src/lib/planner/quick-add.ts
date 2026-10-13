/**
 * Adding one task from the day planner — the task's shape, the checks the
 * server runs on it, and where a new task goes when the reader has not picked
 * a time. Pure, so the panel and `POST /api/planner` share one definition of a
 * valid quick task and both are tested without a network.
 */

import { defaultTaskHref } from "./plan";
import type { PlanTask, TaskType } from "./types";
import { SNAP_MINUTES } from "./day-timeline";
import { clockMinutes, clockString } from "./week";

export const QUICK_TYPES: TaskType[] = ["listening", "reading", "writing", "speaking", "vocab"];
export const QUICK_MINUTES = [10, 15, 20, 30, 45, 60] as const;
export const TITLE_MAX = 120;

/** What a to-do is called when the reader adds it without typing a name. */
export const TODO_TITLE = "To-do";

/** What a task is called when the reader adds it without typing a name. */
export const DEFAULT_TITLE: Record<TaskType, string> = {
  listening: "Listening practice",
  reading: "Reading practice",
  writing: "Writing practice",
  speaking: "Speaking practice",
  vocab: "Vocabulary review",
};

/** A length as a card shows it: `45m`, `1h`. Shared with `task-patch.ts`. */
export function estimate(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/**
 * A reader's own task, or null when any part of it is not one the panel could
 * have sent. `custom` is what keeps it through a re-plan — see `mergePlans`.
 */
export function quickTask(raw: unknown): PlanTask | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (typeof v.id !== "string" || !/^[\w-]{1,64}$/.test(v.id)) return null;
  if (!QUICK_TYPES.includes(v.type as TaskType)) return null;
  const type = v.type as TaskType;
  const minutes = Number(v.minutes);
  if (!(QUICK_MINUTES as readonly number[]).includes(minutes)) return null;
  const at = clockMinutes(v.at);
  if (at == null || at % SNAP_MINUTES !== 0) return null;
  const typed = typeof v.title === "string" ? v.title.replace(/\s+/g, " ").trim().slice(0, TITLE_MAX) : "";
  const todo = v.todo === true;
  return {
    id: v.id,
    title: typed || (todo ? TODO_TITLE : DEFAULT_TITLE[type]),
    type,
    minutes,
    timeEstimate: estimate(minutes),
    // A to-do has no drill; the planner is the only honest place to link.
    href: todo ? "/planner" : defaultTaskHref(type),
    custom: true,
    ...(todo ? { todo: true } : {}),
    at: clockString(at),
  };
}

/**
 * Where a task added with no time chosen starts: straight after the last
 * thing still ahead today, or at the next five-minute mark from now when
 * nothing is. Kept inside the day, so a late-evening add is not pushed to
 * tomorrow.
 */
export function nextFreeStart(
  timed: { startMs: number; minutes: number; done?: boolean }[],
  nowMs: number,
  day: { startMs: number; endMs: number },
  minutes: number,
): number {
  const snap = SNAP_MINUTES * 60_000;
  let at = Math.ceil(nowMs / snap) * snap;
  for (const t of timed) {
    const end = t.startMs + t.minutes * 60_000;
    if (!t.done && end > at) at = Math.ceil(end / snap) * snap;
  }
  return Math.max(day.startMs, Math.min(day.endMs - minutes * 60_000, at));
}
