/**
 * Cleared lessons, kept in localStorage.
 *
 * Exposed as an external store (useSyncExternalStore) rather than state seeded
 * in an effect: the server snapshot is the empty path, the client snapshot is
 * whatever is stored, and React reconciles the two without a setState cascade
 * on mount. It also syncs across tabs for free.
 *
 * `getSnapshot` must return a stable reference while nothing has changed, so
 * the parsed array is cached against the raw string it came from.
 */
const KEY = "imora:general:grammar:v1";
const EMPTY: readonly string[] = Object.freeze([]);

let rawCache: string | null | undefined;
let value: readonly string[] = EMPTY;
/** Fallback when localStorage throws (private mode, blocked storage). */
let memory: readonly string[] | null = null;
const listeners = new Set<() => void>();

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

function emit() {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key === KEY) {
    rawCache = undefined;
    emit();
  }
}

export function subscribe(onChange: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function getSnapshot(): readonly string[] {
  if (memory) return memory;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== rawCache) {
    rawCache = raw;
    value = parse(raw);
  }
  return value;
}

export function getServerSnapshot(): readonly string[] {
  return EMPTY;
}

export function markCleared(id: string) {
  const current = getSnapshot();
  if (current.includes(id)) return;
  const next = [...current, id];
  try {
    localStorage.setItem(KEY, JSON.stringify({ done: next }));
    rawCache = undefined;
  } catch {
    memory = next;
  }
  emit();
}
