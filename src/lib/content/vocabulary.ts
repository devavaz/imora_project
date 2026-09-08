import "server-only";

import { getDeck } from "@/app/vocabulary/data";
import { canAccess, isFreeVocabDeck } from "@/lib/pro/access";
import { wordKey } from "@/lib/vocab/srs";
import type { VocabCorpus, VocabWord } from "@/lib/vocab/wire";
import { arr, nonEmpty, obj, str, ContentError } from "./validate";

/**
 * The vocabulary corpus — `content/vocabulary/decks/<id>.json`, one file per
 * deck, and this module is the only thing that opens them.
 *
 * Server-only, and the whole design follows from that. The word bodies
 * (~650KB of JSON) used to be a TypeScript module that seven `"use client"`
 * files imported, so every deck, review and game route shipped the entire
 * corpus in its browser bundle, parsed it as JavaScript on every visit, and
 * applied the Pro gate *after* handing over the paid decks. Now a client gets
 * the corpus from `GET /api/vocab/corpus`, already gated, as JSON the browser
 * caches — and the bundle carries none of it.
 *
 * Each deck is a **static `import()`**, not an `fs` read: Next traces the
 * chunks into whichever function imports this module on its own, so there is
 * no `outputFileTracingIncludes` entry to forget (the failure that entry
 * guards is silent — a route quietly serving nothing in production only).
 * The map is written out by hand rather than built from a template string so
 * a deck file that is not registered is a test failure, not a missing chunk.
 *
 * Order here is deck order everywhere — the hub, the corpus, the stats.
 */
const DECK_FILES = {
  saved: () => import("@content/vocabulary/decks/saved.json"),
  "awl-1": () => import("@content/vocabulary/decks/awl-1.json"),
  "awl-2": () => import("@content/vocabulary/decks/awl-2.json"),
  "awl-3": () => import("@content/vocabulary/decks/awl-3.json"),
  "awl-4": () => import("@content/vocabulary/decks/awl-4.json"),
  "awl-5": () => import("@content/vocabulary/decks/awl-5.json"),
  "awl-6": () => import("@content/vocabulary/decks/awl-6.json"),
  "awl-7": () => import("@content/vocabulary/decks/awl-7.json"),
  "awl-8": () => import("@content/vocabulary/decks/awl-8.json"),
  "awl-9": () => import("@content/vocabulary/decks/awl-9.json"),
  "awl-10": () => import("@content/vocabulary/decks/awl-10.json"),
  "nawl-research": () => import("@content/vocabulary/decks/nawl-research.json"),
  "nawl-science": () => import("@content/vocabulary/decks/nawl-science.json"),
  "nawl-society": () => import("@content/vocabulary/decks/nawl-society.json"),
  "nawl-language-mind": () => import("@content/vocabulary/decks/nawl-language-mind.json"),
  "nawl-health": () => import("@content/vocabulary/decks/nawl-health.json"),
  "nawl-measurement": () => import("@content/vocabulary/decks/nawl-measurement.json"),
  "nawl-materials": () => import("@content/vocabulary/decks/nawl-materials.json"),
  sport: () => import("@content/vocabulary/decks/sport.json"),
  money: () => import("@content/vocabulary/decks/money.json"),
  housing: () => import("@content/vocabulary/decks/housing.json"),
  generations: () => import("@content/vocabulary/decks/generations.json"),
  energy: () => import("@content/vocabulary/decks/energy.json"),
  argument: () => import("@content/vocabulary/decks/argument.json"),
  precision: () => import("@content/vocabulary/decks/precision.json"),
  environment: () => import("@content/vocabulary/decks/environment.json"),
  technology: () => import("@content/vocabulary/decks/technology.json"),
  education: () => import("@content/vocabulary/decks/education.json"),
  health: () => import("@content/vocabulary/decks/health.json"),
  work: () => import("@content/vocabulary/decks/work.json"),
  society: () => import("@content/vocabulary/decks/society.json"),
  crime: () => import("@content/vocabulary/decks/crime.json"),
  media: () => import("@content/vocabulary/decks/media.json"),
  travel: () => import("@content/vocabulary/decks/travel.json"),
  government: () => import("@content/vocabulary/decks/government.json"),
  science: () => import("@content/vocabulary/decks/science.json"),
  art: () => import("@content/vocabulary/decks/art.json"),
  family: () => import("@content/vocabulary/decks/family.json"),
  globalisation: () => import("@content/vocabulary/decks/globalisation.json"),
  urban: () => import("@content/vocabulary/decks/urban.json"),
  transport: () => import("@content/vocabulary/decks/transport.json"),
  food: () => import("@content/vocabulary/decks/food.json"),
  psychology: () => import("@content/vocabulary/decks/psychology.json"),
  wildlife: () => import("@content/vocabulary/decks/wildlife.json"),
  language: () => import("@content/vocabulary/decks/language.json"),
} satisfies Record<string, () => Promise<{ default: unknown }>>;

export type VocabDeckId = keyof typeof DECK_FILES;

/** Every authored deck id, in deck order. Excludes the personal "mine" deck. */
export const VOCAB_DECK_IDS = Object.keys(DECK_FILES) as VocabDeckId[];

export type VocabDeck = { id: string; words: VocabWord[] };

const validateWord = obj({
  word: nonEmpty,
  ipa: str,
  pos: nonEmpty,
  band: nonEmpty,
  definition: nonEmpty,
  example: nonEmpty,
  collocations: arr(nonEmpty),
});

const validateDeck = obj({ id: nonEmpty, words: arr(validateWord) });

/**
 * Parse one deck file. Exported for the test, which runs every file through
 * it — the app only ever reaches it through `loadDeck`.
 *
 * A repeated headword inside a deck is an error rather than a dedupe: both
 * copies share one progress key, so the old pools showed the same card twice
 * in a session and rating one silently rated the other. Fix the file.
 */
export function parseDeck(id: string, raw: unknown): VocabDeck {
  const file = `content/vocabulary/decks/${id}.json`;
  const deck = validateDeck(raw, file);
  if (deck.id !== id) {
    throw new ContentError(`${file}.id`, `expected "${id}", got "${deck.id}"`);
  }
  const seen = new Set<string>();
  deck.words.forEach((w, i) => {
    const key = wordKey(w.word);
    if (seen.has(key)) {
      throw new ContentError(`${file}.words[${i}]`, `duplicate headword "${w.word}"`);
    }
    seen.add(key);
  });
  return deck;
}

const deckCache = new Map<string, Promise<VocabDeck>>();

/** One deck, validated, loaded once per instance. `null` for an unknown id. */
export function loadDeck(id: string): Promise<VocabDeck> | null {
  const load = (DECK_FILES as Record<string, (() => Promise<{ default: unknown }>) | undefined>)[id];
  if (!load) return null;
  let pending = deckCache.get(id);
  if (!pending) {
    pending = load().then((mod) => parseDeck(id, mod.default));
    // A file that fails validation must not be cached as a failure forever:
    // in dev the author fixes it and reloads.
    pending.catch(() => deckCache.delete(id));
    deckCache.set(id, pending);
  }
  return pending;
}

export function loadAllDecks(): Promise<VocabDeck[]> {
  return Promise.all(VOCAB_DECK_IDS.map((id) => loadDeck(id)!));
}

const corpusCache = new Map<boolean, Promise<VocabCorpus>>();

/**
 * The corpus for an account — every deck's headwords, plus bodies for the
 * decks it may open. Two shapes exist (free, Pro) and both are built once
 * per instance; the gate is `canAccess`, the same rule the rest of the
 * product applies, so a deck that goes free is one edit in `access.ts`.
 */
export function getVocabCorpus(isPro: boolean): Promise<VocabCorpus> {
  let pending = corpusCache.get(isPro);
  if (!pending) {
    pending = buildCorpus(isPro);
    pending.catch(() => corpusCache.delete(isPro));
    corpusCache.set(isPro, pending);
  }
  return pending;
}

async function buildCorpus(isPro: boolean): Promise<VocabCorpus> {
  const decks = await loadAllDecks();
  const open: string[] = [];
  const words: Record<string, VocabWord> = {};
  const summaries = decks.map((deck) => {
    const allowed = canAccess(isPro, isFreeVocabDeck(deck.id));
    if (allowed) {
      open.push(deck.id);
      for (const w of deck.words) {
        // 39 headwords sit in two decks each. First deck wins, matching the
        // order a reader meets them in — and progress is keyed by word, so
        // which body is shown does not change what is learned.
        const key = wordKey(w.word);
        if (!(key in words)) words[key] = w;
      }
    }
    return { id: deck.id, headwords: deck.words.map((w) => w.word) };
  });
  return { decks: summaries, open, words };
}

export type VocabStats = {
  decks: Array<{ id: string; title: string; total: number }>;
  deckCount: number;
  /** Deck slots summed — what "words across the decks" means on a card. */
  totalSlots: number;
  /** One per headword — what a learner would count. */
  distinctWords: number;
  maxDeck: number;
};

/**
 * What a caller shows when the corpus could not be read. Not a fallback the
 * loader ever returns — `getVocabStats` still throws, because a vocabulary
 * surface without a corpus is broken — but a surface where the decks are one
 * card among many (the dashboard) renders this instead of failing whole.
 */
export const EMPTY_VOCAB_STATS: VocabStats = {
  decks: [],
  deckCount: 0,
  totalSlots: 0,
  distinctWords: 0,
  maxDeck: 1,
};

let statsCache: Promise<VocabStats> | undefined;

/** Deck sizes for summary cards. Derived from the files, never typed by hand. */
export function getVocabStats(): Promise<VocabStats> {
  if (!statsCache) {
    statsCache = loadAllDecks().then((decks) => {
      const distinct = new Set<string>();
      for (const d of decks) for (const w of d.words) distinct.add(wordKey(w.word));
      const rows = decks.map((d) => ({
        id: d.id,
        title: getDeck(d.id)?.title ?? d.id,
        total: d.words.length,
      }));
      return {
        decks: rows,
        deckCount: rows.length,
        totalSlots: rows.reduce((n, d) => n + d.total, 0),
        distinctWords: distinct.size,
        maxDeck: Math.max(1, ...rows.map((d) => d.total)),
      };
    });
    statsCache.catch(() => (statsCache = undefined));
  }
  return statsCache;
}
