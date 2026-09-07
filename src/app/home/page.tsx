import { getUser } from "@/lib/auth-server";
import { getVocabStats } from "@/lib/content/vocabulary";
import { getHomePayload, toPlainHomePayload } from "@/lib/home-data";
import HomeClient from "./home-client";

export const dynamic = "force-dynamic";

/**
 * Server shell: verify __session cookie and load the dashboard payload so the
 * first HTML response already contains home data — no wait on client Firebase
 * auth + /api/home waterfall for returning users.
 */
export default async function HomePage() {
  // Deck sizes for the vocabulary card. Read from the corpus files (memoised
  // per instance, ~1ms) rather than typed into a client module, so the card
  // cannot drift from the decks and the client bundle carries no counts.
  const [user, vocab] = await Promise.all([getUser(), getVocabStats()]);

  if (!user) {
    return <HomeClient initialData={null} initialUid={null} vocab={vocab} />;
  }

  let initialData: Parameters<typeof HomeClient>[0]["initialData"] = null;
  try {
    initialData = toPlainHomePayload(
      await getHomePayload(user),
    ) as Parameters<typeof HomeClient>[0]["initialData"];
  } catch (err) {
    console.error("home SSR load failed:", err);
    // Client will recover via /api/home after auth.
  }

  return <HomeClient initialData={initialData} initialUid={user.uid} vocab={vocab} />;
}
