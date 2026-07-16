"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "@/lib/toast";
import {
  normalizeWordKey,
  readLocalSaved,
  removeLocalSaved,
  savedToFlashcard,
  upsertLocalSaved,
  writeLocalSaved,
  type SavedWord,
} from "@/lib/vocab/saved";
import type { SavedFlashcard } from "@/lib/vocab/saved";

export type SaveWordInput = Omit<SavedWord, "savedAt"> & { savedAt?: number };

/**
 * Personal "My words" list — Firestore when signed in, localStorage for guests.
 */
export function useSavedWords() {
  const { user, loading: authLoading } = useAuth();
  const [words, setWords] = useState<SavedWord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const local = readLocalSaved();

      if (!user) {
        if (!cancelled) {
          setWords(local);
          setLoading(false);
        }
        return;
      }

      try {
        const res = await fetch("/api/vocab/saved");
        if (!res.ok) throw new Error("fail");
        const data = (await res.json()) as { words?: SavedWord[] };
        const remote = data.words ?? [];
        // Prefer remote; keep any local-only that remote doesn't have (merge by key)
        const map = new Map<string, SavedWord>();
        for (const w of remote) map.set(normalizeWordKey(w.word), w);
        for (const w of local) {
          const k = normalizeWordKey(w.word);
          if (!map.has(k)) map.set(k, w);
        }
        const merged = Array.from(map.values()).sort(
          (a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0),
        );
        writeLocalSaved(merged);
        if (!cancelled) setWords(merged);
      } catch {
        if (!cancelled) setWords(local);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (!authLoading) void load();
    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  const savedKeys = useMemo(
    () => new Set(words.map((w) => normalizeWordKey(w.word))),
    [words],
  );

  const isSaved = useCallback(
    (word: string) => savedKeys.has(normalizeWordKey(word)),
    [savedKeys],
  );

  const saveWord = useCallback(
    async (input: SaveWordInput) => {
      const entry: SavedWord = {
        word: input.word.trim(),
        ipa: input.ipa ?? "",
        pos: input.pos ?? "—",
        band: input.band ?? "Band 7+",
        definition: input.definition ?? "",
        example: input.example ?? "",
        collocations: input.collocations ?? [],
        sourceDeckId: input.sourceDeckId ?? null,
        savedAt: Date.now(),
      };
      if (!entry.word) return false;

      // Optimistic local
      const next = upsertLocalSaved(entry);
      setWords(next);

      if (!user) {
        toast.success(`Saved “${entry.word}” to My words`);
        return true;
      }

      try {
        const res = await fetch("/api/vocab/saved", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Could not save");
        }
        toast.success(`Saved “${entry.word}” to My words`);
        return true;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not save word");
        return false;
      }
    },
    [user],
  );

  const unsaveWord = useCallback(
    async (word: string) => {
      const next = removeLocalSaved(word);
      setWords(next);

      if (!user) {
        toast.success("Removed from My words");
        return true;
      }

      try {
        const res = await fetch(
          `/api/vocab/saved?word=${encodeURIComponent(word)}`,
          { method: "DELETE" },
        );
        if (!res.ok) throw new Error("fail");
        toast.success("Removed from My words");
        return true;
      } catch {
        toast.error("Could not remove word");
        return false;
      }
    },
    [user],
  );

  const asFlashcards: SavedFlashcard[] = useMemo(
    () => words.map(savedToFlashcard),
    [words],
  );

  return {
    words,
    asFlashcards,
    loading: authLoading || loading,
    isSaved,
    saveWord,
    unsaveWord,
    count: words.length,
  };
}
