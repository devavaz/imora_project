/**
 * Remember / restore the /tests hub list position (tab, skill, part, page).
 *
 * Exit links on exam pages used to hardcode `/tests`, which always dropped
 * users on Cambridge · Reading · page 1. The hub writes its full path here
 * whenever filters change; Exit reads it back.
 *
 * Default hub tab is **All** (every catalog source in one list).
 */

import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";

import { readPlanReturn } from "@/lib/plan-return";

export const TESTS_HUB_STORAGE_KEY = "imora.tests-hub";

/** True for in-app /tests paths we may restore. */
export function isSafeTestsHubPath(path: unknown): path is string {
  if (typeof path !== "string" || !path) return false;
  if (!path.startsWith("/tests")) return false;
  // Only the hub itself — not exam routes under /tests/reading/...
  if (path !== "/tests" && !path.startsWith("/tests?")) return false;
  if (path.startsWith("//") || path.includes("://")) return false;
  if (path.includes("\\") || /[\u0000-\u001F]/.test(path)) return false;
  return true;
}

/** Build a shareable hub URL from the current filter state. */
export function buildTestsHubPath(state: {
  category?: string | null;
  skill?: string | null;
  part?: string | null;
  page?: number | null;
  /** Defaults applied when building compact query strings. */
  defaults?: {
    category?: string;
    skill?: string;
    part?: string;
  };
}): string {
  const defaults = {
    category: "all",
    skill: "Reading",
    part: "Full Test",
    ...state.defaults,
  };
  const p = new URLSearchParams();
  if (state.category && state.category !== defaults.category) {
    p.set("category", state.category);
  }
  if (state.skill && state.skill !== defaults.skill) {
    p.set("skill", state.skill);
  }
  if (state.part && state.part !== defaults.part) {
    // Store compact part index (1–4) or "full" is unnecessary — use full label
    // only when non-default so URLs stay readable: part=1, part=2, …
    const m = /^Part (\d)$/.exec(state.part);
    if (m) p.set("part", m[1]);
    else if (state.part !== "Full Test") p.set("part", state.part);
  }
  const page = state.page ?? 1;
  if (page > 1) p.set("page", String(page));
  const q = p.toString();
  return q ? `/tests?${q}` : "/tests";
}

function getSessionStorage(): Storage | null {
  try {
    if (typeof globalThis === "undefined") return null;
    const ss = (globalThis as { sessionStorage?: Storage }).sessionStorage;
    return ss ?? null;
  } catch {
    return null;
  }
}

/** Persist the hub path so Exit can restore list position. */
export function rememberTestsHub(path: string): void {
  if (!isSafeTestsHubPath(path)) return;
  try {
    getSessionStorage()?.setItem(TESTS_HUB_STORAGE_KEY, path);
  } catch {
    // private mode / quota — ignore
  }
}

/** Last remembered hub path, or bare `/tests`. */
export function readTestsHubHref(): string {
  try {
    const raw = getSessionStorage()?.getItem(TESTS_HUB_STORAGE_KEY);
    if (isSafeTestsHubPath(raw)) return raw;
  } catch {
    // ignore
  }
  return "/tests";
}

/**
 * Where Exit goes: server + first paint use `/tests`; after hydrate, the
 * stored hub path — unless the study plan sent the reader here, in which case
 * it is the plan.
 *
 * The `?from=` check comes first because it is the stronger claim. The stored
 * hub path answers "where was I browsing before this exam?", which is the
 * right question for someone who picked the paper off the shelf and the wrong
 * one for someone whose plan handed it to them: their list is the plan, and it
 * may be a shelf they have never opened. Both are remembered, so switching
 * between the two ways in never loses either.
 */
export function useTestsHubHref(): string {
  const planReturn = readPlanReturn(useSearchParams());
  const stored = useSyncExternalStore(
    () => () => {},
    readTestsHubHref,
    () => "/tests",
  );
  return planReturn ?? stored;
}
