"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { LayoutGrid } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  buildMatchBoards,
  buildMemoryDeck,
  pickGameWords,
  type MemoryTile,
} from "@/lib/vocab/games";
import {
  focusSnapshot,
  ROUND as ROUND_BY_LENGTH,
  serverFocusSnapshot,
  subscribeFocus,
} from "@/lib/vocab/focus";
import type { RoundReceipt } from "@/lib/vocab/practice";
import { markSeen, readSeen } from "@/lib/vocab/seen";
import type { Word } from "../data";
import { focusTitle, sessionTopic } from "../focus-sets";
import {
  FocusEmpty,
  GameResults,
  accuracyBenchmark,
  roundFootnote,
  useGameProgress,
  useRoundLog,
} from "../game-kit";
import {
  FullBleed,
  ProgressRail,
  SessionExit,
  SessionTopBar,
  Spinner,
} from "../session-chrome";
import { useFocusPool } from "../word-pool";

/**
 * Memory — the pairs, face down.
 *
 * Five words and five meanings on ten tiles, all hidden. Turn two over; keep
 * them if they belong together. Match asks the same question with everything
 * on screen, which makes it a scanning puzzle; hiding the board turns it into
 * a rehearsal one — the learner has to hold "tile 7 is *ubiquitous*" in mind
 * while they look for its meaning, and holding a word in mind is the thing
 * that files it away.
 *
 * **The board must not move.** Tiles are a fixed height and their text is
 * clipped rather than allowed to reflow: a grid that grows when a long
 * definition is turned over shifts every tile below it, which destroys exactly
 * the spatial memory the game is built on. The clipped tail is not lost — the
 * strip under the board carries the full text of whatever is face up, which is
 * also what makes the game readable on a phone.
 *
 * **A wrong pair costs the word, not the round**, as in Match: the miss puts
 * that word back in the review queue and turns the tiles back over. There is
 * no life counter and no way to lose a board.
 */

/** Rotation log this game keeps — see lib/vocab/seen. */
const GAME = "memory" as const;

const PER_BOARD = 5;
/** How long a wrong pair stays face up before turning back. */
const FLIP_BACK_MS = 950;
/** How long a found pair is celebrated before the board settles. */
const SETTLE_MS = 450;

export function MemoryClient() {
  const focus = useSyncExternalStore(
    subscribeFocus,
    focusSnapshot,
    serverFocusSnapshot,
  );
  const {
    entries,
    loading: progressLoading,
    penalise,
    flushProgress,
  } = useGameProgress();
  // No wider corpus here: every meaning on a board belongs to a word on the
  // same board, so this game has no distractors to draw from outside the focus.
  const { pool, isPro, loading: poolLoading } = useFocusPool(focus.id, entries);
  const boardCount = ROUND_BY_LENGTH.memory[focus.length];
  const log = useRoundLog(GAME, focus.id, focus.length, entries);
  const loading = poolLoading || progressLoading;

  // See match-client: read at deal time so a rating cannot redeal the board.
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const [boards, setBoards] = useState<Array<Array<MemoryTile<Word>>>>([]);
  const [boardIndex, setBoardIndex] = useState(0);
  /** Tile ids currently face up — never more than two. */
  const [flipped, setFlipped] = useState<string[]>([]);
  /** Pair ids already found on this board. */
  const [found, setFound] = useState<Set<string>>(new Set());
  const [pairs, setPairs] = useState(0);
  const [misses, setMisses] = useState(0);
  const [done, setDone] = useState<RoundReceipt | null>(null);
  const [ready, setReady] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);
  const seeded = useRef(false);
  const timers = useRef<number[]>([]);
  /**
   * Wrong turns, mirrored out of state.
   *
   * The round is closed from inside a nested timer whose closure captured
   * `misses` at the moment the *last pair* was made — one turn stale by
   * construction. The round log cannot answer it either: it dedupes by word,
   * and a board can be wrong about the same word three times.
   */
  const wrongTurns = useRef(0);

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);

  const deal = useCallback(() => {
    clearTimers();
    log.reset();
    wrongTurns.current = 0;
    const picked = pickGameWords(
      pool,
      entriesRef.current,
      PER_BOARD * boardCount,
      { seen: readSeen(GAME) },
    );
    const dealt = buildMatchBoards(picked, PER_BOARD).slice(0, boardCount);
    markSeen(GAME, dealt.flat().map((w) => w.word));
    setBoards(dealt.map((b) => buildMemoryDeck(b)));
    setBoardIndex(0);
    setFlipped([]);
    setFound(new Set());
    setPairs(0);
    setMisses(0);
    setDone(null);
    setElapsed(0);
    startedAt.current = Date.now();
    setReady(true);
  }, [pool, boardCount, clearTimers, log]);

  useEffect(() => {
    if (loading || seeded.current) return;
    seeded.current = true;
    deal();
  }, [loading, deal]);

  useEffect(() => {
    if (done) {
      clearTimers();
      void flushProgress();
    }
  }, [done, clearTimers, flushProgress]);

  useEffect(() => clearTimers, [clearTimers]);

  // Memoised, not `boards[boardIndex] ?? []`: the `??` allocates a fresh array
  // on every render, which would rebuild `byId` — and `turn` with it — each
  // time the caption strip changes.
  const tiles = useMemo(
    () => boards[boardIndex] ?? [],
    [boards, boardIndex],
  );
  const totalPairs = boards.length * PER_BOARD;

  const byId = useMemo(() => new Map(tiles.map((t) => [t.id, t])), [tiles]);

  /** The word whose meaning is face up, for the caption strip. */
  const showing = useMemo(() => {
    for (const id of flipped) {
      const t = byId.get(id);
      if (t?.face === "meaning") return t;
    }
    return null;
  }, [flipped, byId]);

  const turn = useCallback(
    (id: string) => {
      const tile = byId.get(id);
      if (!tile || done) return;
      if (found.has(tile.pairId)) return;
      if (flipped.includes(id) || flipped.length >= 2) return;

      const next = [...flipped, id];
      setFlipped(next);
      if (next.length < 2) return;

      const [a, b] = next.map((i) => byId.get(i)!);
      if (a.pairId === b.pairId) {
        setPairs((p) => p + 1);
        // Computed out here, not inside a state updater: an updater has to be
        // pure, and React calls it twice in development — scheduling the
        // board-advance timer from inside one would advance two boards.
        log.hit(a.w);
        const grown = new Set(found).add(a.pairId);
        timers.current.push(
          window.setTimeout(() => {
            setFound(grown);
            setFlipped([]);
            if (grown.size < PER_BOARD) return;
            // Board cleared: step on, or end the round on the last one.
            timers.current.push(
              window.setTimeout(() => {
                if (boardIndex + 1 >= boards.length) {
                  setElapsed(
                    Math.round((Date.now() - startedAt.current) / 1000),
                  );
                  const dealt = boards.length * PER_BOARD;
                  setDone(
                    log.close({
                      asked: dealt,
                      // Turns that landed. A board is always cleared, so pairs
                      // over pairs is not a figure that can move.
                      attempts: dealt + wrongTurns.current,
                      right: dealt,
                      score: dealt - wrongTurns.current,
                    }),
                  );
                  return;
                }
                setFound(new Set());
                setBoardIndex(boardIndex + 1);
              }, SETTLE_MS),
            );
          }, SETTLE_MS),
        );
        return;
      }

      setMisses((m) => m + 1);
      wrongTurns.current += 1;
      // One penalty per wrong turn, on the word the learner was hunting for.
      penalise(a.w.word);
      log.miss(a.w);
      timers.current.push(
        window.setTimeout(() => setFlipped([]), FLIP_BACK_MS),
      );
    },
    [byId, done, found, flipped, boardIndex, boards, penalise, log],
  );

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
        <FocusEmpty
          icon={<LayoutGrid className="h-8 w-8" strokeWidth={2} />}
          focusTitle={focusTitle(focus.id)}
          need={PER_BOARD}
        />
      </SessionExit>
    );
  }

  const wrongPair =
    flipped.length === 2 &&
    byId.get(flipped[0])?.pairId !== byId.get(flipped[1])?.pairId;

  return (
    <FullBleed>
      <SessionTopBar closeLabel="Close memory" topic={sessionTopic(focus.id)}>
        <ProgressRail percent={(pairs / totalPairs) * 100} />
        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground/70">
          {pairs}/{totalPairs}
        </span>
      </SessionTopBar>

      <div
        className="flex flex-1 flex-col items-center justify-center px-4 py-6"
        aria-hidden={done ? true : undefined}
        inert={done !== null}
      >
        <div className="w-full max-w-2xl">
          <p className="mb-4 text-center text-[11px] font-bold uppercase tracking-widest text-indigo-600">
            Board {boardIndex + 1} of {boards.length} — find the pairs
          </p>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {tiles.map((tile) => {
              const isFound = found.has(tile.pairId);
              const isUp = isFound || flipped.includes(tile.id);
              const isWrong = wrongPair && flipped.includes(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => turn(tile.id)}
                  disabled={isUp || flipped.length >= 2}
                  aria-label={isUp ? tile.text : "Face-down tile"}
                  className={cn(
                    // Fixed height on purpose — see the header. A tile that
                    // grows to fit its text moves every tile below it.
                    "flex h-24 items-center justify-center overflow-hidden rounded-xl border p-2 text-center transition-all sm:h-28",
                    !isUp &&
                      "cursor-pointer border-border bg-white hover:border-indigo-400 active:scale-[0.97]",
                    isUp && !isFound && !isWrong && "border-indigo-400 bg-indigo-50/60",
                    isFound && "border-emerald-500 bg-emerald-50",
                    isWrong && "animate-[shake_0.4s_ease-in-out] border-coral bg-coral/5",
                  )}
                >
                  {!isUp ? (
                    <span
                      aria-hidden
                      className="text-2xl font-bold text-indigo-300"
                    >
                      ?
                    </span>
                  ) : tile.face === "word" ? (
                    <span
                      className={cn(
                        "text-sm font-bold leading-tight",
                        isFound ? "text-emerald-700" : "text-foreground",
                      )}
                    >
                      {tile.text}
                    </span>
                  ) : (
                    <span
                      className={cn(
                        "line-clamp-5 text-[11px] leading-tight",
                        isFound ? "text-emerald-700" : "text-muted-foreground",
                      )}
                    >
                      {tile.text}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* The caption strip. A tile clips its text so the grid cannot move;
              this is where the clipped tail goes, and it is what makes the
              board readable at 360px. Reserved height, so it does not shift
              the grid when it fills. */}
          <div className="mt-4 flex min-h-[3.25rem] items-center justify-center rounded-xl bg-secondary/40 px-4 py-3">
            <p
              className="text-center text-xs leading-relaxed text-muted-foreground"
              aria-live="polite"
            >
              {showing?.text ?? "Turn over two tiles."}
            </p>
          </div>

          <p className="mt-4 text-center text-[11px] text-muted-foreground/55">
            Holding a word in mind while you hunt for its meaning is what files
            it away. Anything you miss comes back in your next review session.
          </p>
        </div>
      </div>

      {done && (
        <GameResults
          title={misses === 0 ? "Cleared, no misses" : "Board cleared"}
          blurb="Every pair on every board. Anything you turned over wrongly is back in your review queue."
          // Turns that landed, not pairs over pairs — a board is always
          // cleared, so the second could never drop below 100%.
          accuracy={
            (boards.length * PER_BOARD) /
            Math.max(1, boards.length * PER_BOARD + misses)
          }
          benchmark={accuracyBenchmark(done.priorAccuracy)}
          stats={[
            { value: String(pairs), label: "Pairs" },
            { value: String(misses), label: "Wrong turns" },
            // Time stays on the board, because it is the figure a reader
            // actually races on even though the record cannot rank it.
            { value: `${elapsed}s`, label: "Time" },
          ]}
          missed={log.missed()}
          footnote={roundFootnote(done)}
          personalBest={done.isBest && misses === 0}
          from={GAME}
          replayLabel="New board"
          onReplay={deal}
          isPro={isPro}
        />
      )}
    </FullBleed>
  );
}
