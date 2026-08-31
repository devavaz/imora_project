"use client";

import { useMemo } from "react";

import { usePro } from "@/hooks/usePro";
import { useSavedWords } from "@/hooks/useSavedWords";
import { canAccess, isFreeVocabDeck } from "@/lib/pro/access";
import {
  isDynamicFocus,
  isInFlight,
  isWeak,
  type FocusId,
} from "@/lib/vocab/focus";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import { wordKey, type VocabProgressMap } from "@/lib/vocab/srs";
import { DECKS, type Word } from "./data";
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
    if (!canAccess(isPro, isFreeVocabDeck(d.id))) continue;
    const words = d.id === MY_WORDS_DECK_ID ? saved : getDeckWords(d.id);
    for (const w of words) out.push({ deckId: d.id, w });
  }
  return out;
}

/** The same corpus, deduped to one card per headword — what a game deals. */
export function useWordPool(): {
  words: Word[];
  /** The reader's own saved list, passed back so callers that need to name a
   *  single deck do not have to instantiate `useSavedWords` a second time and
   *  pay for a second fetch. */
  saved: Word[];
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

  return {
    words,
    saved: asFlashcards as Word[],
    isPro,
    loading: proLoading || savedLoading,
  };
}

/**
 * The corpus split the way a round needs it: what may be **asked about**, and
 * what the wrong answers may be drawn from.
 *
 * Two lists, never one, and the difference is what keeps a narrow focus
 * playable. Four options drawn from a 38-word deck start repeating themselves
 * inside a round; drawn from a six-word Weak set, the answer is one of the six
 * the reader already knows are in play, and by the third card it is one of
 * two. So the question comes from the focus and the distractors come from
 * everything the account can open.
 *
 * Both halves stay behind the Pro gate — `useWordPool` above is still the only
 * place that rule is applied, so a focus can narrow the corpus but never reach
 * past it.
 */
export function useFocusPool(
  focusId: FocusId,
  entries: VocabProgressMap,
): { pool: Word[]; corpus: Word[]; isPro: boolean; loading: boolean } {
  const { words: corpus, saved, isPro, loading } = useWordPool();

  const pool = useMemo(() => {
    if (focusId === "all") return corpus;

    if (isDynamicFocus(focusId)) {
      const test = focusId === "weak" ? isWeak : isInFlight;
      return corpus.filter((w) => test(entries[wordKey(w.word)]));
    }

    // Narrowed *out of* the accessible corpus rather than read straight from
    // the deck. Two things fall out of that and both matter: a deck the
    // account cannot open deals nothing, because it was never in `corpus` to
    // begin with — so the Pro gate stays applied in exactly one place — and a
    // headword sitting in two decks is still the one card the games need it
    // to be.
    const wanted = new Set(
      (focusId === MY_WORDS_DECK_ID ? saved : getDeckWords(focusId)).map((w) =>
        wordKey(w.word),
      ),
    );
    return corpus.filter((w) => wanted.has(wordKey(w.word)));
  }, [corpus, saved, focusId, entries]);

  return { pool, corpus, isPro, loading };
}
