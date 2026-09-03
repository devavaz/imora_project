"use client";

/**
 * What a reader thinks of each job — device-local, as an external store.
 *
 * One tap on the panel ("Qiziq" / "Maqsadim" / "Mos emas") is the whole
 * personalisation signal for the career map, so it has to work signed out, the
 * way the admission intake does. Shape and reasoning follow
 * `lib/lessons/local-done`: the server snapshot is empty, the client snapshot
 * is whatever is stored, and `getSnapshot` hands back the same object while
 * nothing changed so `useSyncExternalStore` stays quiet.
 *
 * Nothing here reaches the profile yet. When it does, this stays as the
 * instant local half and the server copy becomes the truth.
 */

export type Intent = "interested" | "goal" | "no";

export type IntentMap = Readonly<Record<string, Intent>>;

const STORAGE_KEY = "imora.kasb.intent";
const EMPTY: IntentMap = Object.freeze({});
const VALID = new Set<string>(["interested", "goal", "no"]);

let rawCache: string | null | undefined;
let value: IntentMap = EMPTY;
let memory: IntentMap | null = null;
const listeners = new Set<() => void>();

function parse(raw: string | null): IntentMap {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return EMPTY;
    const out: Record<string, Intent> = {};
    for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string" && VALID.has(v)) out[id] = v as Intent;
    }
    return out;
  } catch {
    return EMPTY;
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
    return EMPTY;
  }
  if (raw !== rawCache) {
    rawCache = raw;
    value = parse(raw);
  }
  return value;
}

export function getServerSnapshot(): IntentMap {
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

/** Tapping the active choice again clears it. */
export function setIntent(id: string, intent: Intent | null) {
  const current = getSnapshot();
  const next: Record<string, Intent> = { ...current };
  if (intent) next[id] = intent;
  else delete next[id];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    rawCache = undefined;
    memory = null;
  } catch {
    memory = next;
  }
  emit();
}
