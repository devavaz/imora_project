"use client";

import { useEffect, useState } from "react";

import type { MajorDetail, MajorDetailResponse } from "@/lib/majors/detail-wire";

/**
 * A major's researched half, fetched when the plate is opened.
 *
 * The panel is a client component and the research is content, so it arrives
 * as JSON from `/api/majors/detail` rather than as an import — content/README
 * rule 2. It is fetched on open rather than handed down from the page because
 * `/majors` is one static document holding all 85 plates: resolving it on the
 * server would ship every researched answer to a reader who opens one.
 *
 * ## Three states, and "researched but empty" is one of them
 *
 * `loading` while the request is out, `detail` once it lands, and `null` for a
 * major research has not reached — which is most of the map today and is a
 * real answer the panel prints, not a failure. A fetch that *fails* resolves to
 * the same `null`: the section it feeds already says "this fills in from
 * research", which is the honest thing to show either way, and an error card on
 * a section that is empty for most plates would read as a broken page.
 *
 * The cache is module-level and unbounded on purpose — there are 85 possible
 * entries and a reader who opened all of them holds a few hundred kilobytes.
 * Without it, closing and reopening the same plate refetches, and the panel is
 * remounted by its `key` on every open.
 */
const CACHE = new Map<string, MajorDetail | null>();

/** What is known about one major synchronously, before any request goes out. */
type Resolved = { id: string; detail: MajorDetail | null; loading: boolean };

function fromCache(id: string): Resolved {
  return CACHE.has(id)
    ? { id, detail: CACHE.get(id) ?? null, loading: false }
    : { id, detail: null, loading: true };
}

export function useMajorDetail(
  id: string,
  enabled: boolean = true,
): { detail: MajorDetail | null; loading: boolean } {
  const [state, setState] = useState<Resolved>(() => fromCache(id));

  /* Adjusted during render, not in an effect. A lazy `useState` initialiser
     runs on mount only, so a *changed* `id` used to be corrected from inside
     the effect — which renders once with the previous plate's answer and then
     again to replace it. On a cached plate that is a visible flash of the wrong
     major's text, and it is what `react-hooks/set-state-in-effect` is pointing
     at. Whether a plate is cached is known synchronously, so it belongs here.
     `state` carries the id it describes, which is also what makes a late
     response for a plate the reader has already left harmless. */
  const current = state.id === id ? state : fromCache(id);
  if (state.id !== id) setState(current);

  useEffect(() => {
    if (!enabled) return;
    if (CACHE.has(id)) return; // resolved during render — nothing to fetch

    /* Aborted on unmount: a reader flicking through plates starts a request
       per plate, and without this the last one to land wins rather than the
       one they are looking at. */
    const ac = new AbortController();
    fetch(`/api/majors/detail?id=${encodeURIComponent(id)}`, { signal: ac.signal })
      .then((res) => (res.ok ? (res.json() as Promise<MajorDetailResponse>) : { detail: null }))
      .then((body) => {
        CACHE.set(id, body.detail ?? null);
        setState({ id, detail: body.detail ?? null, loading: false });
      })
      .catch((err) => {
        if ((err as Error)?.name === "AbortError") return;
        setState({ id, detail: null, loading: false });
      });

    return () => ac.abort();
  }, [id, enabled]);

  // Never reveal an entry cached while the same browser session had access
  // after that access disappears. The server is authoritative too, but this
  // keeps the UI gate honest without requiring a reload on sign-out.
  return {
    detail: enabled ? current.detail : null,
    loading: enabled && current.loading,
  };
}
