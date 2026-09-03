"use client";

import { LEVEL_ORDER, type CurriculumLevel } from "@/app/grammar/nodes";

/**
 * Which roadmap this device is walking, as an external store.
 *
 * Device-local on purpose, and not on the account. The level is not progress —
 * it is a view of the same 43 nodes, and every completion key
 * (`curriculum/<id>`) is level-blind, so nothing is lost or double-paid by
 * changing it. Putting it on the profile would buy a round trip on every load
 * and one more field to migrate, in exchange for a choice a reader re-makes in
 * one tap.
 *
 * Same shape as `lessons/local-done.ts` — `useSyncExternalStore` rather than
 * state seeded in an effect, so the server snapshot (the default level) and the
 * client snapshot reconcile without a setState cascade on mount, and two tabs
 * stay in step for free. `getSnapshot` must be referentially stable while
 * nothing has changed, which a plain string value gives us.
 */

const KEY = "imora:curriculum:level:v1";

/** Where a reader who has not said starts. Most of them are here. */
export const DEFAULT_LEVEL: CurriculumLevel = "beginner";

const listeners = new Set<() => void>();
/** Fallback when localStorage throws (private mode, blocked storage). */
let memory: CurriculumLevel | null = null;

function isLevel(value: string | null): value is CurriculumLevel {
  return value !== null && (LEVEL_ORDER as readonly string[]).includes(value);
}

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeLevel(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key === KEY) emit();
}

export function getLevel(): CurriculumLevel {
  if (memory) return memory;
  try {
    const stored = window.localStorage.getItem(KEY);
    return isLevel(stored) ? stored : DEFAULT_LEVEL;
  } catch {
    return DEFAULT_LEVEL;
  }
}

/** The server renders the default; the client corrects it on hydration. */
export function getServerLevel(): CurriculumLevel {
  return DEFAULT_LEVEL;
}

export function setLevel(level: CurriculumLevel): void {
  try {
    window.localStorage.setItem(KEY, level);
    memory = null;
  } catch {
    memory = level;
  }
  emit();
}
