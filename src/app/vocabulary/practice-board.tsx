"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import {
  ArrowsLeftRight,
  Crown,
  SquaresFour,
  Lightbulb,
  Link as Link2,
  Scales,
  Lightning,
} from "@phosphor-icons/react";

import { usePro } from "@/hooks/usePro";
import { Badge } from "@/components/ui/badge";
import { CARD_CHIP } from "@/components/ProPaywall";
import { canAccess, isFreeVocabGame } from "@/lib/pro/access";
import type { VocabGame } from "@/lib/vocab/seen";
import { useSavedWords } from "@/hooks/useSavedWords";
import { useVocabProgress } from "@/hooks/useVocabProgress";
import { cn } from "@/lib/utils";
import {
  focusSnapshot,
  markIntroDone,
  ROUND,
  serverFocusSnapshot,
  subscribeFocus,
} from "@/lib/vocab/focus";
import {
  bestFrom,
  practiceSnapshot,
  serverPracticeSnapshot,
  subscribePractice,
} from "@/lib/vocab/practice";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import {
  dailyGoal,
  dailySnapshot,
  remainingToday,
  serverDailySnapshot,
  subscribeDaily,
} from "@/lib/vocab/daily";
import { countAvailable, countPracticeable } from "@/lib/vocab/srs";
import { useVocabCorpus } from "@/hooks/useVocabCorpus";
import { deckHeadwords, deckIsOpen } from "@/lib/vocab/wire";
import { DECKS, TINTS } from "./data";
import { FocusBar } from "./focus-bar";
import { FocusPicker } from "./focus-picker";
import { buildFocusSets, focusSet, focusUsable } from "./focus-sets";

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
 * the amber — #f59e0b is the vocabulary skill colour, so the subject's own
 * marker is still on the board, on the tile that opens the scheduled session. The rest are spread around the wheel rather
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
 * **Learn reads its number off the store**, so it cannot promise a pool the
 * session would not deal: it shows what the dealer would hand out *today*
 * under the daily cap, not the thousand words it could eventually reach.
 *
 * **The other five state their own round, and the round is the reader's.**
 * Their metas used to be constants — "Sixty seconds", "Two boards of five" —
 * which was true while a round was a constant. It is not: the focus picker
 * carries a length, `ROUND` turns it into each game's own unit, and a board
 * still advertising sixty seconds over a ninety-second game would be the
 * surface whose entire job is saying what each door leads to, getting it
 * wrong. Choosing Long visibly changes five tiles, which is also the cheapest
 * way to show that the setting did anything.
 *
 * Match's meta used to be a *count* — "340 learned to pair" — and it went when
 * the focus bar arrived directly above it carrying the same number for the
 * whole board. Two counts of the same pool, six inches apart, is one of them
 * being wrong the first time they disagree.
 *
 * The games prefer words already met and top up with unmet ones, so none of
 * them is a locked door on day one; they never advance a schedule, and a miss
 * in any of them puts that word back in the review queue.
 */
export function PracticeBoard() {
  const { isPro, loading: proLoading } = usePro();
  const { entries, loading: progressLoading } = useVocabProgress();
  const { asFlashcards, loading: savedLoading } = useSavedWords();
  const { corpus, loading: corpusLoading } = useVocabCorpus();
  const loading = progressLoading || savedLoading || corpusLoading;

  // The focus and the practice record both live in localStorage, so both are
  // read through an external store: the server renders the defaults and the
  // real values arrive on hydration, rather than a setState-in-effect round
  // trip or — worse — a hydration mismatch on every reader who has ever picked
  // a deck. Same pattern as `daily` below.
  const focus = useSyncExternalStore(
    subscribeFocus,
    focusSnapshot,
    serverFocusSnapshot,
  );
  const practice = useSyncExternalStore(
    subscribePractice,
    practiceSnapshot,
    serverPracticeSnapshot,
  );

  // Built here rather than inside the picker so the picker does not have to
  // instantiate `useVocabProgress` a second time — that hook fetches, and a
  // dialog that costs a network round trip to open is a dialog that opens
  // late.
  const sets = useMemo(
    () => buildFocusSets({ entries, saved: asFlashcards, isPro, corpus }),
    [entries, asFlashcards, isPro, corpus],
  );

  // A stored deck id can outlive the account's access to it — a lapsed Pro
  // keeps "Environment" and every game would deal an empty round without ever
  // saying why. The board falls back to the whole corpus rather than
  // rewriting storage: the subscription is theirs again the day they renew.
  const focusId = focusUsable(sets, focus.id) ? focus.id : "all";
  const current = focusSet(sets, focusId);

  const [pickerOpen, setPickerOpen] = useState(false);

  /**
   * The one-time introduction, **derived rather than set**.
   *
   * A setting nobody knows about is a setting nobody uses: left to the bar
   * alone, most readers would drill all 1,186 words forever without ever
   * discovering that the topic they are actually revising for is one click
   * away. So the picker opens itself once, on the visit where there is nothing
   * else to look at, and never again — the *first-run* ask, not the per-round
   * one this design exists to avoid.
   *
   * It is a derivation and not an effect that flips state. An effect calling
   * `setState` synchronously is a cascading render, and React's own lint
   * rejects it; the honest version is that "has never been shown the picker"
   * is already a value, so the picker is open *because* of it rather than as a
   * consequence of it. Gated on `loading` so it never opens over a board still
   * showing "…".
   */
  const introPending = !loading && !focus.introDone;
  const showPicker = pickerOpen || introPending;

  // Marked on the way *out*, whichever way that was — picked, X, Escape or the
  // backdrop. A reader who closes it without choosing has still been told the
  // feature exists, and re-asking them on every visit would be the nag. It is
  // idempotent, so a later manual open costs nothing.
  const closePicker = useCallback(() => {
    markIntroDone();
    setPickerOpen(false);
  }, []);

  // Today's counters live in localStorage; subscribing keeps the server render
  // and the hydrated one in agreement.
  const daily = useSyncExternalStore(
    subscribeDaily,
    dailySnapshot,
    serverDailySnapshot,
  );

  /** What today's session would actually draw from — the decks the server
   *  opened for this account, plus the reader's own saved words. */
  const availability = useMemo(() => {
    const candidates = DECKS.filter(
      (d) => d.id === MY_WORDS_DECK_ID || deckIsOpen(corpus, d.id),
    ).flatMap((d) =>
      (d.id === MY_WORDS_DECK_ID
        ? asFlashcards.map((w) => w.word)
        : deckHeadwords(corpus, d.id)
      ).map((word) => ({ deckId: d.id, w: { word } })),
    );
    return {
      ...countAvailable(candidates, entries),
      // What an extra round could deal once the schedule is satisfied. The
      // tile has to know: "Today's batch is done" on its own reads as a shut
      // door, and the session behind it is no longer one.
      practiceCount: countPracticeable(candidates, entries),
    };
  }, [entries, asFlashcards, corpus]);

  const left = remainingToday(dailyGoal(isPro), daily);
  const todayTotal =
    Math.min(left.newLimit, availability.newCount) +
    Math.min(left.reviewLimit, availability.dueCount);
  const studiedToday = daily.newDone + daily.reviewsDone;


  // The length is the reader's, so the tiles have to say what *their* round is.
  // They used to state constants — "Sixty seconds", "Two boards of five" —
  // which was true while a round was a constant. It is not: the picker carries
  // a length and `ROUND` turns it into each game's own unit, so a board still
  // advertising sixty seconds over a ninety-second game would be the surface
  // whose entire job is saying what each door leads to, getting it wrong.
  const { length } = focus;
  const seconds = ROUND.speed[length];
  // Per focus *and* per length, so the record on the board is the record for
  // the round the board would actually deal. Only Speed carries one: it is the
  // one game here a reader races themselves in, where the other five are
  // scored out of a fixed round and a "best" is a number you match rather than
  // beat.
  const speedBest = bestFrom(practice, "speed", focusId, length);
  /** Match is the free room; the other four carry a Pro chip. Never while the
   *  profile is still resolving — see the same note on the career-map hub. */
  const gameLocked = (game: VocabGame) =>
    !proLoading && !canAccess(isPro, isFreeVocabGame(game));
  // Ordered by what the game asks for, not by when it was built: the
  // scheduled session first, then the four that test recognition, then
  // Collocations — the one game a generic word list could not play. At three
  // columns that is two even rows.
  const modes: Mode[] = [
    {
      // The scheduled session follows a *deck* focus, because that is the only
      // shape its route takes (`/vocabulary/[deckId]/review`). The two computed
      // sets have no deck to point at, so they fall back to the cross-deck
      // session — which is the honest answer: Weak words and In flight are cuts
      // across every deck, and the mixed queue is the closest thing the
      // scheduler has to that.
      href:
        focusId === "all" || focusId === "weak" || focusId === "flight"
          ? "/vocabulary/review"
          : `/vocabulary/${focusId}/review`,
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
      icon: ArrowsLeftRight,
      tint: TINTS.blue.accent,
      title: "Match",
      blurb: "Pair words with their meanings, against the clock.",
      meta: loading ? "…" : `${ROUND.match[length] * 5} pairs a round`,
    },
    {
      href: "/vocabulary/speed",
      locked: gameLocked("speed"),
      icon: Lightning,
      tint: TINTS.coral.accent,
      title: "Speed Round",
      blurb: "Answer on instinct, before the buzzer.",
      meta: loading
        ? "…"
        : speedBest > 0
          ? `${seconds}s · best ${speedBest}`
          : `${seconds} seconds a round`,
    },
    {
      href: "/vocabulary/true-false",
      locked: gameLocked("true-false"),
      icon: Scales,
      tint: TINTS.pink.accent,
      title: "True or False",
      blurb: "A word and a meaning. Is that what it means?",
      meta: loading ? "…" : `${ROUND["true-false"][length]} cards · half are lies`,
    },
    {
      href: "/vocabulary/memory",
      locked: gameLocked("memory"),
      icon: SquaresFour,
      tint: TINTS.indigo.accent,
      title: "Memory",
      blurb: `${ROUND.memory[length] * 5} tiles face down — turn two over and keep the pairs.`,
      meta: loading
        ? "…"
        : ROUND.memory[length] === 1
          ? "One board of five"
          : `${ROUND.memory[length]} boards of five`,
    },
    {
      href: "/vocabulary/collocations",
      locked: gameLocked("collocations"),
      icon: Link2,
      tint: TINTS.emerald.accent,
      title: "Collocations",
      blurb: "Which words really go with it.",
      meta: loading ? "…" : `${ROUND.collocations[length]} phrases · Band 7+`,
    },
  ];

  return (
    <>
      <FocusBar set={current} length={length} onOpen={() => setPickerOpen(true)} />

      {/* Three across on a wide screen. Six tiles at two columns is a page you
          have to scroll to see the board, which defeats a board; at three it is
          two even rows. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {modes.map((m) => (
          <ModeTile key={m.href} {...m} />
        ))}
      </div>

      {showPicker && (
        <FocusPicker
          sets={sets}
          focusId={focusId}
          length={length}
          intro={introPending}
          onClose={closePicker}
        />
      )}
    </>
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
  /**
   * Behind the paywall for this account. The tile still links through — the
   * gate lives on the room's own page, which is where the offer can be made
   * properly. A dead tile would take the game off the board entirely, and a
   * reader cannot want what they cannot see.
   */
  locked?: boolean;
};

function ModeTile({ href, icon: Icon, tint, title, blurb, meta, locked }: Mode) {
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
        <h2 className="flex items-center gap-1.5 text-[19px] font-semibold leading-tight tracking-tight text-foreground">
          {title}
          {locked && (
            <Badge variant="secondary" className={cn(CARD_CHIP, "gap-1")}>
              <Crown className="h-2.5 w-2.5" />
              Pro
            </Badge>
          )}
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
