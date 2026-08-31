"use client";

import { PageHeader, PageShell } from "@/components/PageShell";
import { PracticeBoard } from "./practice-board";

/**
 * Vocabulary — six practice modes on one board, and nothing else for now.
 *
 * The hub used to be three things stacked: a "Today" hero with the daily ring
 * and a Start session button, a three-cell strip of standing totals (learning,
 * mastered, saved), and the 23-deck grid with its filter row and search box.
 * The hero, the strip and the grid are **temporarily** off the page while the
 * modes are built — a deliberate hold, not a redesign — and nothing behind
 * them was removed:
 *
 * - `/vocabulary/review` is still routed, and the Learn tile opens it. That is
 *   the same cross-deck session the "Start session" button used to run, daily
 *   cap and all.
 * - `/vocabulary/[deckId]` and `/vocabulary/[deckId]/review` are still routed,
 *   and every word body, saved word and progress entry is untouched.
 * - The removed markup is in git — `git show HEAD:src/app/vocabulary/vocabulary-client.tsx`
 *   has the hero, the `DailyRing`, `StatCell`, `DeckCard` and the filters
 *   exactly as they shipped.
 *
 * Two things have to come back *with* the grid, or the page lies about itself:
 * a section header over it (a header naming the only section on a page is a
 * label on a room with one door, which is why there is none now), and the deck
 * counts read from `DECK_STATS` rather than summed per deck — 39 headwords sit
 * in two decks each, so a summed total overstates the corpus by that many.
 *
 * `loading.tsx` mirrors whatever this file renders. Change one, change both.
 */
export function VocabularyClient() {
  return (
    <PageShell>
      <PageHeader
        title="Vocabulary"
        description={
          <>
            Six ways to drill the same corpus. Pick the one that matches what
            you want the words to do — recognise them, recall them, or put them
            with the words they belong to.
          </>
        }
      />
      <PracticeBoard />
    </PageShell>
  );
}
