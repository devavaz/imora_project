"use client";

/**
 * Which majors this device has opened — device-local, like the news read state
 * and for the same reason.
 *
 * Nothing here gates access, so a server round trip would buy nothing and
 * re-exploring the map on a second phone costs nothing either. What it buys is
 * the counter in the header: a seventeen-year-old can name about twelve majors,
 * the board is eighty-five plates, and "12 / 85 opened" turns a reference
 * table into something worth sweeping. That is the whole feature.
 *
 * Ids, not a count, and not a timestamp: the count has to survive the corpus
 * growing (a new major must not silently mark itself read), and two majors
 * opened in the same second would race a timestamp. Same rule the news feed
 * settled on.
 *
 * The snapshot must be **referentially stable** between writes or
 * `useSyncExternalStore` re-renders forever — hence the parsed cache keyed on
 * the raw string, and the frozen `EMPTY` for every failure path.
 */

const STORAGE_KEY = "imora.majors.seen";
const EMPTY: readonly string[] = Object.freeze([]);

let rawCache: string | null | undefined;
let value: readonly string[] = EMPTY;
/* Private windows and blocked site data throw on read *and* write; the map
 * still has to work, so the session keeps its own list in memory instead. */
let memory: readonly string[] | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key === STORAGE_KEY) {
    rawCache = undefined;
    emit();
  }
}

function parse(raw: string | null): readonly string[] {
  if (!raw) return EMPTY;
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return EMPTY;
    const ids = list.filter((v): v is string => typeof v === "string");
    return ids.length ? Object.freeze(ids) : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function getSnapshot(): readonly string[] {
  if (memory) return memory;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== rawCache) {
    rawCache = raw;
    value = parse(raw);
  }
  return value;
}

/** Nothing is read on the server: the counter fills in after hydration. */
export function getServerSnapshot(): readonly string[] {
  return EMPTY;
}

export function subscribe(onChange: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function markSeen(id: string) {
  const current = getSnapshot();
  if (current.includes(id)) return;
  const next = Object.freeze([...current, id]);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    rawCache = undefined;
    memory = null;
  } catch {
    memory = next;
  }
  emit();
}

export function clearSeen() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    rawCache = undefined;
    memory = null;
  } catch {
    memory = EMPTY;
  }
  emit();
}
