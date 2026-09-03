"use client";

/**
 * Which language the career map's job answers are read in — device-local.
 *
 * The rest of the product is Uzbek and stays Uzbek. This one surface is
 * different: the reader is a student who is already spending an hour a day
 * inside English IELTS material, and the answers here name foreign
 * institutions, exams, job boards and salary bands whose English is the
 * original and whose Uzbek is the translation. Giving them the English is not
 * a localisation feature — it is the reading practice they came to the site
 * for, attached to the thing they actually care about.
 *
 * Stored, not per-modal state, so the choice survives closing one job and
 * opening the next, and follows the reader from the map's popup to a job's own
 * page. Same shape and reasoning as `intent.ts`, which see.
 */

import type { Lang } from "@/data/kasb/layout";

const STORAGE_KEY = "imora.kasb.lang";
const DEFAULT: Lang = "uz";

let rawCache: string | null | undefined;
let value: Lang = DEFAULT;
let memory: Lang | null = null;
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

export function getSnapshot(): Lang {
  if (memory) return memory;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return DEFAULT;
  }
  if (raw !== rawCache) {
    rawCache = raw;
    value = raw === "en" ? "en" : DEFAULT;
  }
  return value;
}

/** Uzbek on the server, always — the toggle is a client-only preference. */
export function getServerSnapshot(): Lang {
  return DEFAULT;
}

export function subscribe(onChange: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function setLang(lang: Lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
    rawCache = undefined;
    memory = null;
  } catch {
    memory = lang;
  }
  emit();
}
