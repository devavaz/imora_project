"use client";

import { useSyncExternalStore } from "react";

const KEY = "completed_episodes";
const EVENT = "episodes-updated";

// Stable server-side snapshot — useSyncExternalStore requires referential
// stability, and the server never has localStorage data anyway.
const EMPTY: Set<string> = new Set();

// Snapshot cache: getSnapshot must return the same reference until the
// underlying data actually changes, or React loops re-rendering.
let cache: Set<string> | null = null;

function read(): Set<string> {
  try {
    const raw = localStorage.getItem(KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function getSnapshot(): Set<string> {
  if (!cache) cache = read();
  return cache;
}

function subscribe(onChange: () => void): () => void {
  const handler = () => {
    cache = null;
    onChange();
  };
  window.addEventListener(EVENT, handler);
  // Cross-tab updates arrive as storage events.
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function markDone(id: string) {
  const set = read();
  set.add(id);
  localStorage.setItem(KEY, JSON.stringify([...set]));
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function useCompletedEpisodes(): Set<string> {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}
