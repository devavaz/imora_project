// One-off: split src/app/vocabulary/pools.ts into content/vocabulary/decks/<id>.json.
//
// Ran once on 2026-09-07 when the vocabulary corpus moved out of the app source
// tree (see content/README.md). Kept for provenance; pools.ts no longer exists,
// so this cannot be re-run.
//
//   npx tsx scripts/archive/vocab-pools-to-json.mjs
//
// The dump is what `getDeckWords()` served at the time — deduped by headword,
// first occurrence wins — so nothing a learner saw changed in the move.

import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { DECKS, MY_WORDS_DECK_ID } = await import("../../src/app/vocabulary/data.ts");
const { getDeckWords } = await import("../../src/app/vocabulary/pools.ts");

const OUT_DIR = fileURLToPath(new URL("../../content/vocabulary/decks/", import.meta.url));
mkdirSync(OUT_DIR, { recursive: true });

let total = 0;
for (const deck of DECKS) {
  if (deck.id === MY_WORDS_DECK_ID) continue;
  const words = getDeckWords(deck.id).map((w) => ({
    word: w.word,
    ipa: w.ipa,
    pos: w.pos,
    band: w.band,
    definition: w.definition,
    example: w.example,
    collocations: w.collocations,
  }));
  total += words.length;
  writeFileSync(
    `${OUT_DIR}${deck.id}.json`,
    JSON.stringify({ id: deck.id, words }, null, 2) + "\n",
  );
  console.log(`${deck.id.padEnd(14)} ${words.length}`);
}
console.log(`${total} words across ${DECKS.length - 1} decks → ${OUT_DIR}`);
