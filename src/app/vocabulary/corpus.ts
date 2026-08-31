// Corpus-wide counts derived from the generated headword index.
//
// Server-safe and client-safe: ./deck-words is a ~21KB list of strings with no
// word bodies, which is the whole reason it is generated. Do NOT derive these
// from ./pools — that is ~600KB and would land in the hub's client bundle.

import { DECK_HEADWORDS } from "./deck-words";

/**
 * Distinct headwords in the corpus — 1,186, against 1,225 deck slots. The two
 * differ because 39 words sit in two decks each ("exacerbate" is in both
 * Essential and Health), and SRS progress is keyed by the word rather than by
 * deck+word, so the distinct count is the one a learner would recognise.
 *
 * It is also the number of authored example sentences: every entry in ./pools
 * carries exactly one.
 */
export const VOCAB_DISTINCT_WORDS = new Set(
  Object.values(DECK_HEADWORDS).flat(),
).size;
