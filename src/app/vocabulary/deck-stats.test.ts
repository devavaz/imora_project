import { describe, expect, it } from "vitest";

import { DECKS } from "./data";
import { DECK_STATS } from "./deck-stats";

// deck-stats.ts duplicates deck metadata so the home dashboard doesn't bundle
// the full word lists. This pins the copy to the real DECKS data.
describe("deck-stats mirrors DECKS", () => {
  it("matches id, title and total of every deck in order", () => {
    expect(DECK_STATS).toEqual(
      DECKS.map(({ id, title, total }) => ({ id, title, total })),
    );
  });
});
