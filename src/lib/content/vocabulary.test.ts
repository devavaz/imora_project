import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { DECKS, FREE_VOCAB_DECK_ID, MY_WORDS_DECK_ID } from "@/app/vocabulary/data";
import { wordKey } from "@/lib/vocab/srs";
import { deckWords, openWords } from "@/lib/vocab/wire";
import {
  VOCAB_DECK_IDS,
  getVocabCorpus,
  getVocabStats,
  loadDeck,
  parseDeck,
} from "./vocabulary";

const DECKS_DIR = join(process.cwd(), "content/vocabulary/decks");

describe("the deck files and the catalogue agree", () => {
  it("registers every file in content/vocabulary/decks and nothing else", () => {
    const files = readdirSync(DECKS_DIR)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""))
      .sort();
    expect([...VOCAB_DECK_IDS].sort()).toEqual(files);
  });

  it("lists the decks in catalogue order, minus the personal one", () => {
    expect(VOCAB_DECK_IDS).toEqual(
      DECKS.filter((d) => d.id !== MY_WORDS_DECK_ID).map((d) => d.id),
    );
  });

  it("parses every file — a bad deck fails here, not on a page", async () => {
    for (const id of VOCAB_DECK_IDS) {
      const raw = JSON.parse(readFileSync(join(DECKS_DIR, `${id}.json`), "utf8"));
      const deck = parseDeck(id, raw);
      expect(deck.words.length).toBeGreaterThan(0);
    }
  });

  it("refuses a file whose id does not match its name", () => {
    expect(() => parseDeck("health", { id: "work", words: [] })).toThrow(/expected "health"/);
  });

  it("refuses a duplicate headword inside a deck", () => {
    const w = {
      word: "Mitigate",
      ipa: "",
      pos: "verb",
      band: "Band 7",
      definition: "d",
      example: "e",
      collocations: ["c"],
    };
    expect(() =>
      parseDeck("x", { id: "x", words: [w, { ...w, word: "mitigate " }] }),
    ).toThrow(/duplicate headword/);
  });

  it("refuses an unknown field — a typo must not ship as a missing card part", () => {
    expect(() =>
      parseDeck("x", {
        id: "x",
        words: [
          {
            word: "a",
            ipa: "",
            pos: "n",
            band: "b",
            definition: "d",
            example: "e",
            colocations: [],
          },
        ],
      }),
    ).toThrow(/unknown field|expected an array/);
  });

  it("answers null for a deck that is not registered", () => {
    expect(loadDeck("no-such-deck")).toBeNull();
  });
});

describe("the corpus", () => {
  it("lists every deck for every account, locked or not", async () => {
    const free = await getVocabCorpus(false);
    const pro = await getVocabCorpus(true);
    expect(free.decks.map((d) => d.id)).toEqual(VOCAB_DECK_IDS);
    expect(pro.decks.map((d) => d.id)).toEqual(VOCAB_DECK_IDS);
  });

  it("opens only the free deck for a free account, and every deck for Pro", async () => {
    const free = await getVocabCorpus(false);
    const pro = await getVocabCorpus(true);
    expect(free.open).toEqual([FREE_VOCAB_DECK_ID]);
    expect(pro.open).toEqual(VOCAB_DECK_IDS);
  });

  it("carries no body for a locked deck — the gate is the payload, not a flag", async () => {
    const free = await getVocabCorpus(false);
    const pro = await getVocabCorpus(true);
    expect(deckWords(free, "environment")).toEqual([]);
    expect(deckWords(pro, "environment").length).toBeGreaterThan(0);
    // Every body a free account holds is a headword of a deck it may open.
    const freeHeads = new Set(
      free.decks
        .filter((d) => free.open.includes(d.id))
        .flatMap((d) => d.headwords.map(wordKey)),
    );
    for (const key of Object.keys(free.words)) expect(freeHeads.has(key)).toBe(true);
  });

  it("holds one body per headword across all open decks", async () => {
    const pro = await getVocabCorpus(true);
    const stats = await getVocabStats();
    expect(Object.keys(pro.words)).toHaveLength(stats.distinctWords);
    expect(openWords(pro)).toHaveLength(stats.distinctWords);
  });

  it("keeps a deck's words in file order", async () => {
    const pro = await getVocabCorpus(true);
    const file = await loadDeck("health")!;
    expect(deckWords(pro, "health").map((w) => w.word)).toEqual(
      file.words.map((w) => w.word),
    );
  });
});

describe("the stats", () => {
  it("counts distinct headwords below the summed slots", async () => {
    const s = await getVocabStats();
    expect(s.deckCount).toBe(VOCAB_DECK_IDS.length);
    expect(s.distinctWords).toBeLessThan(s.totalSlots);
    expect(s.distinctWords).toBeGreaterThan(1000);
    expect(s.maxDeck).toBe(Math.max(...s.decks.map((d) => d.total)));
  });

  it("names every deck from the catalogue", async () => {
    const s = await getVocabStats();
    for (const d of s.decks) {
      expect(d.title).toBe(DECKS.find((x) => x.id === d.id)?.title);
    }
  });
});
