"use client";

/**
 * Which language the career map's and the majors board's answers are read in —
 * device-local.
 *
 * **The product is English, and Uzbek is opt-in.** This comment used to assert
 * the reverse ("the rest of the product is Uzbek and stays Uzbek") and the
 * shipped app had never matched it: 24 of 361 component files carry any Uzbek
 * at all, and `/home` — the screen almost every session starts on — is English
 * top to bottom. A stated policy that the code contradicts is worse than no
 * policy, because the next person writes a screen to match the comment.
 *
 * So the rule, plainly: pages are authored in English. The two corpora that
 * carry a *researched* second language — the job answers here and the majors
 * board — offer this toggle, and nothing else does. Uzbek is not a fallback
 * those two degrade into; it is a reading the reader asks for.
 *
 * English is the default for the reason the toggle exists at all: this reader
 * is a student already spending an hour a day inside English IELTS material,
 * and these answers name foreign institutions, exams, job boards and salary
 * bands whose English is the original and whose Uzbek is the translation.
 * Serving the English first is not a localisation decision — it is the reading
 * practice they came for, attached to the thing they actually care about.
 * All 887 jobs are researched in both languages; `say()` still falls back to
 * Uzbek per answer, so a job added later reads correctly under either setting
 * before the pipeline reaches it.
 *
 * Stored, not per-modal state, so the choice survives closing one job and
 * opening the next, and follows the reader from the map's popup to a job's own
 * page. Same shape and reasoning as `intent.ts`, which see.
 */

import type { Lang } from "@/data/kasb/layout";

const STORAGE_KEY = "imora.kasb.lang";
const DEFAULT: Lang = "en";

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
    // Both languages are matched explicitly rather than one being "anything
    // that is not the other". While the default was Uzbek, `raw === "en" ? …`
    // read correctly by luck: every non-"en" value, a stored "uz" included,
    // fell through to a default that happened to be "uz". Now that the default
    // is English that same line would hand an English reading to the one
    // reader who had actively asked for Uzbek — the toggle would appear to do
    // nothing. A stored value the app does not recognise is still the default.
    value = raw === "en" || raw === "uz" ? raw : DEFAULT;
  }
  return value;
}

/**
 * The default on the server, always — the toggle is a client-only preference
 * and the server has no way to know it. First paint is therefore English and a
 * reader who chose Uzbek sees it swap on hydration, which is the same trade
 * `intent.ts` makes and the reason this is stored per device rather than per
 * account.
 */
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
