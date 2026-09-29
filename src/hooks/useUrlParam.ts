"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A piece of page state that lives in the address: `?filter=due`.
 *
 * The reason it exists is the trip out and back. A list with a filter on it,
 * a row that opens a page of its own, a back link — with the filter in
 * `useState` that round trip lands on the default every time, and the reader
 * has to find their place again. In the address it survives the trip, a reload
 * and a shared link.
 *
 * `useSyncExternalStore` rather than `useSearchParams`: the latter needs a
 * Suspense boundary on a statically rendered page, and this needs none. The
 * server snapshot is the fallback, so the first client pass matches the server's
 * markup and the real value arrives right after hydration.
 *
 * Writes use `replaceState`, not a navigation. Flipping a filter should not add
 * a history entry or re-run the server page. A value equal to the fallback is
 * removed from the address, so the default URL stays clean.
 *
 * The caller validates: this returns whatever string is in the address.
 */

const EVENT = "imora:url-param";

function subscribe(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export function useUrlParam(key: string, fallback: string): [string, (next: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.search).get(key) ?? fallback,
    () => fallback,
  );

  const set = useCallback(
    (next: string) => {
      const url = new URL(window.location.href);
      if (next === fallback || next === "") url.searchParams.delete(key);
      else url.searchParams.set(key, next);
      window.history.replaceState(window.history.state, "", url);
      window.dispatchEvent(new Event(EVENT));
    },
    [key, fallback],
  );

  return [value, set];
}
