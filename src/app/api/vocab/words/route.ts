import { NextResponse } from "next/server";
import { DECKS, MY_WORDS_DECK_ID, type Word } from "@/app/vocabulary/data";
import { getDeckWords } from "@/app/vocabulary/pools";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * The vocabulary corpus, deduplicated.
 *
 * The phone bakes this into its binary (`vocab:gen`, 22 decks, 1,186
 * headwords) because it must work offline. The Mini App has no offline to
 * protect, so it asks once and caches hard — which is also why this route is
 * public and cacheable: it is a word list, not an answer key.
 *
 * **Deduplicated by word, with deck membership carried alongside**, which is
 * the shape both games and progress actually need. 39 headwords appear in more
 * than one deck, and the phone's rule is that progress is keyed by *word*, not
 * by deck-and-word — a reader who learns "ubiquitous" in the Academic deck has
 * learned it in the Environment deck too.
 *
 * `My words` is excluded: it is a per-account list, not corpus, and it comes
 * from `/api/vocab/saved`.
 */
export async function GET(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "vocab.words",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const byWord = new Map<string, Word & { decks: string[] }>();
    const decks: { id: string; title: string; blurb: string; total: number }[] = [];

    for (const deck of DECKS) {
      if (deck.id === MY_WORDS_DECK_ID) continue;
      const words = getDeckWords(deck.id);
      decks.push({ id: deck.id, title: deck.title, blurb: deck.blurb, total: words.length });
      for (const word of words) {
        const key = word.word.toLowerCase();
        const seen = byWord.get(key);
        if (seen) seen.decks.push(deck.id);
        else byWord.set(key, { ...word, decks: [deck.id] });
      }
    }

    return NextResponse.json(
      {
        decks,
        words: [...byWord.values()].map((w) => ({
          word: w.word,
          ipa: w.ipa,
          pos: w.pos,
          band: w.band,
          definition: w.definition,
          example: w.example,
          collocations: w.collocations,
          decks: w.decks,
        })),
      },
      {
        headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
      },
    );
  } catch (error) {
    return apiError(error, "Could not load the vocabulary");
  }
}
