"use client";

import { createCompletionStore } from "@/lib/completion-store";

// Tracks which drills the user has finished, so drill-list cards can show a
// "done" checkmark. localStorage (optimistic) + server reconcile via the
// shared `/api/completion` batch — see createCompletionStore.

const store = createCompletionStore({
  storageKey: "completed_drills",
  event: "drills-updated",
  syncKey: "completed_drills_synced_at",
  endpoint: "/api/completion",
  responseField: "ids",
});

export const markDrillDone = store.markDone;
export const syncCompletedDrills = store.sync;
export const useCompletedDrills = store.useCompleted;
