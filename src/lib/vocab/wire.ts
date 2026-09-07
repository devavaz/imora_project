/**
 * The vocabulary corpus as it crosses the wire — `GET /api/vocab/corpus`.
 *
 * Pure and dependency-light on purpose: this is the one shape every consumer
 * reads, so it must not import React, `fs`, or anything that reads the corpus
 * itself. The bodies live in
 * `content/vocabulary/decks/*.json` and only `src/lib/content/vocabulary.ts`
 * (server-only) opens them — a client component never imports a word body,
 * it asks for this.
 *
 * Two halves, gated differently:
 *
 * - `decks` lists **every** deck with its headwords, locked or not. A
 *   headword is a title, not paid content — the hub draws a locked deck with
 *   its real count so a free reader can see what Pro buys.
 * - `words` carries bodies for the decks in `open` only. That is the Pro
 *   gate, applied on the server, once: a game that reaches for a word the
 *   account cannot open finds nothing to deal.
 */

import { wordKey } from "./srs";

export type VocabWord = {
  word: string;
  ipa: string;
  pos: string;
  band: string;
  definition: string;
  example: string;
  collocations: string[];
};

export type VocabDeckSummary = {
  id: string;
  /** Headwords in deck order, deduped within the deck. */
  headwords: string[];
};

export type VocabCorpus = {
  decks: VocabDeckSummary[];
  /** Deck ids whose bodies are present in `words`. */
  open: string[];
  /** Bodies keyed by `wordKey(word)` — one per headword across all open decks. */
  words: Record<string, VocabWord>;
};

export const EMPTY_CORPUS: VocabCorpus = { decks: [], open: [], words: {} };

/** Whether the account this corpus was built for may open a deck. */
export function deckIsOpen(corpus: VocabCorpus, deckId: string): boolean {
  return corpus.open.includes(deckId);
}

/** Headwords of one deck, in deck order — empty for a deck that does not exist. */
export function deckHeadwords(corpus: VocabCorpus, deckId: string): string[] {
  return corpus.decks.find((d) => d.id === deckId)?.headwords ?? [];
}

/**
 * The bodies of one deck, in deck order. Empty when the deck is locked for
 * this account — the caller draws a paywall, not a shorter deck.
 */
export function deckWords(corpus: VocabCorpus, deckId: string): VocabWord[] {
  if (!deckIsOpen(corpus, deckId)) return [];
  const out: VocabWord[] = [];
  for (const head of deckHeadwords(corpus, deckId)) {
    const body = corpus.words[wordKey(head)];
    if (body) out.push(body);
  }
  return out;
}

/** Every body this account may be dealt, one per headword, in deck order. */
export function openWords(corpus: VocabCorpus): VocabWord[] {
  const seen = new Set<string>();
  const out: VocabWord[] = [];
  for (const deck of corpus.decks) {
    if (!deckIsOpen(corpus, deck.id)) continue;
    for (const head of deck.headwords) {
      const key = wordKey(head);
      if (seen.has(key)) continue;
      const body = corpus.words[key];
      if (!body) continue;
      seen.add(key);
      out.push(body);
    }
  }
  return out;
}
