import { describe, expect, it } from "vitest";

import { DECKS, MY_WORDS_DECK_ID } from "./data";
import { DECK_HEADWORDS, getDeckHeadwords } from "./deck-words";
import { getDeckWords } from "./pools";

// deck-words.ts is a generated headword index so /vocabulary can summarise every
// deck without bundling pools.ts. Pin it to the pools — if this fails, run
// `npm run vocab:gen-words`. (deck-stats.ts silently drifted for want of this.)
describe("deck-words mirrors pools", () => {
  const realDecks = DECKS.filter((d) => d.id !== MY_WORDS_DECK_ID);

  it("covers every deck except the personal one", () => {
    expect(Object.keys(DECK_HEADWORDS).sort()).toEqual(
      realDecks.map((d) => d.id).sort(),
    );
  });

  it.each(realDecks.map((d) => d.id))(
    "%s headwords match the pool in order",
    (id) => {
      expect(getDeckHeadwords(id)).toEqual(
        getDeckWords(id).map(({ word }) => ({ word })),
      );
    },
  );

  it("headword counts match the declared deck totals", () => {
    for (const deck of realDecks) {
      expect(DECK_HEADWORDS[deck.id]).toHaveLength(deck.total);
    }
  });
});
