"use client";

/**
 * A device-local set of finished lesson ids, as an external store.
 *
 * Every lesson surface needs one of these as the signed-out half of its
 * progress: the server map is the truth (and the thing XP is guarded by), but a
 * reader who has not signed in still has to be able to walk the path. Without
 * it a guest finishes lesson one and the road stays locked forever, because the
 * only record of their work is a request that returned 401.
 *
 * Exposed via `useSyncExternalStore` rather than state seeded in an effect: the
 * server snapshot is the empty set, the client snapshot is whatever is stored,
 * and React reconciles the two without a setState cascade on mount. It also
 * syncs across tabs for free.
 *
 * `getSnapshot` must return a stable reference while nothing has changed, so
 * the parsed array is cached against the raw string it came from.
 */

const EMPTY: readonly string[] = Object.freeze([]);

export interface DoneStore {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => readonly string[];
  getServerSnapshot: () => readonly string[];
  markDone: (id: string) => void;
}

function parse(raw: string | null): readonly string[] {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as { done?: unknown };
    if (!Array.isArray(parsed.done)) return EMPTY;
    return parsed.done.filter((id): id is string => typeof id === "string");
  } catch {
    return EMPTY;
  }
}

export function createDoneStore(storageKey: string): DoneStore {
  let rawCache: string | null | undefined;
  let value: readonly string[] = EMPTY;
  /** Fallback when localStorage throws (private mode, blocked storage). */
  let memory: readonly string[] | null = null;
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === storageKey) {
      rawCache = undefined;
      emit();
    }
  };

  const getSnapshot = (): readonly string[] => {
    if (memory) return memory;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(storageKey);
    } catch {
      return EMPTY;
    }
    if (raw !== rawCache) {
      rawCache = raw;
      value = parse(raw);
    }
    return value;
  };

  return {
    subscribe(onChange) {
      if (listeners.size === 0) window.addEventListener("storage", onStorage);
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
        if (listeners.size === 0) window.removeEventListener("storage", onStorage);
      };
    },
    getSnapshot,
    getServerSnapshot: () => EMPTY,
    markDone(id: string) {
      const current = getSnapshot();
      if (current.includes(id)) return;
      const next = [...current, id];
      try {
        localStorage.setItem(storageKey, JSON.stringify({ done: next }));
        rawCache = undefined;
        // Storage accepted the write, so it is the record again. Leaving
        // `memory` set would keep `getSnapshot` short-circuiting on the array
        // from the last failure — one full disk or one private-mode write
        // and every lesson finished afterwards stayed invisible to the rail
        // until a reload, with the road still locked.
        memory = null;
      } catch {
        memory = next;
      }
      emit();
    },
  };
}
