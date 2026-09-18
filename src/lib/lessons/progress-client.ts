"use client";

/**
 * One client cache for lesson completion, shared by all four surfaces.
 *
 * Courses, admission packages, `/grammar` and The Road read and write the
 * same map (`profiles/{uid}.courseProgress`), so they must not each keep their
 * own copy of it — a package lesson finished in one tab has to darken the tick
 * everywhere. The query key stays `["courseProgress"]` because the courses
 * client has always used it.
 *
 * The mutation is optimistic: the tick and the XP animation land on the click,
 * and the server's answer only corrects the numbers. `firstTime: false` means
 * the lesson had already been paid for — the map is the guard, not the UI.
 */

import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/context/AuthContext";
import { celebrateXp, pulse } from "@/components/XpFlyIn";
import { XP_PER_LESSON } from "@/lib/curriculum-core";
import type { LessonKind } from "@/lib/lessons/keys";
import { applyServerTicks } from "@/lib/planner/plan-cache";

export const LESSON_PROGRESS_QUERY_KEY = ["courseProgress"] as const;

export type LessonProgressMap = Record<string, boolean>;

export interface CompleteLessonVars {
  kind: LessonKind;
  /** The completion key this will write — used for the optimistic tick. */
  key: string;
  /** Ids the server resolves the lesson from (shape depends on `kind`). */
  ids: Record<string, string | number | boolean>;
  /**
   * What this completion is expected to pay, for the optimistic bump and the
   * badge. The server recomputes it — this is what the reader sees, not what
   * they get.
   */
  xp?: number;
}

export interface CompleteLessonResult {
  ok?: boolean;
  firstTime?: boolean;
  xpEarned?: number;
  xp?: number;
  streak?: number;
  /**
   * Study-plan task ids this completion closed on the server.
   *
   * A lesson can be a plan task, so finishing one has to tick the row that
   * asked for it — and the reader is usually sent straight back to the plan,
   * which means the tick has to be on screen when they land rather than one
   * refetch later. The ids come back with the write so the caches can be
   * corrected without asking for the plan again.
   */
  plannerTicked?: string[];
}

async function fetchProgress(): Promise<LessonProgressMap> {
  const res = await fetch("/api/lessons/progress", { credentials: "same-origin" });
  if (!res.ok) return {};
  const json = await res.json();
  return (json.progress ?? {}) as LessonProgressMap;
}

/** The completion map for every lesson surface. Empty while signed out. */
export function useLessonProgress() {
  const { user, sessionSyncing } = useAuth();
  const { data, isLoading } = useQuery<LessonProgressMap>({
    queryKey: LESSON_PROGRESS_QUERY_KEY,
    queryFn: fetchProgress,
    enabled: !!user && !sessionSyncing,
    staleTime: 60_000,
  });
  return { progress: data ?? {}, loading: isLoading, signedIn: !!user };
}

export function useCompleteLesson() {
  const qc = useQueryClient();

  return useMutation<CompleteLessonResult, Error, CompleteLessonVars, { prev?: LessonProgressMap }>({
    mutationFn: async (vars) => {
      const res = await fetch("/api/lessons/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ kind: vars.kind, ...vars.ids }),
      });
      if (!res.ok) throw new Error(`http-${res.status}`);
      return res.json();
    },
    onMutate: async (vars) => {
      await qc.cancelQueries({ queryKey: LESSON_PROGRESS_QUERY_KEY });
      const prev = qc.getQueryData<LessonProgressMap>(LESSON_PROGRESS_QUERY_KEY);
      qc.setQueryData<LessonProgressMap>(LESSON_PROGRESS_QUERY_KEY, (old) => ({
        ...(old ?? {}),
        [vars.key]: true,
      }));
      // The header counter should move with the badge, not a request later.
      const xp = vars.xp ?? XP_PER_LESSON;
      qc.setQueryData<{ xp?: number }>(["profile"], (old) =>
        old ? { ...old, xp: (old.xp || 0) + xp } : old,
      );
      return { prev };
    },
    onSuccess: (result) => {
      // Paint the plan row the server just closed. Not optimistic — the write
      // has happened — so there is nothing to undo, and the reader who is
      // about to be sent back to Today's Route finds it already ticked.
      applyServerTicks(qc, result.plannerTicked ?? []);
    },
    onError: (_error, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(LESSON_PROGRESS_QUERY_KEY, ctx.prev);
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: LESSON_PROGRESS_QUERY_KEY });
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["home"] });
      // The standalone planner copy too, or opening `/planner` after a lesson
      // serves the pre-tick plan from cache for the rest of its stale window.
      qc.invalidateQueries({ queryKey: ["planner"] });
    },
  });
}

export interface LessonXpApi {
  progress: LessonProgressMap;
  loading: boolean;
  isDone: (key: string) => boolean;
  /**
   * Record a completion and play the reward. Safe to call on an already
   * finished lesson: it skips both the write and the animation, and `onDone`
   * still fires so the caller can navigate on one code path.
   */
  complete: (
    vars: CompleteLessonVars,
    options?: { source?: Element | null; label?: string; onDone?: () => void },
  ) => void;
}

/**
 * The whole XP-for-a-lesson interaction in one hook: the map, the write, and
 * the animation that has to fire on the click rather than on the response.
 */
export function useLessonXp(): LessonXpApi {
  const { progress, loading, signedIn } = useLessonProgress();
  const { mutate } = useCompleteLesson();

  const complete = useCallback<LessonXpApi["complete"]>(
    (vars, options = {}) => {
      const { source = null, label = "", onDone } = options;

      // Already paid for, or nobody to pay: the board still advances, but the
      // reward is not promised. A signed-out learner keeps whatever local
      // progress their surface stores — it just does not claim XP it cannot
      // have earned.
      if (progress[vars.key] === true || !signedIn) {
        if (source instanceof HTMLElement) pulse(source);
        onDone?.();
        return;
      }

      mutate(vars);
      celebrateXp(vars.xp ?? XP_PER_LESSON, source, { label, onDone });
    },
    [mutate, progress, signedIn],
  );

  return {
    progress,
    loading,
    isDone: (key: string) => progress[key] === true,
    complete,
  };
}
