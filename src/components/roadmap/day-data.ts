"use client";

import { useEffect, useState } from "react";

/** The daily steps — every one fetches its day on open from `/api/roadmap/daily-<step>`. */
export type FetchedStep = "words" | "listening" | "reading" | "speaking" | "writing";

/**
 * One day's payload per step, kept for the life of the page.
 *
 * A step used to fetch on mount, so every open — the first and every one
 * after it — began on "Loading…". A day's content is fixed (`?day=` picks it
 * and nothing else does), so it is asked for once: ahead of the tap when the
 * card is about to be opened (`warmDayData`), and never again on reopening.
 * Failures are not kept; the next open tries again.
 */
const ready = new Map<string, unknown>();
const pending = new Map<string, Promise<unknown>>();

const urlOf = (step: FetchedStep, day: number) => `/api/roadmap/daily-${step}?day=${day}`;

function loadDayData<T>(step: FetchedStep, day: number): Promise<T> {
  const url = urlOf(step, day);
  if (ready.has(url)) return Promise.resolve(ready.get(url) as T);
  let request = pending.get(url);
  if (!request) {
    request = fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<unknown>) : Promise.reject(new Error(String(r.status)))))
      .then((body) => {
        ready.set(url, body);
        return body;
      })
      .finally(() => pending.delete(url));
    pending.set(url, request);
  }
  return request as Promise<T>;
}

/** Start the fetch before the step is opened. Safe to call as often as a pointer moves. */
export function warmDayData(step: FetchedStep, day: number) {
  loadDayData(step, day).catch(() => {});
}

/** The step's day: there at once when it was warmed or opened before, fetched otherwise. */
export function useDayData<T>(step: FetchedStep, day: number): { data: T | null; failed: boolean } {
  const url = urlOf(step, day);
  const [state, setState] = useState<{ url: string; data: T | null; failed: boolean }>(() => ({
    url,
    data: (ready.get(url) as T | undefined) ?? null,
    failed: false,
  }));

  // Start the new day from the cache or blank, never from the previous day's
  // state: steps remount per open today, but this hook must not rely on that
  // staying true. Reset during render (React's derived-state pattern), keyed
  // on the url the state was computed for.
  if (state.url !== url) {
    setState({ url, data: (ready.get(url) as T | undefined) ?? null, failed: false });
  }

  useEffect(() => {
    let cancelled = false;
    const forUrl = urlOf(step, day);
    loadDayData<T>(step, day)
      .then((d) => {
        if (!cancelled) setState((s) => (s.url === forUrl ? { ...s, data: d } : s));
      })
      .catch(() => {
        if (!cancelled) setState((s) => (s.url === forUrl ? { ...s, failed: true } : s));
      });
    return () => {
      cancelled = true;
    };
  }, [step, day]);

  return state.url === url ? { data: state.data, failed: state.failed } : { data: null, failed: false };
}
