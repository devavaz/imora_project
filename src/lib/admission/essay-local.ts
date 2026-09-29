"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A string kept on the device, for the course's exercises: the paragraph a
 * student rewrote, the boxes they ticked. Nothing here is sent anywhere — an
 * exercise draft is a scratchpad, and the letter itself is what has an account
 * copy (`essay-store.ts`).
 *
 * `useSyncExternalStore`, not state-plus-effect: the server and the first client
 * pass both render the fallback, and the stored value adopts on hydration.
 */

const PREFIX = "imora.letter.v1.";
const EVENT = "imora:letter-local";

/* When storage is blocked (private mode) an exercise still has to accept
   typing, so writes also land here and reads fall back to it. */
const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(PREFIX + key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useStored(key: string, fallback = ""): [string, (next: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key) ?? fallback,
    () => fallback,
  );
  const set = useCallback(
    (next: string) => {
      if (next) memory.set(key, next);
      else memory.delete(key);
      try {
        if (next) window.localStorage.setItem(PREFIX + key, next);
        else window.localStorage.removeItem(PREFIX + key);
      } catch {
        /* private mode — the value lives for this page view only */
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [value, set];
}
