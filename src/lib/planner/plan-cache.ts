"use client";

/**
 * Writing a plan tick into the query caches, without a refetch.
 *
 * The plan lives in two caches — `["home", uid]` embeds it (what the dashboard
 * renders from) and `["planner"]` holds the standalone copy the planner page
 * reads — and a tick that patches one leaves the other to overwrite it the
 * next time that one wins. Every writer here touches both.
 *
 * It sits in `lib/` rather than beside the sync hook in `app/home/` because
 * the writers are no longer only the dashboard's: a lesson finished under
 * `/courses` closes a plan row too, and the module that records it should not
 * have to reach into a route folder to say so.
 */

import type { QueryClient } from "@tanstack/react-query";

import type { PlanTask, TaskMap } from "@/lib/planner/plan";

export const PLANNER_KEY = ["planner"] as const;
export const homeQueryKey = (uid: string | null) => ["home", uid] as const;

export type PlanShape = { tasks?: TaskMap; updatedAt?: string | null };
type HomeShape = { planner?: PlanShape | null };

/**
 * Flip the given tasks inside a map. `null` when none of them are in it — the
 * caller then leaves the cache alone rather than writing back a copy.
 */
export function mapWithTasksDone(
  tasks: TaskMap | undefined,
  taskIds: ReadonlySet<string>,
  done: boolean,
): TaskMap | null {
  if (!tasks || taskIds.size === 0) return null;
  let found = false;
  const next: TaskMap = {};
  for (const [day, list] of Object.entries(tasks)) {
    if (!Array.isArray(list)) continue;
    next[day] = list.map((t: PlanTask) => {
      if (!taskIds.has(t.id)) return t;
      found = true;
      return { ...t, done };
    });
  }
  return found ? next : null;
}

/** Apply `edit` to the plan in both caches for one signed-in user. */
export function writePlan(
  queryClient: QueryClient,
  uid: string | null,
  edit: (plan: PlanShape) => PlanShape | null,
): void {
  queryClient.setQueryData<HomeShape>(homeQueryKey(uid), (old) => {
    if (!old?.planner) return old;
    const next = edit(old.planner);
    return next ? { ...old, planner: next } : old;
  });
  queryClient.setQueryData<PlanShape>(PLANNER_KEY, (old) => {
    if (!old) return old;
    return edit(old) ?? old;
  });
}

/** The optimistic write behind every tick — synchronous, so the checkbox moves
 *  in the same frame as the click. */
export function applyTaskDone(
  queryClient: QueryClient,
  uid: string | null,
  taskId: string,
  done: boolean,
): void {
  const ids = new Set([taskId]);
  writePlan(queryClient, uid, (plan) => {
    const tasks = mapWithTasksDone(plan.tasks, ids, done);
    return tasks ? { ...plan, tasks } : null;
  });
}

/** Record the revision the server just wrote, so this device does not read its
 *  own tick as "the other device moved" on the next version check. */
export function stampPlan(queryClient: QueryClient, uid: string | null, updatedAt: string): void {
  writePlan(queryClient, uid, (plan) => ({ ...plan, updatedAt }));
}

/**
 * Tick tasks the server has already closed, for a caller that does not know
 * which account it is writing for.
 *
 * `setQueriesData` on the bare `["home"]` prefix rather than `["home", uid]`:
 * a lesson page has the task ids back from its own completion response but no
 * reason to carry a uid around, and only one account's home query is ever in
 * the cache at a time. It is a *confirmation*, not an optimistic guess — the
 * write has already happened — so there is nothing to roll back.
 */
export function applyServerTicks(queryClient: QueryClient, taskIds: readonly string[]): void {
  if (taskIds.length === 0) return;
  const ids = new Set(taskIds);
  const edit = (plan: PlanShape): PlanShape | null => {
    const tasks = mapWithTasksDone(plan.tasks, ids, true);
    return tasks ? { ...plan, tasks } : null;
  };
  queryClient.setQueriesData<HomeShape>({ queryKey: ["home"] }, (old) => {
    if (!old?.planner) return old;
    const next = edit(old.planner);
    return next ? { ...old, planner: next } : old;
  });
  queryClient.setQueriesData<PlanShape>({ queryKey: PLANNER_KEY }, (old) => {
    if (!old) return old;
    return edit(old) ?? old;
  });
}
