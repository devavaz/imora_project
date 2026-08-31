"use client";

import { useSyncExternalStore } from "react";

// Generic "what has this user completed" store, shared by drills, full tests
// and podcast episodes. Two layers:
//   1. localStorage — instant, optimistic, per-device (survives reloads).
//   2. server reconcile — a TTL-guarded fetch that merges the account's list in
//      so completion shows across devices, without reading on every navigation.
// SSR-safe via useSyncExternalStore's server snapshot (always the empty set).
//
// Drills and tests are *derived* server-side — `writePracticeSession` folds the
// aggregate out of the session the runner posts anyway — so for those the
// endpoint is read-only and the local mark is pure optimism. A store with a
// `markEndpoint` owns the write instead (podcast episodes: dictation records a
// session every few sentences, so completion cannot be inferred from one), and
// that makes the reconcile two-way: `sync` pushes back the ids this device
// marked while the server was out of reach, which is also what carries marks
// made before the endpoint existed.

export interface CompletionStoreConfig {
  /** localStorage key holding the JSON string[] of completed ids. */
  storageKey: string;
  /** Window event name used to notify subscribers on change. */
  event: string;
  /** localStorage key holding the epoch-ms of the last server reconcile. */
  syncKey: string;
  /** GET endpoint returning `{ [field]: string[] }`. Prefer `/api/completion`
   *  — the three lists share one round trip; dedicated routes stay for older
   *  clients. */
  endpoint: string;
  /** Field on the endpoint's JSON response holding the id array. */
  responseField: string;
  /**
   * POST endpoint that records a mark on the account, taking `{ ids }`. Set it
   * only where the server cannot derive completion from a practice session; a
   * store without it never writes, and a stray local mark can never invent
   * practice history the learner did not do.
   */
  markEndpoint?: string;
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

export type CompletionBatch = {
  ids: string[];
  keys: string[];
  episodeIds: string[];
  uid: string | null;
};

function asStrings(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
}

/** Shape of `GET /api/completion`. Exported so a test can pin the parser. */
export function parseCompletionReply(data: unknown): CompletionBatch | null {
  if (!data || typeof data !== "object") return null;
  const body = data as Record<string, unknown>;
  return {
    ids: asStrings(body.ids),
    keys: asStrings(body.keys),
    episodeIds: asStrings(body.episodeIds),
    uid: typeof body.uid === "string" ? body.uid : null,
  };
}

let batchInflight: Promise<CompletionBatch | null> | null = null;
let lastBatch: CompletionBatch | null = null;
let batchAt = 0;

/**
 * One GET `/api/completion` shared by drills, tests, and podcasts. A hub
 * visit that mounts two lists (or a later screen within the TTL) reuses the
 * in-flight body instead of opening three Neon reads.
 */
function fetchCompletionBatch(force: boolean, ttlMs: number): Promise<CompletionBatch | null> {
  if (batchInflight) return batchInflight;
  if (!force && lastBatch && Date.now() - batchAt < ttlMs) {
    return Promise.resolve(lastBatch);
  }

  batchInflight = fetch("/api/completion", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("completion"))))
    .then((data) => {
      const parsed = parseCompletionReply(data);
      if (!parsed) return Promise.reject(new Error("completion"));
      lastBatch = parsed;
      batchAt = Date.now();
      return lastBatch;
    })
    .finally(() => {
      batchInflight = null;
    });

  return batchInflight;
}

export function createCompletionStore(config: CompletionStoreConfig): CompletionStore {
  const { storageKey, event, syncKey, endpoint, responseField, markEndpoint } = config;
  const ttlMs = config.ttlMs ?? DEFAULT_TTL_MS;
  // Which account the local set belongs to. One browser, one key, several
  // people — without this the marks of whoever signed in first stay on screen
  // for whoever signs in next, and a store that pushes would write them to the
  // second account. The endpoints name the account they answered for.
  const ownerKey = `${storageKey}_uid`;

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

  function readOwner(): string | null {
    try {
      return localStorage.getItem(ownerKey);
    } catch {
      return null;
    }
  }

  /**
   * Point the local set at the account the server just named.
   *
   * A *different* account starts clean — its own ids arrive in the same reply,
   * and nothing local is pushed, because those marks are not this person's. An
   * account arriving where there was none is the signed-out reader signing in:
   * the set is theirs and is kept, and the push below carries it up. That is
   * the same adoption rule the todo list follows for a device-local list.
   */
  function claim(uid: string) {
    if (readOwner() === uid) return;
    try {
      if (readOwner() !== null) write(new Set());
      localStorage.setItem(ownerKey, uid);
    } catch {
      /* ignore storage errors — the merge below still runs */
    }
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
    push([id]);
  }

  // Tell the account about ids it may not have. Fire-and-forget by the same
  // contract as recording a session: it runs after the finish screen is up, and
  // a failed write must never take that back — the local mark stands, and the
  // next `sync` pushes it again.
  function push(ids: string[]) {
    if (!markEndpoint || ids.length === 0) return;
    if (typeof window === "undefined") return;
    void fetch(markEndpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).catch(() => {});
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

    inflight = (
      endpoint === "/api/completion"
        ? fetchCompletionBatch(force, ttlMs).then((batch) => {
            if (!batch) return;
            const raw = batch[responseField as keyof CompletionBatch];
            const list = Array.isArray(raw) ? raw : [];
            if (typeof batch.uid === "string") claim(batch.uid);
            const known = new Set(list);
            push([...read()].filter((id) => !known.has(id)));
            hydrate(list);
          })
        : fetch(endpoint, { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).then((data) => {
            const ids = data?.[responseField];
            if (Array.isArray(ids)) {
              if (typeof data?.uid === "string") claim(data.uid);
              const known = new Set(ids.filter((v: unknown) => typeof v === "string"));
              push([...read()].filter((id) => !known.has(id)));
              hydrate(ids);
            }
          })
    )
      .then(() => {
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
