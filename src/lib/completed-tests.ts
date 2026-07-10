"use client";

import { createCompletionStore } from "@/lib/completion-store";

// Tracks which full/part tests the user has finished, so /tests cards can show a
// "done" checkmark. Ids are session keys: `${module}:${source}:${activityType}`
// (e.g. "reading:cambridge-18/test-1:full") — matched against a card's
// precomputed `sessionKey`. Derived from real practice history server-side.

const store = createCompletionStore({
  storageKey: "completed_tests",
  event: "tests-updated",
  syncKey: "completed_tests_synced_at",
  endpoint: "/api/tests/completed",
  responseField: "keys",
});

export const markTestDone = store.markDone;
export const syncCompletedTests = store.sync;
export const useCompletedTests = store.useCompleted;
