"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import {
  ArrowLeftRight,
  LayoutGrid,
  Lightbulb,
  Link2,
  Scale,
  Zap,
} from "lucide-react";

import { usePro } from "@/hooks/usePro";
import { useSavedWords } from "@/hooks/useSavedWords";
import { useVocabProgress } from "@/hooks/useVocabProgress";
import { canAccess } from "@/lib/pro/access";
import { cn } from "@/lib/utils";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import {
  dailyGoal,
  dailySnapshot,
  remainingToday,
  serverDailySnapshot,
  subscribeDaily,
} from "@/lib/vocab/daily";
import { countAvailable, countPracticeable } from "@/lib/vocab/srs";
import { DECKS, FREE_VOCAB_DECK_ID, TINTS } from "./data";
// Headwords only. The board counts the corpus; it never renders a word body,
// and importing ./pools here would drag ~600KB of definitions into the hub's
// client bundle.
import { getDeckHeadwords } from "./deck-words";

/**
 * Six ways to practise the words, as a board that is the whole page.
 *
 * The scheduled queue is one kind of work — the scheduler picks the words and
 * the sitting is over when it says so. These are the other kind: the reader
 * picks the game and the same corpus is drilled a different way. Each one asks
 * for a different piece of knowing a word, which is the test for whether a new
 * tile earns its place:
 *
 * - **Learn** — recall you grade yourself. Turn the card over, say if you knew
 *   it. The scheduled session, daily cap and all.
 * - **Match** — recognition. The meaning is on the screen; find its word.
 * - **Speed Round** — recognition *without time to think*. The same question
 *   Match asks, against a sixty-second clock, which is the difference between
 *   a word revised and a word owned.
 * - **True or False** — recognition at volume. One word, one meaning, two
 *   buttons; half of them are lies. The shortest loop in the app, so it runs
 *   three times as many words past the eye per minute as anything else.
 * - **Memory** — the same pairs as Match, face down. Holding a word in mind
 *   while hunting for its meaning is the rehearsal that files it away.
 * - **Collocations** — the partners. `substantial evidence`, not `substantial
 *   proof`. It is the one game this corpus can play that a generic word list
 *   cannot, because every entry carries its real collocations.
 *
 * Three more were built and cut, all of them working: **Scramble** rebuilt a
 * headword from its letters, **Listen & Spell** read the word aloud through the
 * Web Speech API, and **Gap-fill** blanked the word out of its own example
 * sentence for the reader to type back. Scramble could only ever deal the
 * plain single-word headwords — half this corpus is phrases — so its tile had
 * to advertise a smaller pool than every other tile on the board; Listen &
 * Spell put the quality of the game in the hands of whatever voice the
 * reader's browser happened to ship. `git log` has all three, and the half of
 * Gap-fill worth keeping is still here: `makeGap` is what Collocations blanks
 * its patterns with.
 *
 * What went with Gap-fill is the only place the reader had to *produce* a word
 * rather than pick one. That is worth knowing before adding the next tile:
 * six of these are recognition, and recognition is the cheaper half of knowing
 * a word.
 *
 * **A hue each, from `TINTS`.** The tiles used to share one amber, on the
 * argument that colours would claim separate subjects when these are doors
 * onto one corpus. They read better told apart: the glyph and the bar are the
 * only things distinguishing a tile at a glance, and a board of one colour
 * makes the reader parse every heading to find the door they want. Learn keeps
 * the amber — #f59e0b is what the mobile app spends as its vocabulary skill
 * colour, so the subject's own marker is still on the board, on the tile that
 * opens the scheduled session. The rest are spread around the wheel rather
 * than picked to taste, which is why `TINTS` grew pink and indigo — True or
 * False was teal for a version, and teal sits 13 degrees off Collocations'
 * emerald, which on a board where the glyph is the label meant two tiles in
 * one column with no colour between them.
 *
 * **No tile is filled and none is a primary.** Six green slabs would be six
 * primaries, which is the same as none. The whole tile is the target instead,
 * and the glyph blown up behind the words is what tells one from the next at a
 * glance — the tile's empty middle is artwork, not a gap.
 *
 * **Each tile reads its number off the store**, so it cannot promise a pool the
 * session would not deal: Learn shows what the dealer would hand out *today*
 * under the daily cap, not the thousand words it could eventually reach, and
 * the games count the corpus the reader can actually open rather than all
 * 1,186 headwords — a free account plays over the Essential deck and its own
 * saved words, which is what those games will deal it.
 *
 * The games prefer words already met and top up with unmet ones, so none of
 * them is a locked door on day one; they never advance a schedule, and a miss
 * in any of them puts that word back in the review queue.
 */
export function PracticeBoard() {
  const { isPro } = usePro();
  const { entries, loading: progressLoading } = useVocabProgress();
  const { asFlashcards, loading: savedLoading } = useSavedWords();
  const loading = progressLoading || savedLoading;

  // Today's counters live in localStorage; subscribing keeps the server render
  // and the hydrated one in agreement.
  const daily = useSyncExternalStore(
    subscribeDaily,
    dailySnapshot,
    serverDailySnapshot,
  );

  /** What today's session would actually draw from — accessible decks only. */
  const availability = useMemo(() => {
    const candidates = DECKS.filter((d) =>
      canAccess(isPro, d.id === FREE_VOCAB_DECK_ID || d.id === MY_WORDS_DECK_ID),
    ).flatMap((d) =>
      (d.id === MY_WORDS_DECK_ID ? asFlashcards : getDeckHeadwords(d.id)).map(
        (w) => ({ deckId: d.id, w }),
      ),
    );
    const distinct = new Set(candidates.map((c) => c.w.word.toLowerCase()));
    return {
      ...countAvailable(candidates, entries),
      /** Distinct headwords this account may be dealt — what the games play over. */
      poolSize: distinct.size,
      // What an extra round could deal once the schedule is satisfied. The
      // tile has to know: "Today's batch is done" on its own reads as a shut
      // door, and the session behind it is no longer one.
      practiceCount: countPracticeable(candidates, entries),
    };
  }, [entries, asFlashcards, isPro]);

  const left = remainingToday(dailyGoal(isPro), daily);
  const todayTotal =
    Math.min(left.newLimit, availability.newCount) +
    Math.min(left.reviewLimit, availability.dueCount);
  const studiedToday = daily.newDone + daily.reviewsDone;

  // Progress is keyed by the word, not by deck+word (see lib/vocab/srs), so
  // counting the entries is already a count of distinct words met — summing
  // the per-deck summaries would count "exacerbate" twice.
  const learned = useMemo(
    () => Object.values(entries).filter((e) => e && e.box >= 1).length,
    [entries],
  );

  const poolSize = availability.poolSize;
  // Ordered by what the game asks for, not by when it was built: the
  // scheduled session first, then the four that test recognition, then
  // Collocations — the one game a generic word list could not play. At three
  // columns that is two even rows.
  const modes: Mode[] = [
    {
      href: "/vocabulary/review",
      icon: Lightbulb,
      tint: TINTS.amber.accent,
      title: "Learn",
      blurb: "Cards turned over by hand — you say whether you knew it.",
      meta: loading
        ? "…"
        : todayTotal > 0
          ? `${todayTotal.toLocaleString("en-US")} ready today`
          : availability.practiceCount > 0
            ? studiedToday > 0
              ? "Batch done · extra practice open"
              : "Extra practice open"
            : "Nothing scheduled yet",
    },
    {
      href: "/vocabulary/match",
      icon: ArrowLeftRight,
      tint: TINTS.blue.accent,
      title: "Match",
      blurb: "Pair words with their meanings, against the clock.",
      meta: loading
        ? "…"
        : learned > 0
          ? `${learned.toLocaleString("en-US")} learned to pair`
          : `${poolSize.toLocaleString("en-US")} words to pair`,
    },
    {
      href: "/vocabulary/speed",
      icon: Zap,
      tint: TINTS.coral.accent,
      title: "Speed Round",
      blurb: "Sixty seconds. Answer on instinct, keep the streak alive.",
      meta: loading ? "…" : "60 seconds a round",
    },
    {
      href: "/vocabulary/true-false",
      icon: Scale,
      tint: TINTS.pink.accent,
      title: "True or False",
      blurb: "A word and a meaning. Is that what it means?",
      meta: loading ? "…" : "Half of them are lies",
    },
    {
      href: "/vocabulary/memory",
      icon: LayoutGrid,
      tint: TINTS.indigo.accent,
      title: "Memory",
      blurb: "Ten tiles face down — turn two over and keep the pairs.",
      meta: loading ? "…" : "Two boards of five",
    },
    {
      href: "/vocabulary/collocations",
      icon: Link2,
      tint: TINTS.emerald.accent,
      title: "Collocations",
      blurb: "Which words really go with it.",
      meta: loading ? "…" : "Band 7+ phrasing",
    },
  ];

  return (
    // Three across on a wide screen. Six tiles at two columns is a page you
    // have to scroll to see the board, which defeats a board; at three it is
    // two even rows.
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {modes.map((m) => (
        <ModeTile key={m.href} {...m} />
      ))}
    </div>
  );
}

type Mode = {
  href: string;
  icon: React.ElementType;
  /** Accent for this tile's glyph and bar — one per game, see the header. */
  tint: string;
  title: string;
  blurb: string;
  meta: string;
};

function ModeTile({ href, icon: Icon, tint, title, blurb, meta }: Mode) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex min-h-[13.5rem] flex-col overflow-hidden lg:min-h-[16rem]",
        "pane pane-interactive p-5",
      )}
    >
      {/* The glyph sits in the room the four lines of text leave over. Sized
          big and drawn back rather than small and solid: it reads as the
          tile's own artwork, and it is what tells one tile from the next
          before a word has been read.

          It used to sit at 25% and a 1.25 stroke, which held up in amber and
          went grey in blue and emerald — a hue that cannot be seen is not a
          hue. At 60% and a 1.5 stroke each colour is legible as itself, and
          the glyph still reads as artwork rather than a second heading because
          it is line art in the tile's empty middle, not a filled badge over
          its text.

          Hover leans on the glyph, not the card: the elevation rules keep lift
          for press so the page stays still under a moving cursor, and growing
          the artwork inside its own tile respects that. The growth is behind
          `motion-safe` rather than cancelled by `motion-reduce` — both are
          `group-hover`, so a cancelling rule would be decided by Tailwind's
          variant order rather than by intent. Reduced motion still gets the
          brightening. */}
      <span
        aria-hidden
        className="pointer-events-none flex flex-1 items-center justify-center opacity-60 transition-[opacity,transform] duration-300 ease-out group-hover:opacity-90 motion-safe:group-hover:scale-[1.06]"
        style={{ color: tint }}
      >
        <Icon className="h-28 w-28" strokeWidth={1.5} />
      </span>

      <div className="relative space-y-1.5">
        {/* The same hue as a thin bar — the one shape a skill colour is
            allowed besides a glyph, and what stops the text block from
            floating in the corner with nothing to sit on. */}
        <span
          aria-hidden
          className="mb-1.5 block h-[3px] w-[22px] rounded-full"
          style={{ backgroundColor: tint }}
        />
        <h2 className="text-[19px] font-semibold leading-tight tracking-tight text-foreground">
          {title}
        </h2>
        <p className="text-[13px] leading-snug text-muted-foreground">
          {blurb}
        </p>
        <p className="pt-0.5 text-xs tabular-nums text-muted-foreground/70">
          {meta}
        </p>
      </div>
    </Link>
  );
}
