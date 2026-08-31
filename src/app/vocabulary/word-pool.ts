"use client";

import { useMemo } from "react";

import { usePro } from "@/hooks/usePro";
import { useSavedWords } from "@/hooks/useSavedWords";
import { canAccess } from "@/lib/pro/access";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import { wordKey } from "@/lib/vocab/srs";
import { DECKS, FREE_VOCAB_DECK_ID, type Word } from "./data";
import { getDeckWords } from "./pools";

/**
 * The corpus a learner may actually be dealt from, across every deck.
 *
 * One rule, in one place: free accounts get the Essential deck and their own
 * saved words, Pro gets all 22. The mixed review session and every game draw
 * from this — a game that reached past the gate would be a way to read the
 * paid corpus one question at a time.
 *
 * Imports ./pools (~600KB of word bodies), so only surfaces that render actual
 * word content may import this module. The hub counts headwords instead.
 */
export function accessibleWords(
  isPro: boolean,
  saved: ReadonlyArray<Word>,
): Array<{ deckId: string; w: Word }> {
  const out: Array<{ deckId: string; w: Word }> = [];
  for (const d of DECKS) {
    const free = d.id === FREE_VOCAB_DECK_ID || d.id === MY_WORDS_DECK_ID;
    if (!canAccess(isPro, free)) continue;
    const words = d.id === MY_WORDS_DECK_ID ? saved : getDeckWords(d.id);
    for (const w of words) out.push({ deckId: d.id, w });
  }
  return out;
}

/** The same corpus, deduped to one card per headword — what a game deals. */
export function useWordPool(): {
  words: Word[];
  isPro: boolean;
  loading: boolean;
} {
  const { isPro, loading: proLoading } = usePro();
  const { asFlashcards, loading: savedLoading } = useSavedWords();

  const words = useMemo(() => {
    const seen = new Set<string>();
    const out: Word[] = [];
    for (const { w } of accessibleWords(isPro, asFlashcards as Word[])) {
      const key = wordKey(w.word);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(w);
    }
    return out;
  }, [isPro, asFlashcards]);

  return { words, isPro, loading: proLoading || savedLoading };
}
