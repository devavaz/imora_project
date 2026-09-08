"use client";

/**
 * The reader's grammar review schedule, client side.
 *
 * One cache for the whole `/grammar` board: the rail reads it to count what is
 * due, and finishing any set writes into it. Optimistic, like the lesson
 * ledger next to it — the count on the rail should move when the reader
 * finishes a set, not one round trip later.
 *
 * **Signed out, this is inert.** The query never runs and `record` no-ops, so
 * the rail hides the tile rather than offering a schedule that would live in
 * one browser and vanish on the next clear. Lessons themselves still work
 * without an account (`local-done.ts` unlocks the road); a spaced-repetition
 * queue is the one feature that is worth nothing without an account behind it.
 */

import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/context/AuthContext";
import { applyResults } from "@/lib/grammar/review";
import type { SrsMap } from "@/lib/srs/leitner";
import type { ExerciseResult } from "@/lib/exercises/types";

export const GRAMMAR_REVIEW_QUERY_KEY = ["grammarReview"] as const;

/* Stable identities, so the memoised queue/count on the board do not
   recompute on every render of a signed-out or still-loading reader. */
const EMPTY_ENTRIES: SrsMap = {};
const EMPTY_FLAGGED: ReadonlySet<string> = new Set();

interface ReviewDoc {
  entries: SrsMap;
  /** Node ids an AI examiner named. Server-written; the client only reads. */
  flagged: Set<string>;
}

/**
 * **An unknown schedule must never be cached as an empty one.** The route
 * answers a quota or transient store failure with HTTP 200 and
 * `{entries:{}, degraded:true}` — a deliberate soft landing for the rail, which
 * would rather show nothing than an error. Read as success it is a catastrophe:
 * `record` computes its delta from whatever baseline is cached, so an empty map
 * makes `applyResults` treat every exercise in the lesson as new
 * (`applyRating(null, …)`), and the POST merge is last-write-wins — so one blip
 * during one lesson rewrites box-5 cards the reader has earned over weeks back
 * to box 1.
 *
 * Throwing keeps the query in an error state instead: `isSuccess` stays false,
 * `ready` stays false, `record` declines to write, and react-query retries. A
 * non-OK response is the same situation and gets the same treatment.
 */
async function fetchReview(): Promise<ReviewDoc> {
  const res = await fetch("/api/grammar/review", { credentials: "same-origin" });
  if (!res.ok) throw new Error(`grammar-review-http-${res.status}`);
  const json = await res.json();
  if (json?.degraded) throw new Error("grammar-review-degraded");
  return {
    entries: (json.entries ?? {}) as SrsMap,
    flagged: new Set(Object.keys((json.flagged ?? {}) as Record<string, unknown>)),
  };
}

export interface GrammarReview {
  entries: SrsMap;
  /** Nodes an AI examiner named — the deck seeds unanswered exercises from these. */
  flagged: ReadonlySet<string>;
  /** True once the map is known — the rail waits rather than flashing "0 due". */
  ready: boolean;
  signedIn: boolean;
  /** Schedule a finished set from one lesson. Safe signed out; does nothing. */
  record: (nodeId: string, results: readonly ExerciseResult[]) => void;
  /**
   * Schedule a delta computed by the caller — what a *review* sitting produces,
   * since its cards come from several lessons and only the queue knows which.
   */
  recordDelta: (delta: SrsMap) => void;
}

export function useGrammarReview(): GrammarReview {
  const { user, sessionSyncing } = useAuth();
  const qc = useQueryClient();
  const signedIn = !!user;

  const { data, isSuccess } = useQuery<ReviewDoc>({
    queryKey: GRAMMAR_REVIEW_QUERY_KEY,
    queryFn: fetchReview,
    enabled: signedIn && !sessionSyncing,
    staleTime: 60_000,
  });

  const { mutate } = useMutation<void, Error, SrsMap>({
    mutationFn: async (delta) => {
      const res = await fetch("/api/grammar/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ entries: delta }),
      });
      if (!res.ok) throw new Error(`http-${res.status}`);
    },
    // No rollback on failure, deliberately. The optimistic merge is the same
    // schedule the server would have computed from the same results, so a
    // dropped write costs one sync, not a wrong answer — and undoing it would
    // put cards the reader just answered back on the rail.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: GRAMMAR_REVIEW_QUERY_KEY });
    },
  });

  // Both writers are gated on the map being *known*, not merely on being
  // signed in. A delta is always computed against the cached baseline, so
  // writing one before the schedule has loaded — or while it is in error —
  // sends the server a merge built on `{}`. See `fetchReview`. This lives here
  // rather than at the call sites so a new caller cannot forget it.
  const ready = !signedIn || isSuccess;
  const canWrite = signedIn && isSuccess;

  const recordDelta = useCallback(
    (delta: SrsMap) => {
      if (!canWrite || Object.keys(delta).length === 0) return;
      qc.setQueryData<ReviewDoc>(GRAMMAR_REVIEW_QUERY_KEY, (old) => ({
        entries: { ...(old?.entries ?? {}), ...delta },
        flagged: old?.flagged ?? new Set(),
      }));
      mutate(delta);
    },
    [canWrite, qc, mutate],
  );

  const record = useCallback(
    (nodeId: string, results: readonly ExerciseResult[]) => {
      if (!canWrite || results.length === 0) return;
      const current = qc.getQueryData<ReviewDoc>(GRAMMAR_REVIEW_QUERY_KEY)?.entries ?? {};
      recordDelta(applyResults(current, nodeId, results));
    },
    [canWrite, qc, recordDelta],
  );

  return {
    entries: data?.entries ?? EMPTY_ENTRIES,
    flagged: data?.flagged ?? EMPTY_FLAGGED,
    ready,
    signedIn,
    record,
    recordDelta,
  };
}
