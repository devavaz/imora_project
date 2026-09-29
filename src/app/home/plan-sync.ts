"use client";

/**
 * Cross-device sync for Today's Route.
 *
 * A tick has to do two things, and they pull in opposite directions: land
 * instantly on the device that made it, and show up on the reader's other
 * device. This module does the first by never refetching — the tick is written
 * straight into the query caches and the PATCH follows — and the second with a
 * version check on focus, which costs one ~40-byte request and only refetches
 * the plan when the stamp says another device actually moved it.
 *
 * Explicitly not a socket. Vercel's runtime cannot hold a connection open
 * without holding a function invocation open with it, so a live channel would
 * bill idle time per reader to move one boolean — more than the poll it
 * replaces. `GET /api/planner/version` is the cheap half of the same idea:
 * each check is one indexed row and a ~40-byte body, cheap enough that a
 * visible tab in use asks once a minute as well as on focus — which is how a
 * tick made on the phone lands on an already-open laptop, while a hidden or
 * untouched tab asks nothing at all.
 *
 * The plan lives in two caches — `["home", uid]` embeds it (that is what the
 * dashboard renders from) and `["planner"]` holds the standalone copy the
 * planner page reads. Both are written, always together: patching one leaves
 * the other to overwrite the tick the next time it wins.
 */

import { useCallback, useEffect, useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { fetchWithSessionRetry } from "@/lib/session-client";
import type { PlanTask } from "@/lib/planner/plan";
import { applyTaskDone, homeQueryKey, PLANNER_KEY, stampPlan } from "@/lib/planner/plan-cache";

/**
 * The cache primitives moved to `lib/planner/plan-cache.ts` — a lesson
 * finished under `/courses` closes a plan row too, and that module should not
 * have to import from a route folder to say so. Re-exported here because the
 * dashboard has always imported them from this path.
 */
export { applyTaskDone, homeQueryKey, PLANNER_KEY } from "@/lib/planner/plan-cache";

/** How long after one version check before another may run. Focus and
 *  visibilitychange both fire when a tab comes back; alt-tabbing quickly fires
 *  them repeatedly. One check per gap is plenty for a checkbox. */
const CHECK_GAP_MS = 5_000;

/** How often a *visible*, in-use tab asks on its own. A minute is soon enough
 *  for a tick from the phone to land on an open laptop; a hidden tab spends
 *  nothing. Every check is a database read, and Neon bills by the hours its
 *  compute is awake — it sleeps after ~5 idle minutes, so any interval shorter
 *  than that, left running, keeps it awake for good. */
export const POLL_MS = 60_000;

/** A visible tab nobody has touched for this long stops polling: a dashboard
 *  left open overnight would otherwise keep the database awake until morning.
 *  Focus and visibility still check at once, and any input resumes the poll. */
export const IDLE_MS = 5 * 60_000;

/**
 * Tick a task: cache first, PATCH second, revert on failure.
 *
 * No `invalidateQueries` — the old tick refetched all of `/api/home` for a
 * boolean it had already painted. A failed PATCH puts the checkbox back, which
 * is its own report; there is nothing a toast would add.
 */
export function usePlanTaskToggle(uid: string | null) {
  const queryClient = useQueryClient();
  return useCallback(
    (task: PlanTask, done: boolean) => {
      applyTaskDone(queryClient, uid, task.id, done);
      void (async () => {
        try {
          const res = await fetchWithSessionRetry("/api/planner", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ taskId: task.id, done }),
          });
          if (!res.ok) throw new Error(`planner PATCH ${res.status}`);
          const body = (await res.json().catch(() => ({}))) as { updatedAt?: unknown };
          if (typeof body.updatedAt === "string") stampPlan(queryClient, uid, body.updatedAt);
        } catch {
          applyTaskDone(queryClient, uid, task.id, !done);
        }
      })();
    },
    [queryClient, uid],
  );
}

/**
 * Ask the server which revision the plan is on; refetch only if it is not the
 * one held. Exported so an interval poll can reuse it.
 */
export async function checkPlanVersion(
  queryClient: QueryClient,
  uid: string | null,
  seen: string | null,
): Promise<string | null> {
  const res = await fetchWithSessionRetry("/api/planner/version", {
    cache: "no-store",
    headers: seen ? { "If-None-Match": seen } : undefined,
  });
  if (res.status === 304) return seen;
  if (!res.ok) return seen;
  const body = (await res.json().catch(() => ({}))) as { updatedAt?: unknown };
  const remote = typeof body.updatedAt === "string" ? body.updatedAt : null;
  if (remote === seen) return seen;
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: homeQueryKey(uid), refetchType: "active" }),
    queryClient.invalidateQueries({ queryKey: PLANNER_KEY, refetchType: "active" }),
  ]);
  return remote;
}

/**
 * Keep the plan current while the reader is looking at it.
 *
 * Two triggers, one guarded check. Coming back to the tab is the sync point
 * that matters most — nobody watches two screens at once, they tick on the
 * phone and then open the laptop. The interval covers the case focus cannot:
 * a laptop already open beside the phone, where no refocus ever fires.
 * `updatedAt` is the revision the rendered data came from — the baseline.
 * Without it the first check after a long idle would have nothing to compare
 * against and would either refetch every focus or miss the change entirely.
 */
export function usePlanSync({
  uid,
  updatedAt,
  enabled,
}: {
  uid: string | null;
  updatedAt: string | null | undefined;
  enabled: boolean;
}): void {
  const queryClient = useQueryClient();
  const seen = useRef<string | null>(updatedAt ?? null);
  const busy = useRef(false);
  const lastCheck = useRef(0);

  // Server truth outranks the ref: every refetch re-baselines it.
  useEffect(() => {
    if (updatedAt !== undefined && updatedAt !== null) seen.current = updatedAt;
  }, [updatedAt]);

  useEffect(() => {
    if (!enabled) return;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (busy.current || now - lastCheck.current < CHECK_GAP_MS) return;
      busy.current = true;
      lastCheck.current = now;
      void checkPlanVersion(queryClient, uid, seen.current)
        .then((next) => {
          seen.current = next;
        })
        // Offline, or a session that needs re-minting: the next check retries.
        .catch(() => {})
        .finally(() => {
          busy.current = false;
        });
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    // The poll is just a third caller of the same guarded check: hidden tabs
    // are refused by its first line, and the gap keeps it from doubling focus.
    let lastInput = Date.now();
    const markInput = () => {
      lastInput = Date.now();
    };
    const poll = () => {
      if (Date.now() - lastInput > IDLE_MS) return;
      check();
    };
    const INPUT_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    for (const e of INPUT_EVENTS) window.addEventListener(e, markInput, { passive: true });
    // Coming back to a tab is input too, so the poll picks up again after focus.
    window.addEventListener("focus", markInput);
    const interval = window.setInterval(poll, POLL_MS);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
      for (const e of INPUT_EVENTS) window.removeEventListener(e, markInput);
      window.removeEventListener("focus", markInput);
      window.clearInterval(interval);
    };
  }, [enabled, uid, queryClient]);
}
