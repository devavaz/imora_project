"use client";

/**
 * What a reader thinks of each job — the device-local half, as an external
 * store.
 *
 * One tap on the panel ("Qiziq" / "Maqsadim" / "Mos emas") is the whole
 * personalisation signal for the career map, so it has to work signed out, the
 * way the admission intake does. Shape and reasoning follow
 * `lib/lessons/local-done`: the server snapshot is empty, the client snapshot
 * is whatever is stored, and `getSnapshot` hands back the same object while
 * nothing changed so `useSyncExternalStore` stays quiet.
 *
 * The account is now the truth — `hooks/useKasbIntent` reconciles this store
 * with `profiles.kasbIntent` and is what components should use. This stays the
 * instant half: a tap writes here first and reaches the network afterwards, so
 * the mark never waits on a round trip and a signed-out reader still gets one.
 *
 * The value shape and its sanitiser live in `intent-core.ts`, which is pure —
 * the profile route validates a posted map with the same code that parses one
 * out of localStorage here.
 */

import {
  EMPTY_INTENTS,
  sanitizeIntentMap,
  type Intent,
  type IntentMap,
} from "./intent-core";

export type { Intent, IntentMap } from "./intent-core";

const STORAGE_KEY = "imora.kasb.intent";
/**
 * Which account the stored marks belong to, so a shared device cannot hand one
 * reader's shortlist to the next. Absent means a guest made them, which is the
 * case worth keeping — those marks are merged into whichever account signs in.
 */
const OWNER_KEY = "imora.kasb.intent.owner";

let rawCache: string | null | undefined;
let value: IntentMap = EMPTY_INTENTS;
let memory: IntentMap | null = null;
const listeners = new Set<() => void>();

function parse(raw: string | null): IntentMap {
  if (!raw) return EMPTY_INTENTS;
  try {
    return sanitizeIntentMap(JSON.parse(raw) as unknown);
  } catch {
    return EMPTY_INTENTS;
  }
}

function emit() {
  for (const l of listeners) l();
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key === STORAGE_KEY) {
    rawCache = undefined;
    emit();
  }
}

export function getSnapshot(): IntentMap {
  if (memory) return memory;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY_INTENTS;
  }
  if (raw !== rawCache) {
    rawCache = raw;
    value = parse(raw);
  }
  return value;
}

export function getServerSnapshot(): IntentMap {
  return EMPTY_INTENTS;
}

export function subscribe(onChange: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/** The one write path. `memory` is the fallback when storage refuses. */
function commit(next: IntentMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    rawCache = undefined;
    memory = null;
  } catch {
    memory = next;
  }
  emit();
}

/** Tapping the active choice again clears it. */
export function setIntent(id: string, intent: Intent | null) {
  const current = getSnapshot();
  const next: Record<string, Intent> = { ...current };
  if (intent) next[id] = intent;
  else delete next[id];
  commit(sanitizeIntentMap(next));
}

/**
 * Adopt a whole map — what reconciliation writes when the account's copy and
 * this device's are folded together. Not a user action, so it is deliberately
 * separate from `setIntent`.
 */
export function writeAll(next: IntentMap) {
  commit(sanitizeIntentMap(next));
}

/** The uid the stored marks were last reconciled against; null for a guest. */
export function getOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

export function setOwner(uid: string | null) {
  try {
    if (uid) localStorage.setItem(OWNER_KEY, uid);
    else localStorage.removeItem(OWNER_KEY);
  } catch {
    /* storage refused; the marks are memory-only this session anyway */
  }
}
