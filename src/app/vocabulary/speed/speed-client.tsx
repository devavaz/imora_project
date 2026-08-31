"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Zap } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  focusSnapshot,
  ROUND as ROUND_BY_LENGTH,
  serverFocusSnapshot,
  subscribeFocus,
} from "@/lib/vocab/focus";
import { buildQuizItems, pickGameWords, type QuizItem } from "@/lib/vocab/games";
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
 * Speed Round — how fast can you recognise it?
 *
 * The question is the plainest one the corpus can ask: a definition and four
 * headwords. All of the difficulty is in the clock, which is the point. The
 * other games test whether the learner *can* retrieve a word; this one tests
 * whether they can do it without stopping to think, which is the difference
 * between a word they have revised and a word they own. Sixty seconds is long
 * enough to find a rhythm and short enough that a bad round costs nothing.
 *
 * **The round is over when the clock says so, not when the deck runs out.** It
 * deals far more questions than a good run gets through, so the score is a
 * measure of pace rather than of deck length — and a learner who answers
 * everything before the buzzer has genuinely beaten it.
 *
 * A miss costs the streak and nothing else: it does not stop the clock, and it
 * does not end the round. Sudden death would make the safe play "read slowly",
 * which is the one habit this game exists to break.
 */

/** Rotation log this game keeps — see lib/vocab/seen. */
const GAME = "speed" as const;

/**
 * How many cards to cut for a clock of `seconds`.
 *
 * Half a card a second, which is roughly twice what a strong run gets through
 * — deliberately, because the round has to be able to *not* end in a beaten
 * deck. Derived from the clock rather than fixed so a 90-second round cannot
 * run out of questions at 62 seconds and hand the reader an early "whole deck,
 * beaten" that the length setting bought them.
 */
const deckFor = (seconds: number) => Math.round(seconds / 2);
/** Dealt per round — more than a strong run answers, on purpose (see above). */
const OPTIONS = 4;
/** How long a verdict sits on screen: long enough to read, short enough to run. */
const HOLD_RIGHT_MS = 320;
const HOLD_WRONG_MS = 1100;

export function SpeedClient() {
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
  const {
    pool,
    corpus,
    isPro,
    loading: poolLoading,
  } = useFocusPool(focus.id, entries);
  const seconds = ROUND_BY_LENGTH.speed[focus.length];
  const log = useRoundLog(GAME, focus.id, focus.length, entries);
  const loading = poolLoading || progressLoading;

  // See match-client: read at deal time so a rating cannot redeal the round.
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const [items, setItems] = useState<Array<QuizItem<Word>>>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [missed, setMissed] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  // Annotated: `ROUND` is `as const`, so `seconds` is a literal union and an
  // inferred state would refuse to hold 59.
  const [timeLeft, setTimeLeft] = useState<number>(seconds);
  const [done, setDone] = useState<RoundReceipt | null>(null);
  const [ready, setReady] = useState(false);
  const seeded = useRef(false);
  const timers = useRef<number[]>([]);
  /** Whether this round has already been written. See `finish`. */
  const closed = useRef(false);

  /** Drop any pending advance, so a finished round cannot step itself on. */
  /**
   * End the round, exactly once.
   *
   * Two things can end it — the buzzer and the last card — and on a well-timed
   * final answer both fire in the same beat. The guard is what stops the round
   * being written twice, which would double the day's tally and hand out a
   * second personal best for the same run. It is also what makes this safe to
   * call from a `setInterval` under React's development double-invoke.
   *
   * The tally comes from the round log rather than from `correct`/`missed`:
   * this is called from a timer whose closure captured those a minute ago,
   * where the log is a ref and is always current. Speed asks each word once, so
   * its two counts are the round's own.
   */
  const finish = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    const { right, wrong } = log.counts();
    setDone(
      log.close({ asked: right + wrong, attempts: right + wrong, right, score: right }),
    );
  }, [log]);

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);

  const deal = useCallback(() => {
    clearTimers();
    log.reset();
    closed.current = false;
    const size = deckFor(seconds);
    const chosen = pickGameWords(pool, entriesRef.current, size * 2, {
      seen: readSeen(GAME),
    });
    // Questions from the focus, distractors from the whole accessible corpus —
    // see `useFocusPool`. Four options drawn from a 38-word deck would start
    // repeating inside a round, and from a six-word Weak set the answer would
    // be one of the six the reader already knows are in play.
    const round = buildQuizItems(chosen, corpus, size, OPTIONS);
    markSeen(GAME, round.map((i) => i.w.word));
    setItems(round);
    setIndex(0);
    setPicked(null);
    setCorrect(0);
    setMissed(0);
    setStreak(0);
    setBest(0);
    setTimeLeft(seconds);
    setDone(null);
    setReady(true);
  }, [pool, corpus, seconds, clearTimers, log]);

  useEffect(() => {
    if (loading || seeded.current) return;
    seeded.current = true;
    deal();
  }, [loading, deal]);

  // The countdown. A tick re-renders four buttons and a rail, which is cheap —
  // this is deliberately not the exam clock (see components/exam/exam-clock),
  // whose whole job is keeping a 40-question tree off the render path.
  useEffect(() => {
    if (!ready || done) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          window.clearInterval(id);
          // Outside the updater: an updater must be pure and React calls it
          // twice in development, where `finish` writes to storage.
          queueMicrotask(finish);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [ready, done, finish]);

  useEffect(() => {
    if (done) {
      clearTimers();
      void flushProgress();
    }
  }, [done, clearTimers, flushProgress]);

  useEffect(() => clearTimers, [clearTimers]);

  const item = items[index];

  const advance = useCallback(() => {
    // Answering the whole deck before the buzzer ends the round early. Read
    // off `index` rather than from inside a `setIndex` updater: an updater has
    // to be pure, and React calls it twice in development.
    if (index + 1 >= items.length) {
      finish();
      return;
    }
    setPicked(null);
    setIndex(index + 1);
  }, [index, items.length, finish]);

  const choose = useCallback(
    (option: string) => {
      if (!item || picked || done) return;
      setPicked(option);

      if (option.toLowerCase() === item.w.word.toLowerCase()) {
        log.hit(item.w);
        setCorrect((c) => c + 1);
        setStreak((s) => {
          const next = s + 1;
          setBest((b) => Math.max(b, next));
          return next;
        });
        timers.current.push(window.setTimeout(advance, HOLD_RIGHT_MS));
        return;
      }

      setMissed((m) => m + 1);
      setStreak(0);
      penalise(item.w.word);
      log.miss(item.w);
      timers.current.push(window.setTimeout(advance, HOLD_WRONG_MS));
    },
    [item, picked, done, penalise, advance, log],
  );

  if (loading || !ready) {
    return (
      <FullBleed center>
        <Spinner />
      </FullBleed>
    );
  }

  if (items.length === 0) {
    return (
      <SessionExit>
        <FocusEmpty
          icon={<Zap className="h-8 w-8" strokeWidth={2} />}
          focusTitle={focusTitle(focus.id)}
          need={OPTIONS}
        />
      </SessionExit>
    );
  }

  const answered = picked !== null;
  const asked = correct + missed;
  const low = timeLeft <= 10;

  return (
    <FullBleed>
      <SessionTopBar closeLabel="Close speed round" topic={sessionTopic(focus.id)}>
        <ProgressRail percent={(timeLeft / seconds) * 100} />
        <span
          className={cn(
            "shrink-0 font-mono text-sm font-bold tabular-nums transition-colors",
            low ? "text-coral" : "text-muted-foreground/70",
          )}
          // The clock is the round; a screen reader should hear it wind down.
          aria-live={low ? "assertive" : "off"}
        >
          {timeLeft}s
        </span>
      </SessionTopBar>

      <div
        className="flex flex-1 flex-col items-center justify-center px-4 py-6"
        aria-hidden={done ? true : undefined}
        inert={done !== null}
      >
        {item && (
          <div className="w-full max-w-lg">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-widest text-coral">
                Which word means this?
              </p>
              {/* The streak is the score that moves. Shown only once it is one,
                  so a fresh round is not decorated with a zero. */}
              {streak > 1 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-coral/10 px-2.5 py-1 text-[11px] font-bold tabular-nums text-coral">
                  <Zap className="h-3 w-3" strokeWidth={2.5} />
                  {streak} in a row
                </span>
              )}
            </div>

            <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-border sm:p-8">
              <p className="text-lg leading-relaxed text-foreground sm:text-xl">
                {item.clue}
              </p>
              <p className="mt-3 text-xs italic text-muted-foreground/70">
                {item.w.pos}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {item.options.map((option) => {
                const isAnswer =
                  option.toLowerCase() === item.w.word.toLowerCase();
                const isPicked = picked === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => choose(option)}
                    disabled={answered}
                    className={cn(
                      "rounded-xl border px-4 py-3.5 text-sm font-semibold transition-all",
                      !answered &&
                        "cursor-pointer border-border bg-white text-foreground hover:border-coral/60 active:scale-[0.98]",
                      answered &&
                        isAnswer &&
                        "border-emerald-500 bg-emerald-50 text-emerald-700",
                      answered &&
                        isPicked &&
                        !isAnswer &&
                        "animate-[shake_0.4s_ease-in-out] border-coral bg-coral/5 text-coral",
                      answered &&
                        !isAnswer &&
                        !isPicked &&
                        "border-border bg-white text-muted-foreground/40",
                    )}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            <p className="mt-4 text-center text-[11px] text-muted-foreground/55">
              Answer on instinct — the clock is the whole difficulty. Anything
              you miss comes back in your next review session.
            </p>
          </div>
        )}
      </div>

      {done && (
        <GameResults
          title={
            asked === 0
              ? "Time"
              : correct === items.length
                ? "Whole deck, beaten"
                : `${correct} in ${seconds} seconds`
          }
          blurb="Recognising a word without stopping to think is the difference between one you have revised and one you own. Anything you missed is back in your review queue."
          accuracy={asked ? correct / asked : 1}
          benchmark={accuracyBenchmark(done.priorAccuracy)}
          stats={[
            { value: String(correct), label: "Right" },
            { value: String(best), label: "Best streak" },
            { value: String(done.best), label: "Record" },
          ]}
          missed={log.missed()}
          footnote={roundFootnote(done)}
          // Ranked on words answered right, within this focus *and* this
          // clock — a best set over 90 seconds is unbeatable in 45.
          personalBest={done.isBest && correct > 0}
          from={GAME}
          replayLabel="Race again"
          onReplay={deal}
          isPro={isPro}
        />
      )}
    </FullBleed>
  );
}
