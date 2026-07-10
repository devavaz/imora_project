"use client";

import { createCompletionStore } from "@/lib/completion-store";

// Tracks which drills the user has finished, so drill-list cards can show a
// "done" checkmark. localStorage (optimistic) + server reconcile — see
// createCompletionStore. Written by DrillRunner on submit; hydrated by the list.

const store = createCompletionStore({
  storageKey: "completed_drills",
  event: "drills-updated",
  syncKey: "completed_drills_synced_at",
  endpoint: "/api/drills/completed",
  responseField: "ids",
});

export const markDrillDone = store.markDone;
export const syncCompletedDrills = store.sync;
export const useCompletedDrills = store.useCompleted;
