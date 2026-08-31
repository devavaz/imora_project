import { ChartNoAxesColumnDecreasing, Library, RefreshCw } from "lucide-react";

import { canAccess, isFreeVocabDeck } from "@/lib/pro/access";
import {
  isDynamicFocus,
  isInFlight,
  isWeak,
  type FocusId,
} from "@/lib/vocab/focus";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import {
  summarizeDeckProgress,
  wordKey,
  type DeckProgressSummary,
  type VocabProgressMap,
} from "@/lib/vocab/srs";
import { DECKS, TINTS, type Word } from "./data";
// Headwords only. The board and the picker between them render twenty-five
// rows of counts and progress; answering that off ./pools would drag ~600KB of
// definitions into the hub's bundle to draw a list of titles.
import { getDeckHeadwords } from "./deck-words";

/**
 * The choosable focuses, with everything a row needs to draw itself.
 *
 * **Counted without loading a single definition.** Deck totals come from the
 * generated headword index, and the two computed sets are an intersection of
 * that index with the progress map — neither is a word body. The whole point
 * of `deck-words.ts` is that counting never costs the corpus, and a picker
 * listing twenty-five rows is exactly the surface that would break it.
 *
 * **The Pro gate is on the rows, not behind them.** A locked deck is listed
 * with its real count and a lock, rather than hidden: a free reader who cannot
 * see the twenty-two decks has no idea what Pro buys, and a picker that
 * silently shows five options where the marketing page promises twenty-three
 * is the worse of the two failures. Picking one is what is blocked; seeing it
 * is the point.
 */
export type FocusSet = {
  id: FocusId;
  title: string;
  blurb: string;
  icon: React.ElementType;
  tint: string;
  /** Words this focus would deal from — the number on the row. */
  count: number;
  /** Behind Pro for this account. */
  locked: boolean;
  /**
   * How far through it the reader is, or null where the question is
   * meaningless.
   *
   * Null for Weak words and In flight, and not because it is hard: both
   * *exclude mastered words by definition*, so their progress is pinned at
   * zero however well the reader is doing. A bar that can never fill is a bar
   * that lies, and the honest answer is not to draw one.
   */
  mastery: DeckProgressSummary | null;
};

/**
 * The two sets the corpus cannot name.
 *
 * They are the part of this picker worth having: a deck is an editorial
 * grouping decided when the corpus was authored, where these are cut from what
 * this reader has actually done. No word list ships them because no word list
 * keeps a schedule.
 */
const COMPUTED = [
  {
    id: "weak" as const,
    title: "Weak words",
    blurb: "Lapsed at least once, or still in the early boxes.",
    icon: ChartNoAxesColumnDecreasing,
    tint: TINTS.coral.accent,
  },
  {
    id: "flight" as const,
    title: "In flight",
    blurb: "Everything your schedule is currently carrying.",
    icon: RefreshCw,
    tint: TINTS.blue.accent,
  },
];

const ALL = {
  id: "all" as const,
  title: "All words",
  blurb: "The whole corpus you can open, every deck at once.",
  icon: Library,
  tint: TINTS.amber.accent,
};

/**
 * Every headword this account may be dealt, deduped.
 *
 * 39 headwords sit in two decks each, so a summed total overstates the corpus
 * by that many — the same trap the hub's deck grid has to avoid, and the
 * reason `poolSize` on the board counts distinct words rather than adding up
 * `DeckStat.total`.
 */
function accessibleHeadwords(
  isPro: boolean,
  saved: ReadonlyArray<Word>,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const d of DECKS) {
    if (!canAccess(isPro, isFreeVocabDeck(d.id))) continue;
    const words =
      d.id === MY_WORDS_DECK_ID
        ? saved.map((w) => w.word)
        : getDeckHeadwords(d.id).map((w) => w.word);
    for (const w of words) {
      const key = wordKey(w);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(w);
    }
  }
  return out;
}

export function buildFocusSets({
  entries,
  saved,
  isPro,
}: {
  entries: VocabProgressMap;
  saved: ReadonlyArray<Word>;
  isPro: boolean;
}): FocusSet[] {
  const open = accessibleHeadwords(isPro, saved);

  const countWhere = (test: (e: Parameters<typeof isWeak>[0]) => boolean) =>
    open.reduce((n, w) => (test(entries[wordKey(w)]) ? n + 1 : n), 0);

  const computed: FocusSet[] = COMPUTED.map((c) => ({
    ...c,
    count: countWhere(c.id === "weak" ? isWeak : isInFlight),
    locked: false,
    mastery: null,
  }));

  const all: FocusSet = {
    ...ALL,
    count: open.length,
    locked: false,
    mastery: summarizeDeckProgress(
      open.map((word) => ({ word })),
      entries,
    ),
  };

  const decks: FocusSet[] = DECKS.map((d) => {
    const free = isFreeVocabDeck(d.id);
    const words =
      d.id === MY_WORDS_DECK_ID
        ? saved.map((w) => ({ word: w.word }))
        : getDeckHeadwords(d.id);
    return {
      id: d.id,
      title: d.title,
      blurb: d.blurb,
      icon: d.icon,
      tint: d.tint.accent,
      count: words.length,
      locked: !canAccess(isPro, free),
      mastery: summarizeDeckProgress(words, entries),
    };
  });

  return [...computed, all, ...decks];
}

/**
 * What a focus is called, without needing progress, saved words or the Pro
 * flag.
 *
 * The games need this and nothing else from this module: an empty round has to
 * say *which* set came up short, and building the full set list inside a game
 * would drag the deck catalogue into five more bundles to read one string.
 */
export function focusTitle(id: FocusId): string {
  const computed = COMPUTED.find((c) => c.id === id);
  if (computed) return computed.title;
  if (id === "all") return ALL.title;
  return DECKS.find((d) => d.id === id)?.title ?? ALL.title;
}

/**
 * What a session bar should say a round is drilling, or nothing.
 *
 * **"All words" is nothing** — see `SessionTopBar`. The phone applies the same
 * rule from `railTopic`, and the two are deliberately the same shape so a
 * change of mind about it is one decision rather than two.
 */
export function sessionTopic(id: FocusId): { title: string; tint: string } | null {
  if (id === "all") return null;
  const computed = COMPUTED.find((c) => c.id === id);
  if (computed) return { title: computed.title, tint: computed.tint };
  const deck = DECKS.find((d) => d.id === id);
  return deck ? { title: deck.title, tint: deck.tint.accent } : null;
}

/** The row a focus id names, for the bar above the board. Falls back to "all"
 *  rather than to a blank: a stored id can outlive the deck it named, and a
 *  bar with no title is worse than one naming the corpus it will actually
 *  deal. */
export function focusSet(sets: FocusSet[], id: FocusId): FocusSet {
  return sets.find((s) => s.id === id) ?? sets.find((s) => s.id === "all")!;
}

/** Whether a stored focus is still one this account may play. A reader whose
 *  Pro lapsed keeps a deck id pointing at a locked deck, and every game would
 *  deal an empty round without saying why. */
export function focusUsable(sets: FocusSet[], id: FocusId): boolean {
  if (id === "all" || isDynamicFocus(id)) return true;
  return sets.find((s) => s.id === id)?.locked === false;
}
