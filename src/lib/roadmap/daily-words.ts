import "server-only";

import { getDeck } from "@/app/vocabulary/data";
import { loadDeck } from "@/lib/content/vocabulary";
import type { VocabWord } from "@/lib/vocab/wire";

/**
 * The Words step of the daily Challenge: which cards a given day deals.
 *
 * One topic deck per day, in the order an IELTS course meets them, so a day
 * reads as "Day 4 · Education" rather than ten unrelated words. The first lap
 * deals each deck's first WORDS_PER_DAY cards; a day past the last deck starts
 * a second lap on the same decks, ten cards further in. The longest road is
 * six months — about seven laps — so a deck that runs out wraps round to its
 * first cards rather than dealing a short day.
 *
 * Pure selection over the existing vocabulary corpus: no word is authored for
 * the Challenge, so a fix to a deck file is a fix here too.
 */
export const WORDS_PER_DAY = 10;

export const DAILY_WORD_DECKS = [
  "saved", // Essential IELTS Words
  "education",
  "environment",
  "technology",
  "health",
  "work",
  "society",
  "media",
  "crime",
  "government",
  "family",
  "travel",
  "food",
  "transport",
  "urban",
  "science",
  "art",
  "globalisation",
  "psychology",
  "wildlife",
  "language",
  "sport",
  "money",
  "housing",
  "generations",
  "energy",
  "argument",
] as const;

export interface DailyWords {
  day: number;
  deckId: string;
  topic: string;
  words: VocabWord[];
}

/** Where `day` (1-based) draws from: which deck, and how far into it. */
export function dailySlot(day: number): { deckId: string; offset: number } {
  const i = Math.max(0, Math.floor(day) - 1);
  const deckId = DAILY_WORD_DECKS[i % DAILY_WORD_DECKS.length];
  return { deckId, offset: Math.floor(i / DAILY_WORD_DECKS.length) * WORDS_PER_DAY };
}

export async function getDailyWords(day: number): Promise<DailyWords | null> {
  const { deckId, offset } = dailySlot(day);
  const deck = await loadDeck(deckId);
  if (!deck) return null;
  if (!deck.words.length) return null;
  const count = Math.min(WORDS_PER_DAY, deck.words.length);
  const words = Array.from({ length: count }, (_, k) => deck.words[(offset + k) % deck.words.length]);
  return { day, deckId, topic: getDeck(deckId)?.title ?? deckId, words };
}
