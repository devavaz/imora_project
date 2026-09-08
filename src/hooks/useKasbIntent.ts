"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import * as store from "@/lib/kasb/intent";
import {
  mergeIntents,
  sameIntents,
  sanitizeIntentMap,
  type Intent,
  type IntentMap,
} from "@/lib/kasb/intent-core";

const subscribeNever = () => () => {};

/**
 * How long a burst of taps is allowed to settle before it reaches the network.
 *
 * `PATCH /api/profile` is rate-limited to 20 a minute, and marking a row of
 * plates is exactly the burst that would spend that budget on intermediate
 * states nobody will ever read. The last map in a burst is the only one worth
 * sending.
 */
const SYNC_DELAY_MS = 800;

/**
 * The career map's marks, resolved from the two places they can live.
 *
 * `/kasb` is public and statically generated, so a guest must be able to mark a
 * plate — their copy is localStorage, and that stays the instant half for
 * everyone. A signed-in reader gets the same marks mirrored onto their profile,
 * so a shortlist built on a phone is there on a laptop.
 *
 * Reconciliation is a **merge**, not the intake's adopt-one-or-push-the-other:
 * an intake is a single answer that one side has and the other does not, while
 * this is a growing set that both sides can add to independently. Local wins a
 * per-job disagreement (`mergeIntents` says why).
 *
 * Writes are debounced and flushed on the way out of the page, so a tap made a
 * moment before navigating still lands.
 */
export function useKasbIntent() {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const queryClient = useQueryClient();

  const intents = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );

  // False during SSR and the hydration render, true after — so we never judge
  // "has no marks" off the server snapshot.
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  const pendingRef = useRef<IntentMap | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The uid this device has already folded together, so it happens once. */
  const reconciledRef = useRef<string | null>(null);

  const send = useCallback(
    (next: IntentMap, keepalive: boolean) => {
      queryClient.setQueryData<Record<string, unknown> | null>(["profile"], (old) =>
        old ? { ...old, kasbIntent: next } : old,
      );
      try {
        void fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          keepalive,
          body: JSON.stringify({ kasbIntent: next }),
        }).catch(() => {
          /* fire-and-forget: localStorage already holds the mark, and a failed
             write must never take the tap back off the screen */
        });
      } catch {
        /* same */
      }
    },
    [queryClient],
  );

  const flush = useCallback(
    (keepalive: boolean) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const next = pendingRef.current;
      pendingRef.current = null;
      if (next) send(next, keepalive);
    },
    [send],
  );

  const schedule = useCallback(
    (next: IntentMap) => {
      pendingRef.current = next;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        flush(false);
      }, SYNC_DELAY_MS);
    },
    [flush],
  );

  // A pending write must survive leaving the page. `pagehide` is the event that
  // actually fires on a mobile browser being backgrounded; `keepalive` is what
  // lets the request outlive the document. Unmount flushes too, since a soft
  // navigation off /kasb fires neither.
  useEffect(() => {
    const onHide = () => flush(true);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      flush(true);
    };
  }, [flush]);

  // Fold the account's marks together with this device's, once both settle.
  useEffect(() => {
    if (!hydrated || !user || profile === undefined) return;
    if (reconciledRef.current === user.uid) return;
    reconciledRef.current = user.uid;

    const remote = sanitizeIntentMap((profile as Record<string, unknown> | null)?.kasbIntent);

    // Whose marks are sitting on this device? A guest's (no owner stamped) are
    // the reader's own, made before they signed in, and are worth merging up —
    // that is the whole point of letting a signed-out visitor mark a plate. But
    // marks stamped with a *different* uid belong to whoever used this browser
    // last, and folding those into this account would hand one person's
    // shortlist to another on a shared phone. Those are dropped for the
    // account's own copy.
    const owner = store.getOwner();
    const merged =
      owner && owner !== user.uid ? remote : mergeIntents(remote, intents);

    if (!sameIntents(merged, intents)) store.writeAll(merged);
    if (!sameIntents(merged, remote)) schedule(merged);
    store.setOwner(user.uid);
    // `intents` is read, not tracked: re-running this on every tap would fight
    // the local-wins merge with a profile copy that is one debounce stale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, user, profile, schedule]);

  const setIntent = useCallback(
    (id: string, next: Intent | null) => {
      store.setIntent(id, next);
      if (user) schedule(store.getSnapshot());
    },
    [user, schedule],
  );

  return { intents, setIntent };
}
