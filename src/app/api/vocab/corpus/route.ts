import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { getVocabCorpus } from "@/lib/content/vocabulary";
import { getUserIsPro } from "@/lib/pro/session";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * The vocabulary corpus for the calling account — the one read every deck,
 * review and game surface makes (`useVocabCorpus`).
 *
 * Every deck's headwords, and bodies for the decks this account may open.
 * The Pro gate is applied *here*, which is what lets the browser bundle
 * carry no word at all: it used to import the whole corpus and then decide
 * which decks to show, so the paid decks shipped to everyone.
 *
 * Signed-out readers get the free shape rather than a 401. The hub and the
 * games work signed out (progress lives in localStorage until sign-in), and
 * the free decks are the same ones they could open before.
 *
 * `private` because the body depends on the session; an hour in the browser
 * cache is the budget for a Pro lapse to keep serving the paid decks.
 *
 * `useVocabCorpus` appends a `?tier=` parameter it derives from the profile.
 * It is **not read here** — the tier is resolved from the session, as it must
 * be — it exists to give a just-upgraded account a different URL, so the hour
 * of `private, max-age=3600` sitting in that browser cannot hand it back the
 * free corpus it fetched before paying. See the note on the hook.
 */
export async function GET(req: Request) {
  const user = await getUser();
  const limited = await checkRateLimit(callerKey(req, user?.uid), {
    scope: "vocab.corpus",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const isPro = user ? await getUserIsPro(user.uid) : false;
    const corpus = await getVocabCorpus(isPro);
    return NextResponse.json(corpus, {
      headers: {
        "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
        Vary: "Cookie",
      },
    });
  } catch (error) {
    return apiError(error, "Could not load the vocabulary");
  }
}
