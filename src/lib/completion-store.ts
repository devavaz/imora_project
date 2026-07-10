"use client";

import { useSyncExternalStore } from "react";

// Generic "what has this user completed" store, shared by drills and full tests
// (and reusable for anything else). Two layers:
//   1. localStorage — instant, optimistic, per-device (survives reloads).
//   2. server reconcile — a TTL-guarded fetch that merges the account's list in
//      so completion shows across devices, without reading on every navigation.
// SSR-safe via useSyncExternalStore's server snapshot (always the empty set).

export interface CompletionStoreConfig {
  /** localStorage key holding the JSON string[] of completed ids. */
  storageKey: string;
  /** Window event name used to notify subscribers on change. */
  event: string;
  /** localStorage key holding the epoch-ms of the last server reconcile. */
  syncKey: string;
  /** GET endpoint returning `{ [field]: string[] }`. */
  endpoint: string;
  /** Field on the endpoint's JSON response holding the id array. */
  responseField: string;
  /** Min gap between server reconciles per device. Default 10 min. */
  ttlMs?: number;
}

export interface CompletionStore {
  markDone(id: string): void;
  hydrate(ids: string[]): void;
  sync(force?: boolean): Promise<void>;
  useCompleted(): Set<string>;
}

const DEFAULT_TTL_MS = 10 * 60_000;

export function createCompletionStore(config: CompletionStoreConfig): CompletionStore {
  const { storageKey, event, syncKey, endpoint, responseField } = config;
  const ttlMs = config.ttlMs ?? DEFAULT_TTL_MS;

  // Stable empty set for the server snapshot — useSyncExternalStore needs a
  // referentially stable value, and the server has no localStorage anyway.
  const EMPTY: Set<string> = new Set();

  // getSnapshot must return the same reference until the data changes, or React
  // re-renders in a loop. Invalidated to null whenever we write.
  let cache: Set<string> | null = null;
  // Collapses concurrent syncs (e.g. two components mounting) into one request.
  let inflight: Promise<void> | null = null;

  function read(): Set<string> {
    try {
      const raw = localStorage.getItem(storageKey);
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
    window.addEventListener(event, handler);
    // Cross-tab updates arrive as native storage events.
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener(event, handler);
      window.removeEventListener("storage", handler);
    };
  }

  function write(set: Set<string>) {
    localStorage.setItem(storageKey, JSON.stringify([...set]));
    window.dispatchEvent(new CustomEvent(event));
  }

  function markDone(id: string) {
    if (!id) return;
    const set = read();
    if (set.has(id)) return;
    set.add(id);
    write(set);
  }

  // Merge server ids into the local set. No-op (no event) when nothing is new,
  // so it never triggers a render loop.
  function hydrate(ids: string[]) {
    if (!Array.isArray(ids) || ids.length === 0) return;
    const set = read();
    let changed = false;
    for (const id of ids) {
      if (typeof id === "string" && id && !set.has(id)) {
        set.add(id);
        changed = true;
      }
    }
    if (changed) write(set);
  }

  // Reconcile with the account, at most once per TTL window per device. `force`
  // bypasses the TTL (e.g. right after login, when the account may differ).
  function sync(force = false): Promise<void> {
    if (typeof window === "undefined") return Promise.resolve();
    if (inflight) return inflight;

    if (!force) {
      try {
        const last = Number(localStorage.getItem(syncKey) ?? 0);
        if (Date.now() - last < ttlMs) return Promise.resolve();
      } catch {
        /* ignore storage errors, fall through to fetch */
      }
    }

    inflight = fetch(endpoint, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const ids = data?.[responseField];
        if (Array.isArray(ids)) hydrate(ids);
        try {
          localStorage.setItem(syncKey, String(Date.now()));
        } catch {
          /* ignore */
        }
      })
      .catch(() => {})
      .finally(() => {
        inflight = null;
      });

    return inflight;
  }

  function useCompleted(): Set<string> {
    return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
  }

  return { markDone, hydrate, sync, useCompleted };
}
