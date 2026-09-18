"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import {
  ArrowCounterClockwise,
  Sparkle,
  Trophy,
} from "@phosphor-icons/react";

import { useVocabProgress } from "@/hooks/useVocabProgress";
import type { VocabGame } from "@/lib/vocab/seen";
import { practiceRound, type RoundReceipt } from "@/lib/vocab/practice";
import { wordKey } from "@/lib/vocab/srs";
import type { Word } from "./data";
import { GameSwitcher } from "./game-switcher";
import {
  BTN_AMBER,
  BTN_QUIET,
  EmptyState,
  Overlay,
  OverlayActions,
  OverlayHead,
  ProLine,
  StatRow,
} from "./session-chrome";

/**
 * The two things every game needs from the SRS, and the round-over overlay
 * they all end on.
 */

/**
 * Progress, plus the one write a game is allowed to make.
 *
 * A game never advances a schedule: recognising a word in a matching grid is
 * not the same evidence as recalling it cold two weeks later, and letting a
 * game push intervals out would mean anyone could drill their whole deck into
 * next month in an afternoon (see `applyPracticeRating`). A *miss* is evidence
 * though — the word comes back into the queue.
 *
 * The guard matters: a word the learner has never met is left alone entirely.
 * Games deal from the whole accessible corpus, so failing a word you were
 * never taught must not enter it into the schedule, inflate the "learned"
 * count on the hub, or spend a day's allowance you never used.
 */
export function useGameProgress() {
  const { entries, loading, rateWord, flushProgress } = useVocabProgress();

  const penalise = useCallback(
    (word: string) => {
      const e = entries[wordKey(word)];
      if (!e || e.box <= 0) return;
      rateWord(word, "again", { reschedule: false });
    },
    [entries, rateWord],
  );

  return { entries, loading, penalise, flushProgress };
}

/**
 * The focus cannot fill a round.
 *
 * Distinct from a plain empty state, which answers "there is nothing here".
 * This one answers "there is nothing here *because of a choice you made*",
 * which is a different sentence and needs a different way out: the fix is not
 * to leave, it is to widen the focus.
 *
 * **On the web that way out is the link this already has.** The phone needed a
 * "Practise all words" button in place, because there its picker lives on the
 * tab underneath a full-screen sitting and is unreachable from inside one.
 * Here a game is its own route and the picker is on the page one click back,
 * so the existing "Back to Vocabulary" link *is* the fix — a second button
 * writing the focus from in here would be a second way to do the same thing,
 * with its own state to keep in step.
 *
 * It is reachable in ordinary use, which is why it exists at all: "Weak words"
 * holds nothing on day one, and holds three words on the day a reader first
 * lapses something. A game meeting that with "not enough words" would be
 * blaming the corpus for the reader's filter.
 */
export function FocusEmpty({
  icon,
  focusTitle,
  need,
}: {
  icon: React.ReactNode;
  focusTitle: string;
  /** How many words this game needs before it can deal a round. */
  need: number;
}) {
  return (
    <EmptyState
      icon={icon}
      title={`${focusTitle} is too small for this`}
      body={`This game needs ${need} words to deal a round. Widen the focus from the board, or pick another deck.`}
    />
  );
}

/**
 * Round over — the receipt, not a curtain.
 *
 * **The whole point of this overlay is that the round left a mark.** It used to
 * be a sparkle, a headline and three grey tiles, which was honest at the time:
 * the games recorded nothing, so there was nothing else to say. They record a
 * round now (`practiceRound`), and this is where that becomes visible — an
 * accuracy ring, the words the reader got wrong with their meanings beside
 * them, and one line placing the round in the day.
 *
 * **The missed list is the most valuable twenty seconds in the sitting**, and
 * before this it was thrown away. The reader has just demonstrated, one card
 * ago, exactly which words they do not know; showing them the answer while
 * that is still warm is worth more than the round that produced it. It is a
 * read, not a second quiz — every one of them is already back in the review
 * queue, and asking again here would mark the same word twice.
 */
export function GameResults({
  title,
  blurb,
  stats,
  replayLabel,
  onReplay,
  isPro,
  accuracy,
  benchmark,
  missed,
  footnote,
  personalBest,
  from,
}: {
  title: string;
  blurb: string;
  stats: ReadonlyArray<{ value: string; label: string }>;
  replayLabel: string;
  onReplay: () => void;
  isPro: boolean;
  /**
   * 0–1. Draws the ring in place of the sparkle.
   *
   * Each game names its own denominator, because they genuinely differ: the
   * two board games rank turns that landed (a board is always cleared in the
   * end, so pairs-over-pairs could never drop below 100%), where the three
   * card games rank cards answered right.
   */
  accuracy?: number;
  /** What the reader was averaging before this round — see `accuracyBenchmark`. */
  benchmark?: string;
  /** Words answered wrong, with their meanings. */
  missed?: ReadonlyArray<Word>;
  /** Where this round sits in the day — see `roundFootnote`. */
  footnote?: string;
  /** Set when this round beat the reader's best on this game *and* focus. */
  personalBest?: boolean;
  /** Which game this is, so the switcher can leave it out. */
  from?: VocabGame;
}) {
  return (
    <Overlay titleId="vocab-game-title">
      {accuracy === undefined ? (
        <OverlayHead
          titleId="vocab-game-title"
          tone="amber"
          icon={<Sparkle className="h-8 w-8" />}
          eyebrow="Round over"
          title={title}
          blurb={blurb}
        />
      ) : (
        <>
          <AccuracyRing value={accuracy} />
          {benchmark && (
            <p className="mt-2 text-[11px] tabular-nums text-muted-foreground/70">
              {benchmark}
            </p>
          )}
          <h1
            id="vocab-game-title"
            className="mt-3 text-2xl font-semibold tracking-tight"
          >
            {title}
          </h1>
          {personalBest && (
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700">
              <Trophy className="h-3 w-3" />
              Personal best
            </span>
          )}
          <p className="mt-1.5 text-xs text-muted-foreground">{blurb}</p>
        </>
      )}

      <StatRow stats={stats} />

      {missed && missed.length > 0 && <MissedWords words={missed} />}

      {footnote && (
        <p className="mt-4 text-[11px] tabular-nums text-muted-foreground/70">
          {footnote}
        </p>
      )}

      <OverlayActions>
        <button type="button" onClick={onReplay} className={BTN_AMBER}>
          <ArrowCounterClockwise className="h-4 w-4" />
          {replayLabel}
        </button>
        <Link href="/vocabulary" className={BTN_QUIET}>
          Back to vocabulary
        </Link>
        {from && <GameSwitcher from={from} />}
        <ProLine isPro={isPro} />
      </OverlayActions>
    </Overlay>
  );
}

/**
 * The round's accuracy, as an arc with the figure inside it.
 *
 * The number goes *in* the ring rather than beside it: an arc with no number
 * is decoration and a number with no arc is a fourth stat tile. Together they
 * are one object, and it is the only piece of colour on the overlay besides
 * the amber replay button.
 */
function AccuracyRing({ value }: { value: number }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const r = 30;
  const circumference = 2 * Math.PI * r;
  return (
    <div className="mx-auto mb-1 h-20 w-20">
      <svg viewBox="0 0 72 72" className="h-full w-full" aria-hidden>
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          strokeWidth="6"
          className="stroke-amber-500/15"
        />
        {/* Rotated so the arc starts at twelve o'clock, matching every other
            ring in the app. */}
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className="stroke-amber-500"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct / 100)}
          transform="rotate(-90 36 36)"
        />
        <text
          x="36"
          y="36"
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-foreground font-mono text-[17px] font-bold"
        >
          {pct}%
        </text>
      </svg>
      <span className="sr-only">{`${pct}% accuracy this round`}</span>
    </div>
  );
}

/**
 * The words that got away, with what they mean.
 *
 * **Capped at four, and the cap says so.** A round of thirty can produce a
 * dozen misses, and a dozen definitions at the end of a round is a reading
 * assignment rather than a correction — the reader closes it. Four is what
 * someone actually reads; the line underneath says how many were not shown
 * rather than quietly leaving them off.
 *
 * `example` and `collocations` are deliberately absent even though every entry
 * carries them. This is the shortest true answer to "what did I just get
 * wrong"; the full card is what the review session is for, and these words are
 * already queued for it.
 */
function MissedWords({ words }: { words: ReadonlyArray<Word> }) {
  const shown = words.slice(0, 4);
  const rest = words.length - shown.length;
  return (
    <div className="mt-4 rounded-lg border border-border/60 bg-secondary/30 p-3.5 text-left">
      <p className="mb-2.5 text-[11px] font-semibold text-muted-foreground">
        {words.length === 1 ? "The one you missed" : "The ones you missed"}
      </p>
      <ul className="space-y-2">
        {shown.map((w) => (
          <li key={w.word}>
            <span className="text-[13px] font-semibold text-foreground">
              {w.word}
            </span>
            <span className="ml-1.5 text-[13px] leading-snug text-muted-foreground">
              {w.definition}
            </span>
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <p className="mt-2.5 text-[11px] tabular-nums text-muted-foreground/70">
          {`and ${rest} more, all back in your review queue`}
        </p>
      )}
    </div>
  );
}

/**
 * What a round of a game did, kept until it ends.
 *
 * Five games needed the same three things — which words were answered right,
 * which were missed and what they mean, and one call to `practiceRound` when
 * it is over — and five private copies of that is five chances for one game to
 * credit a word it should not have. The rules worth centralising:
 *
 * - **A word missed anywhere in the round is missed, full stop.** Match hands
 *   the same chip back after a wrong pair and Memory turns every tile over
 *   eventually, so a word is often answered correctly *after* being got wrong.
 *   Counting that as a hit would earn met-in-play credit on precisely the words
 *   the reader does not know, which is worse than counting nothing.
 * - **Deduped by word key.** A round can ask the same headword twice, and a
 *   missed-word list printing "exacerbate" twice would look like a bug.
 * - **Kept in refs, not state.** None of it is drawn until the round is over,
 *   and a `setState` per answer would re-render a thirty-card Speed Round
 *   thirty extra times for a list nobody is looking at yet.
 */
export function useRoundLog(
  game: VocabGame,
  focusId: string,
  length: string,
  entries: Readonly<Record<string, { box: number }>>,
) {
  const hits = useRef(new Map<string, string>());
  const misses = useRef(new Map<string, Word>());
  // Read at close time, never a dependency — the round ends inside a timer
  // whose closure captured the map a minute ago. Mirrored in an effect rather
  // than assigned during render, which is the same shape the game clients use
  // for their own copy of this map.
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const hit = useCallback((w: Word | string) => {
    const headword = typeof w === "string" ? w : w.word;
    hits.current.set(wordKey(headword), headword);
  }, []);
  const miss = useCallback((w: Word) => {
    misses.current.set(wordKey(w.word), w);
  }, []);
  const reset = useCallback(() => {
    hits.current = new Map();
    misses.current = new Map();
  }, []);
  const missed = useCallback(() => [...misses.current.values()], []);
  /** Distinct words right and wrong so far. For the games that ask each word
   *  once and need the tally from inside a timer. */
  const counts = useCallback(
    () => ({ right: hits.current.size, wrong: misses.current.size }),
    [],
  );
  const close = useCallback(
    ({
      asked,
      attempts,
      right,
      score,
    }: {
      /** *Words* that reached the reader — not the round size. Speed ends on
       *  a clock with cards still in the deck, and Collocations drops any
       *  word it cannot cut a usable blank from. */
      asked: number;
      /** *Answers given.* Equal to `asked` in the three card games, higher in
       *  Match and Memory where a wrong pair buys another go. */
      attempts: number;
      right: number;
      score?: number;
    }): RoundReceipt => {
      const clean: string[] = [];
      for (const [key, headword] of hits.current) {
        if (!misses.current.has(key)) clean.push(headword);
      }
      return practiceRound({
        game,
        focus: focusId,
        length,
        asked,
        attempts,
        right,
        correct: clean,
        score,
        entries: entriesRef.current,
      });
    },
    [game, focusId, length],
  );

  // One object for the life of the round. The games hang their `finish`
  // callbacks and timer effects off this value, so it must be referentially
  // stable: a fresh literal each render re-armed the Speed Round countdown on
  // every answer, dropping the elapsed fraction of each second and running a
  // "60s" round about a third long.
  return useMemo(
    () => ({ hit, miss, reset, missed, counts, close }),
    [hit, miss, reset, missed, counts, close],
  );
}

/**
 * Where this round sits in the day.
 *
 * The one line that turns a round into part of something. Before the games
 * wrote anything there was nothing true to put here: every round was the first
 * round, forever.
 *
 * The streak is left off below two days rather than shown as "1-day streak". A
 * streak of one is not a streak, it is today, and printing it is how an app
 * teaches a reader that its numbers are decoration.
 */
export function roundFootnote({
  rounds,
  drilled,
  streak,
}: {
  rounds: number;
  drilled: number;
  streak: number;
}): string {
  const parts = [
    `${ordinal(rounds)} round today`,
    `${drilled.toLocaleString("en-US")} ${drilled === 1 ? "word" : "words"}`,
  ];
  if (streak >= 2) parts.push(`${streak}-day streak`);
  return parts.join(" · ");
}

function ordinal(n: number): string {
  // 11th, 12th and 13th break the last-digit rule, which is exactly the run a
  // keen reader gets to on a quiet afternoon.
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const map: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
  return `${n}${map[n % 10] ?? "th"}`;
}

/**
 * What the reader was averaging before this round — the line under the ring.
 *
 * Returns undefined on a first ever round, so the caller renders nothing
 * rather than a placeholder: there is no week to compare against yet, and a
 * benchmark equal to the score it is benchmarking teaches the reader that the
 * app's numbers are decoration.
 *
 * "Recent" rather than "this week" deliberately. The figure is the trailing
 * seven days *up to but not including* this round, and naming a window it does
 * not exactly cover would be a small lie in a place the app is otherwise
 * careful.
 */
export function accuracyBenchmark(accuracy: number | null): string | undefined {
  return accuracy === null
    ? undefined
    : `Your recent average: ${Math.round(accuracy * 100)}%`;
}

/** Round accuracy as a whole percent; an untouched round reads 100%. */
export function accuracyOf(correct: number, asked: number): number {
  return asked ? Math.round((correct / asked) * 100) : 100;
}
