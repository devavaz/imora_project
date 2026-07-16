/**
 * Client-side progress cache: localStorage for guests + offline resilience.
 * Server is source of truth when signed in.
 */

import type { VocabProgressEntry } from "./srs";

const LS_KEY = "get9:vocab_progress_v1";

export type VocabProgressMap = Record<string, VocabProgressEntry>;

export function readLocalProgress(): VocabProgressMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as VocabProgressMap;
  } catch {
    return {};
  }
}

export function writeLocalProgress(map: VocabProgressMap): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(map));
  } catch {
    // quota / private mode — ignore
  }
}

export function upsertLocalEntry(key: string, entry: VocabProgressEntry): VocabProgressMap {
  const map = readLocalProgress();
  map[key] = entry;
  writeLocalProgress(map);
  return map;
}

export function mergeProgressMaps(
  base: VocabProgressMap,
  overlay: VocabProgressMap,
): VocabProgressMap {
  const out: VocabProgressMap = { ...base };
  for (const [k, v] of Object.entries(overlay)) {
    const cur = out[k];
    if (!cur || (v.updatedAt ?? 0) >= (cur.updatedAt ?? 0)) {
      out[k] = v;
    }
  }
  return out;
}
