/**
 * Client-side progress cache: localStorage for guests + offline resilience.
 * Dirty keys track entries not yet flushed to the server (batch sync).
 */

import {
  migrateProgressKeys,
  type VocabProgressEntry,
  type VocabProgressMap,
} from "./srs";

const LS_KEY = "imora:vocab_progress_v1";
const DIRTY_KEY = "imora:vocab_progress_dirty_v1";

export type { VocabProgressMap };

export function readLocalProgress(): VocabProgressMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    // Collapse any legacy `deckId:word` keys left by an earlier version.
    return migrateProgressKeys(parsed as VocabProgressMap);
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

/** Keys awaiting server sync. */
export function readDirtyKeys(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DIRTY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

export function writeDirtyKeys(keys: string[]): void {
  if (typeof window === "undefined") return;
  try {
    if (keys.length === 0) localStorage.removeItem(DIRTY_KEY);
    else localStorage.setItem(DIRTY_KEY, JSON.stringify([...new Set(keys)]));
  } catch {
    // ignore
  }
}

export function markDirty(key: string): void {
  const keys = readDirtyKeys();
  if (!keys.includes(key)) {
    keys.push(key);
    writeDirtyKeys(keys);
  }
}

export function clearDirty(keys: string[]): void {
  if (keys.length === 0) return;
  const drop = new Set(keys);
  writeDirtyKeys(readDirtyKeys().filter((k) => !drop.has(k)));
}

/** Slice of local map for keys still dirty (for batch POST). */
export function readDirtyEntries(): VocabProgressMap {
  const all = readLocalProgress();
  const dirty = readDirtyKeys();
  const out: VocabProgressMap = {};
  for (const k of dirty) {
    if (all[k]) out[k] = all[k];
  }
  return out;
}
