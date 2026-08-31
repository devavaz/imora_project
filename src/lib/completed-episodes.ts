"use client";

import { createCompletionStore } from "@/lib/completion-store";

// Tracks which podcast episodes the user has finished, so hub cards can show a
// "done" checkmark. Written by the dictation runner (on the last sentence) and
// the practice paper (on submit); hydrated by the hub.
//
// This was a localStorage-only store — the one completion mark in the product
// that stayed on the device it was earned on. It now rides the same two-layer
// store as drills and tests, with one difference: it *owns* its server write
// (`markEndpoint`). Drills and tests are folded out of the practice session the
// runner posts anyway, but dictation records a session every few sentences, so
// an episode's completion cannot be inferred from having one.
//
// The storage key is unchanged on purpose: marks earned before the endpoint
// existed are still on the device, and the first reconcile pushes them up.

const store = createCompletionStore({
  storageKey: "completed_episodes",
  event: "episodes-updated",
  syncKey: "completed_episodes_synced_at",
  endpoint: "/api/completion",
  markEndpoint: "/api/podcast/completed",
  responseField: "episodeIds",
});

export const markDone = store.markDone;
export const syncCompletedEpisodes = store.sync;
export const useCompletedEpisodes = store.useCompleted;
