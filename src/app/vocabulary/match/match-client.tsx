"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { buildMatchBoards, pickGameWords, shuffle } from "@/lib/vocab/games";
import { markSeen, readSeen } from "@/lib/vocab/seen";
import type { Word } from "../data";
import { GameResults, accuracyOf, useGameProgress } from "../game-kit";
import {
  EmptyState,
  FullBleed,
  ProgressRail,
  SessionExit,
  SessionTopBar,
  Spinner,
} from "../session-chrome";
import { useWordPool } from "../word-pool";

/**
 * Match — recognition, against the clock.
 *
 * Five words and their five definitions, shuffled apart: tap a word, tap the
 * meaning it belongs to. Two boards make a round of ten pairs.
 *
 * **Chips over a two-column grid.** The obvious build is words down the left,
 * definitions down the right, joined by eye. It falls apart on a phone — a
 * definition is a full clause, so the right column wraps to four lines while
 * the left is mostly white space. A wrapped row of word chips over a list of
 * meanings is the same puzzle, reads at 360px, and puts the five candidates
 * where the thumb already is.
 *
 * **A miss costs the word, not the round.** Getting a pair wrong pulls that
 * word back into the review queue (see `useGameProgress`); it does not end the
 * board or dock a score. The clock keeps the pace honest, it does not punish.
 */

/** Rotation log this game keeps — see lib/vocab/seen. */
const GAME = "match" as const;

const PER_BOARD = 5;
const BOARDS = 2;
/** How long a wrong pair stays lit before the board resets. */
const FLASH_MS = 420;

type Wrong = { chip: string; meaning: string };

export function MatchClient() {
  const { words, isPro, loading: poolLoading } = useWordPool();
  const {
    entries,
    loading: progressLoading,
    penalise,
    flushProgress,
  } = useGameProgress();
  const loading = poolLoading || progressLoading;

  // Read at deal time, never a dependency: a rating mid-round must not redeal
  // the board underneath the learner, and a `deal` that closed over the empty
  // first-render map would stop preferring words they have actually met.
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const [boards, setBoards] = useState<Word[][]>([]);
  const [boardIndex, setBoardIndex] = useState(0);
  const [meanings, setMeanings] = useState<Word[]>([]);
  const [solved, setSolved] = useState<Set<string>>(new Set());
  const [pickedWord, setPickedWord] = useState<string | null>(null);
  const [pickedMeaning, setPickedMeaning] = useState<string | null>(null);
  const [wrong, setWrong] = useState<Wrong | null>(null);
  const [matched, setMatched] = useState(0);
  const [misses, setMisses] = useState(0);
  const [done, setDone] = useState(false);
  const [ready, setReady] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);
  const seeded = useRef(false);

  const deal = useCallback(() => {
    const picked = pickGameWords(words, entriesRef.current, PER_BOARD * BOARDS, {
      seen: readSeen(GAME),
    });
    const dealt = buildMatchBoards(picked, PER_BOARD);
    // Only what is actually on the boards counts as asked — a short tail that
    // never reached one should stay in rotation.
    markSeen(GAME, dealt.flat().map((w) => w.word));
    setBoards(dealt);
    setBoardIndex(0);
    setMeanings(dealt.length ? shuffle(dealt[0]) : []);
    setSolved(new Set());
    setPickedWord(null);
    setPickedMeaning(null);
    setWrong(null);
    setMatched(0);
    setMisses(0);
    setDone(false);
    setElapsed(0);
    startedAt.current = Date.now();
    setReady(true);
  }, [words]);

  useEffect(() => {
    if (loading || seeded.current) return;
    seeded.current = true;
    deal();
  }, [loading, deal]);

  // The clock drives the header read-out only, and the board is five rows — a
  // re-render a second costs nothing here.
  useEffect(() => {
    if (done || !ready) return;
    const t = window.setInterval(
      () => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)),
      1000,
    );
    return () => window.clearInterval(t);
  }, [done, ready]);

  useEffect(() => {
    if (done) void flushProgress();
  }, [done, flushProgress]);

  const board = useMemo(() => boards[boardIndex] ?? [], [boards, boardIndex]);
  const total = boards.length * PER_BOARD;

  /** Resolve a chip against a meaning. Both are keyed by their headword. */
  const settle = useCallback(
    (chip: string, meaning: string) => {
      setPickedWord(null);
      setPickedMeaning(null);
      if (chip === meaning) {
        setMatched((m) => m + 1);
        setSolved((s) => new Set(s).add(chip));
        return;
      }
      setMisses((m) => m + 1);
      // The chip is the word they were placing; that is the one they missed.
      penalise(chip);
      setWrong({ chip, meaning });
      window.setTimeout(() => setWrong(null), FLASH_MS);
    },
    [penalise],
  );

  const chooseWord = useCallback(
    (w: Word) => {
      if (wrong || solved.has(w.word)) return;
      if (pickedMeaning === null) {
        setPickedWord((cur) => (cur === w.word ? null : w.word));
        return;
      }
      settle(w.word, pickedMeaning);
    },
    [wrong, solved, pickedMeaning, settle],
  );

  const chooseMeaning = useCallback(
    (w: Word) => {
      if (wrong || solved.has(w.word)) return;
      if (pickedWord === null) {
        setPickedMeaning((cur) => (cur === w.word ? null : w.word));
        return;
      }
      settle(pickedWord, w.word);
    },
    [wrong, solved, pickedWord, settle],
  );

  // Board cleared: hand over the next one, or end the round.
  useEffect(() => {
    if (done || board.length === 0 || solved.size < board.length) return;
    const t = window.setTimeout(() => {
      const next = boardIndex + 1;
      if (next >= boards.length) {
        setDone(true);
        return;
      }
      setBoardIndex(next);
      setMeanings(shuffle(boards[next]));
      setSolved(new Set());
    }, 520);
    return () => window.clearTimeout(t);
  }, [solved, board, boardIndex, boards, done]);

  if (loading || !ready) {
    return (
      <FullBleed center>
        <Spinner />
      </FullBleed>
    );
  }

  if (boards.length === 0) {
    return (
      <SessionExit>
        <EmptyState
          icon={<ArrowLeftRight className="h-8 w-8" strokeWidth={2} />}
          title="Not enough words to pair"
          body={`A board needs ${PER_BOARD} words. Open a deck or run today's session and they turn up here.`}
        />
      </SessionExit>
    );
  }

  return (
    <FullBleed>
      <SessionTopBar closeLabel="Close match">
        <ProgressRail percent={(matched / Math.max(1, total)) * 100} />
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="font-mono text-xs tabular-nums text-muted-foreground/70">
            {formatClock(elapsed)}
          </span>
          <span className="font-mono text-xs tabular-nums text-muted-foreground/70">
            {matched}/{total}
          </span>
        </div>
      </SessionTopBar>

      <div
        className="flex flex-1 flex-col items-center justify-center px-4 py-6"
        aria-hidden={done || undefined}
        inert={done}
      >
        <div className="w-full max-w-lg">
          <p className="mb-4 text-center text-[11px] font-semibold uppercase tracking-widest text-amber-600">
            Board {boardIndex + 1} of {boards.length}
          </p>

          <div className="mb-5 flex flex-wrap justify-center gap-2">
            {board.map((w) => {
              const isSolved = solved.has(w.word);
              const isWrong = wrong?.chip === w.word;
              return (
                <button
                  key={w.word}
                  type="button"
                  onClick={() => chooseWord(w)}
                  disabled={isSolved}
                  className={cn(
                    "rounded-full border px-3.5 py-2 text-sm font-semibold transition-all",
                    isSolved &&
                      "border-transparent bg-secondary/50 text-muted-foreground/40 line-through",
                    !isSolved && "cursor-pointer bg-white active:scale-[0.97]",
                    isWrong
                      ? "animate-[shake_0.4s_ease-in-out] border-coral text-coral"
                      : !isSolved &&
                          (pickedWord === w.word
                            ? "border-amber-500 text-amber-700 ring-2 ring-amber-500/25"
                            : "border-border text-foreground hover:border-amber-500/50"),
                  )}
                >
                  {w.word}
                </button>
              );
            })}
          </div>

          <ul className="space-y-2">
            {meanings.map((w) => {
              const isSolved = solved.has(w.word);
              const isWrong = wrong?.meaning === w.word;
              return (
                <li key={w.word}>
                  <button
                    type="button"
                    onClick={() => chooseMeaning(w)}
                    disabled={isSolved}
                    className={cn(
                      "w-full rounded-xl border px-4 py-3 text-left text-sm leading-snug transition-all",
                      isSolved
                        ? "border-emerald-500/40 bg-emerald-50/60 text-foreground/70"
                        : "cursor-pointer bg-white text-foreground/90 active:scale-[0.995]",
                      !isSolved &&
                        (isWrong
                          ? "animate-[shake_0.4s_ease-in-out] border-coral"
                          : pickedMeaning === w.word
                            ? "border-amber-500 ring-2 ring-amber-500/25"
                            : "border-border hover:border-amber-500/50"),
                    )}
                  >
                    {isSolved && (
                      <span className="mr-1.5 inline-flex items-center gap-1 font-semibold text-emerald-600">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        {w.word}
                      </span>
                    )}
                    {w.definition}
                  </button>
                </li>
              );
            })}
          </ul>

          <p className="mt-5 text-center text-[11px] text-muted-foreground/55">
            Tap a word, then the meaning it belongs to. Anything you miss comes
            back in your next review session.
          </p>
        </div>
      </div>

      {done && (
        <GameResults
          title={misses === 0 ? "Cleared, no misses" : "Round over"}
          blurb={`${total} pairs in ${formatClock(elapsed)}. Recognition is the easy half — the review session is where you have to produce them cold.`}
          stats={[
            { value: String(matched), label: "Paired" },
            { value: String(misses), label: "Misses" },
            {
              value: `${accuracyOf(matched, matched + misses)}%`,
              label: "First try",
            },
          ]}
          replayLabel="New board"
          onReplay={deal}
          isPro={isPro}
        />
      )}
    </FullBleed>
  );
}

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${`${s}`.padStart(2, "0")}`;
}
