"use client";

import { useMemo } from "react";

import { usePro } from "@/hooks/usePro";
import { useSavedWords } from "@/hooks/useSavedWords";
import { useVocabCorpus } from "@/hooks/useVocabCorpus";
import {
  isDynamicFocus,
  isInFlight,
  isWeak,
  type FocusId,
} from "@/lib/vocab/focus";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import { wordKey, type VocabProgressMap } from "@/lib/vocab/srs";
import {
  deckHeadwords,
  deckIsOpen,
  openWords,
  type VocabCorpus,
  type VocabWord,
} from "@/lib/vocab/wire";
import type { Word } from "./data";

/** A corpus body as a fresh card — progress is merged in later by the caller. */
export function asCard(w: VocabWord): Word {
  return { ...w, box: 0, state: "new", due: "New" };
}

/**
 * The corpus a learner may actually be dealt from, across every deck.
 *
 * The gate is no longer decided here: the server built `corpus` for this
 * account and left the locked decks' bodies out (`/api/vocab/corpus`), so a
 * game that reached past it would find nothing to deal. This just lays the
 * reader's own saved words alongside.
 */
export function accessibleWords(
  corpus: VocabCorpus,
  saved: ReadonlyArray<Word>,
): Array<{ deckId: string; w: Word }> {
  const out: Array<{ deckId: string; w: Word }> = [];
  for (const w of saved) out.push({ deckId: MY_WORDS_DECK_ID, w });
  for (const deck of corpus.decks) {
    if (!deckIsOpen(corpus, deck.id)) continue;
    for (const head of deck.headwords) {
      const body = corpus.words[wordKey(head)];
      if (body) out.push({ deckId: deck.id, w: asCard(body) });
    }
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
  const { corpus, loading: corpusLoading } = useVocabCorpus();

  const words = useMemo(() => {
    const seen = new Set<string>();
    const out: Word[] = [];
    for (const w of asFlashcards as Word[]) {
      seen.add(wordKey(w.word));
      out.push(w);
    }
    for (const w of openWords(corpus)) {
      const key = wordKey(w.word);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(asCard(w));
    }
    return out;
  }, [corpus, asFlashcards]);

  return {
    words,
    saved: asFlashcards as Word[],
    isPro,
    loading: proLoading || savedLoading || corpusLoading,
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
 * Both halves stay behind the Pro gate — the server applied it when it built
 * the corpus, so a focus can narrow the corpus but never reach past it.
 */
export function useFocusPool(
  focusId: FocusId,
  entries: VocabProgressMap,
): { pool: Word[]; corpus: Word[]; isPro: boolean; loading: boolean } {
  const { words: corpus, saved, isPro, loading } = useWordPool();
  const { corpus: wire } = useVocabCorpus();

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
      (focusId === MY_WORDS_DECK_ID
        ? saved.map((w) => w.word)
        : deckHeadwords(wire, focusId)
      ).map(wordKey),
    );
    return corpus.filter((w) => wanted.has(wordKey(w.word)));
  }, [corpus, wire, saved, focusId, entries]);

  return { pool, corpus, isPro, loading };
}
