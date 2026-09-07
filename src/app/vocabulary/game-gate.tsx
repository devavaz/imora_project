import type { ReactNode } from "react";

import { ProPaywall } from "@/components/ProPaywall";
import { canAccess, isFreeVocabGame } from "@/lib/pro/access";
import { getSessionIsPro } from "@/lib/pro/session";
import type { VocabGame } from "@/lib/vocab/seen";
import { SessionExit } from "./session-chrome";

/**
 * The gate on a vocabulary game room.
 *
 * A **server** component, and that is the point: it decides before anything is
 * sent, so a locked game's client never reaches the browser to be mounted,
 * un-hidden or bypassed. The first version of this checked `usePro()` in the
 * browser, which is a gate that renders the room and then covers it.
 *
 * It wears `SessionExit`, not the full-bleed session frame — the same chrome
 * the deck paywall and the empty-deck screen already use. A sitting earns the
 * full bleed; a screen the reader has landed on and cannot start does not, and
 * taking the nav away from one leaves a single link out of the whole app.
 *
 * Match is free (`isFreeVocabGame`), which is what makes this gate legible:
 * the reader has already played the game these four are variations on.
 *
 * The deck gate is a separate and narrower rule — it decides which *words* a
 * round may deal, and `/api/vocab/corpus` applies it. This one decides which
 * rooms open at all.
 */
export async function VocabGameGate({
  game,
  title,
  children,
}: {
  game: VocabGame;
  /** The room\'s own name, so the paywall says which door it is. */
  title: string;
  children: ReactNode;
}) {
  if (canAccess(await getSessionIsPro(), isFreeVocabGame(game))) return <>{children}</>;

  return (
    <SessionExit>
      <ProPaywall
        variant="page"
        className="min-h-0 p-0"
        title={`${title} is a Pro game`}
        description="Five ways to meet the same words, because a word you can only recognise in one shape is a word you do not have yet. Match is free — play a round there to see how they work."
        freeHint="Free: Match · Pro: all five games"
        secondaryHref="/vocabulary/match"
        secondaryLabel="Play Match"
      />
    </SessionExit>
  );
}
