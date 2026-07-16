"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  applyRating,
  wordKey,
  type VocabProgressEntry,
  type VocabRating,
} from "@/lib/vocab/srs";
import {
  mergeProgressMaps,
  readLocalProgress,
  upsertLocalEntry,
  writeLocalProgress,
  type VocabProgressMap,
} from "@/lib/vocab/storage";

/**
 * Load + update vocabulary SRS progress.
 * Signed-in: Firestore via /api/vocab/progress (merged with local).
 * Guest: localStorage only.
 */
export function useVocabProgress() {
  const { user, loading: authLoading } = useAuth();
  const [entries, setEntries] = useState<VocabProgressMap>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const local = readLocalProgress();

      if (!user) {
        if (!cancelled) {
          setEntries(local);
          setLoading(false);
        }
        return;
      }

      try {
        const res = await fetch("/api/vocab/progress");
        // 200 with { entries, degraded } or any failure → prefer local when empty remote
        const data = (await res.json().catch(() => ({}))) as {
          entries?: VocabProgressMap;
          degraded?: boolean;
        };
        const remote = data.entries ?? {};
        // When server is degraded/quota, keep local as source of truth (don't wipe it).
        const merged =
          data.degraded || !res.ok
            ? mergeProgressMaps(remote, local)
            : mergeProgressMaps(local, remote);
        writeLocalProgress(merged);
        if (!cancelled) setEntries(merged);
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
  }, [user, authLoading]);

  const rateWord = useCallback(
    async (deckId: string, word: string, rating: VocabRating) => {
      const key = wordKey(deckId, word);
      const prev = entries[key] ?? null;
      const next = applyRating(prev, rating);

      // Optimistic local write
      setEntries((cur) => {
        const map = { ...cur, [key]: next };
        writeLocalProgress(map);
        return map;
      });
      upsertLocalEntry(key, next);

      if (!user) return next;

      try {
        await fetch("/api/vocab/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deckId, word, rating }),
        });
      } catch {
        // local already saved
      }
      return next;
    },
    [entries, user],
  );

  return {
    entries,
    loading: authLoading || loading,
    rateWord,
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
