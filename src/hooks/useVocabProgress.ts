"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  applyRating,
  wordKey,
  type VocabProgressEntry,
  type VocabRating,
} from "@/lib/vocab/srs";
import {
  clearDirty,
  markDirty,
  mergeProgressMaps,
  readDirtyEntries,
  readDirtyKeys,
  readLocalProgress,
  upsertLocalEntry,
  writeLocalProgress,
  type VocabProgressMap,
} from "@/lib/vocab/storage";

/** Flush after this many local ratings (or sooner via timer / leave page). */
const BATCH_SIZE = 8;
/** Debounce idle after last rating before auto-flush. */
const DEBOUNCE_MS = 2_500;

/**
 * Load + update vocabulary SRS progress (cost-efficient).
 *
 * - Every rating: localStorage only (instant, free).
 * - Server: batched POST of dirty entries → 1 Firestore read+write per flush
 *   (not per card). Flushes on: batch size, debounce, tab hide, unmount.
 * - Guest: local only.
 */
export function useVocabProgress() {
  const { user, loading: authLoading } = useAuth();
  const [entries, setEntries] = useState<VocabProgressMap>({});
  const [loading, setLoading] = useState(true);
  const userRef = useRef(user);
  userRef.current = user;
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushing = useRef(false);
  const dirtyCount = useRef(0);

  const flushProgress = useCallback(async (): Promise<boolean> => {
    const u = userRef.current;
    if (!u) return true;

    const dirty = readDirtyEntries();
    const keys = Object.keys(dirty);
    if (keys.length === 0) return true;
    if (flushing.current) return false;

    flushing.current = true;
    try {
      const res = await fetch("/api/vocab/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: dirty }),
        // Survive tab close when possible
        keepalive: true,
      });
      if (res.ok) {
        clearDirty(keys);
        dirtyCount.current = Math.max(0, readDirtyKeys().length);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      flushing.current = false;
    }
  }, []);

  const scheduleFlush = useCallback(
    (force = false) => {
      if (!userRef.current) return;

      if (force || dirtyCount.current >= BATCH_SIZE) {
        if (flushTimer.current) {
          clearTimeout(flushTimer.current);
          flushTimer.current = null;
        }
        void flushProgress();
        return;
      }

      if (flushTimer.current) clearTimeout(flushTimer.current);
      flushTimer.current = setTimeout(() => {
        flushTimer.current = null;
        void flushProgress();
      }, DEBOUNCE_MS);
    },
    [flushProgress],
  );

  // Load + flush any leftover dirty from previous session
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const local = readLocalProgress();
      dirtyCount.current = readDirtyKeys().length;

      if (!user) {
        if (!cancelled) {
          setEntries(local);
          setLoading(false);
        }
        return;
      }

      try {
        const res = await fetch("/api/vocab/progress");
        const data = (await res.json().catch(() => ({}))) as {
          entries?: VocabProgressMap;
          degraded?: boolean;
        };
        const remote = data.entries ?? {};
        // Local wins when degraded, or for dirty keys still pending sync
        const merged =
          data.degraded || !res.ok
            ? mergeProgressMaps(remote, local)
            : mergeProgressMaps(local, remote);
        // Re-apply dirty local over remote so unsynced ratings aren't lost
        const dirtyMap = readDirtyEntries();
        const withDirty = mergeProgressMaps(merged, dirtyMap);
        writeLocalProgress(withDirty);
        if (!cancelled) setEntries(withDirty);
        // Push pending ratings from last session
        if (readDirtyKeys().length > 0) void flushProgress();
      } catch {
        if (!cancelled) setEntries(local);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (!authLoading) void load();
    return () => {
      cancelled = true;
    };
  }, [user, authLoading, flushProgress]);

  // Flush on tab hide / page leave
  useEffect(() => {
    if (!user) return;

    const onHide = () => {
      if (document.visibilityState === "hidden") void flushProgress();
    };
    const onPageHide = () => {
      void flushProgress();
    };

    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      if (flushTimer.current) clearTimeout(flushTimer.current);
      void flushProgress();
    };
  }, [user, flushProgress]);

  const rateWord = useCallback(
    (deckId: string, word: string, rating: VocabRating) => {
      const key = wordKey(deckId, word);
      const prev = entries[key] ?? null;
      const next = applyRating(prev, rating);

      setEntries((cur) => {
        const map = { ...cur, [key]: next };
        writeLocalProgress(map);
        return map;
      });
      upsertLocalEntry(key, next);
      markDirty(key);
      dirtyCount.current = readDirtyKeys().length;

      // Guests: never hit the network
      if (userRef.current) scheduleFlush(false);

      return next;
    },
    [entries, scheduleFlush],
  );

  return {
    entries,
    loading: authLoading || loading,
    rateWord,
    /** Call when a review session ends (completion modal / leave deck). */
    flushProgress,
    getEntry: (deckId: string, word: string): VocabProgressEntry | undefined =>
      entries[wordKey(deckId, word)],
  };
}

export function speakWord(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB";
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}
