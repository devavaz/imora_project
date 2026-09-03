"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ArrowRight, Check, Scale, X } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  buildVerdictItems,
  pickGameWords,
  type VerdictItem,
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
  BTN_PRIMARY,
  FullBleed,
  ProgressRail,
  SessionExit,
  SessionTopBar,
  Spinner,
} from "../session-chrome";
import { useFocusPool } from "../word-pool";

/**
 * True or False — is that what it means?
 *
 * A word, a definition, and two buttons. It is the shortest loop in the app:
 * no options to read, no typing, no grid to scan, so a learner gets through
 * three or four times as many words a minute as any other game here. That
 * volume is the reason it exists — recognition needs repetition more than it
 * needs difficulty, and a game cheap enough to play in a queue gets played.
 *
 * Half the cards are lies, exactly, and that is enforced by construction
 * rather than left to chance — see `buildVerdictItems`, which also explains
 * why nothing on this screen is masked when every other game masks.
 *
 * **A wrong call stops the round and shows the truth.** Being told "no" and
 * moved on teaches nothing; the correction is the entire value of getting one
 * wrong, so the card stays up with the real meaning on it until the learner
 * moves on themselves.
 */

/** Rotation log this game keeps — see lib/vocab/seen. */
const GAME = "true-false" as const;

/** The fewest words that can make a round: a lie needs a *borrowed* meaning,
 *  so a pool of one has nothing to borrow from. */
const MIN_POOL = 4;
/** How long a right call sits on screen before the next card. */
const ADVANCE_MS = 600;

export function TrueFalseClient() {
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
  const size = ROUND_BY_LENGTH["true-false"][focus.length];
  const log = useRoundLog(GAME, focus.id, focus.length, entries);
  const loading = poolLoading || progressLoading;

  // See match-client: read at deal time so a rating cannot redeal the round.
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const [items, setItems] = useState<Array<VerdictItem<Word>>>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [correct, setCorrect] = useState(0);
  const [missed, setMissed] = useState(0);
  const [done, setDone] = useState<RoundReceipt | null>(null);
  const [ready, setReady] = useState(false);
  const seeded = useRef(false);
  const advanceTimer = useRef<number | null>(null);

  const deal = useCallback(() => {
    log.reset();
    const chosen = pickGameWords(pool, entriesRef.current, size * 3, {
      seen: readSeen(GAME),
    });
    // Cards from the focus, borrowed definitions from the whole accessible
    // corpus — see `useFocusPool`. A lie cut from the same 38-word deck is
    // answerable by elimination once the deck has been round once.
    const round = buildVerdictItems(chosen, corpus, size);
    markSeen(GAME, round.map((i) => i.w.word));
    setItems(round);
    setIndex(0);
    setAnswer(null);
    setCorrect(0);
    setMissed(0);
    setDone(null);
    setReady(true);
  }, [pool, corpus, size, log]);

  useEffect(() => {
    if (loading || seeded.current) return;
    seeded.current = true;
    deal();
  }, [loading, deal]);

  useEffect(() => {
    if (done) void flushProgress();
  }, [done, flushProgress]);

  // A pending auto-advance must not fire into an unmounted round.
  useEffect(
    () => () => {
      if (advanceTimer.current !== null) window.clearTimeout(advanceTimer.current);
    },
    [],
  );

  const item = items[index];

  const next = useCallback(() => {
    // A correct call auto-advances on a timer, and Enter/Space advance by hand.
    // Whichever fires first owns the move: without cancelling the other, a
    // keypress inside the 600ms window advanced twice — one card was never
    // shown, and on the last card the round was written to the log twice.
    if (advanceTimer.current !== null) {
      window.clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
    // The last card stays under the overlay rather than being wiped.
    if (index + 1 >= items.length) {
      // One card, one call: words reached and answers given are the same.
      const { right } = log.counts();
      setDone(
        log.close({ asked: items.length, attempts: items.length, right, score: right }),
      );
      return;
    }
    setAnswer(null);
    setIndex((i) => i + 1);
  }, [index, items.length, log]);

  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  const call = useCallback(
    (said: boolean) => {
      if (!item || answer !== null) return;
      setAnswer(said);
      if (said === item.isTrue) {
        log.hit(item.w);
        setCorrect((c) => c + 1);
        advanceTimer.current = window.setTimeout(() => {
          advanceTimer.current = null;
          nextRef.current();
        }, ADVANCE_MS);
        return;
      }
      setMissed((m) => m + 1);
      penalise(item.w.word);
      log.miss(item.w);
    },
    [item, answer, penalise, log],
  );

  // Two buttons deserve two keys. Left/right map to the on-screen order.
  useEffect(() => {
    if (!item || done) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (answer !== null) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          next();
        }
        return;
      }
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "n") {
        e.preventDefault();
        call(false);
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "y") {
        e.preventDefault();
        call(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, done, answer, call, next]);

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
          icon={<Scale className="h-8 w-8" strokeWidth={2} />}
          focusTitle={focusTitle(focus.id)}
          need={MIN_POOL}
        />
      </SessionExit>
    );
  }

  const answered = answer !== null;
  const gotIt = answered && item && answer === item.isTrue;

  return (
    <FullBleed>
      <SessionTopBar closeLabel="Close true or false" topic={sessionTopic(focus.id)}>
        <ProgressRail percent={(index / items.length) * 100} />
        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground/70">
          {correct}/{items.length}
        </span>
      </SessionTopBar>

      <div
        className="flex flex-1 flex-col items-center justify-center px-4 py-6"
        aria-hidden={done ? true : undefined}
        inert={done !== null}
      >
        {item && (
          <div className="w-full max-w-lg">
            <p className="mb-4 text-center text-[11px] font-bold uppercase tracking-widest text-pink-600">
              Does it mean this?
            </p>

            <div
              className={cn(
                "rounded-2xl bg-white p-6 text-center ring-1 transition-colors sm:p-8",
                !answered && "ring-border",
                answered && gotIt && "ring-emerald-500",
                answered && !gotIt && "ring-coral",
              )}
            >
              <p className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {item.w.word}
              </p>
              <p className="mt-1 text-xs italic text-muted-foreground/70">
                {item.w.pos}
              </p>
              <div className="mx-auto my-5 h-px w-10 bg-border" />
              <p className="text-base leading-relaxed text-muted-foreground">
                {item.shown}
              </p>
            </div>

            {!answered ? (
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => call(false)}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-border bg-white px-4 py-4 text-sm font-bold text-foreground transition-all hover:border-coral hover:text-coral active:scale-[0.98]"
                >
                  <X className="h-5 w-5" strokeWidth={2.5} />
                  No
                </button>
                <button
                  type="button"
                  onClick={() => call(true)}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-border bg-white px-4 py-4 text-sm font-bold text-foreground transition-all hover:border-emerald-500 hover:text-emerald-600 active:scale-[0.98]"
                >
                  <Check className="h-5 w-5" strokeWidth={2.5} />
                  Yes
                </button>
              </div>
            ) : (
              <div className="mt-5">
                {/* Right calls need no words — the ring already said so, and
                    the next card is 600ms away. A wrong call gets the
                    correction, which is the only reason to have got it wrong. */}
                {!gotIt && (
                  <div className="rounded-xl border border-coral/30 bg-coral/5 p-4 text-sm leading-relaxed">
                    {item.isTrue ? (
                      <p className="text-muted-foreground">
                        That{" "}
                        <strong className="text-foreground">is</strong> what{" "}
                        <strong className="text-foreground">
                          {item.w.word}
                        </strong>{" "}
                        means.
                      </p>
                    ) : (
                      <>
                        <p className="text-muted-foreground">
                          That is{" "}
                          <strong className="text-foreground">
                            {item.owner}
                          </strong>
                          .
                        </p>
                        <p className="mt-2 text-muted-foreground">
                          <strong className="text-foreground">
                            {item.w.word}
                          </strong>{" "}
                          means {item.w.definition}
                        </p>
                      </>
                    )}
                  </div>
                )}
                {!gotIt && (
                  <button
                    type="button"
                    onClick={next}
                    className={cn(BTN_PRIMARY, "mt-3 w-full")}
                  >
                    Next word
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            <p className="mt-4 text-center text-[11px] text-muted-foreground/55">
              Half of these are wrong on purpose. Anything you miss comes back
              in your next review session.
            </p>
          </div>
        )}
      </div>

      {done && (
        <GameResults
          title={correct === items.length ? "Not one slipped past" : "Round over"}
          blurb="Half of those were lies. Telling a near-miss meaning from the real one is what keeps a word from drifting. Anything you missed is back in your review queue."
          accuracy={items.length ? correct / items.length : 1}
          benchmark={accuracyBenchmark(done.priorAccuracy)}
          stats={[
            { value: String(correct), label: "Called right" },
            { value: String(missed), label: "Missed" },
            { value: String(done.best), label: "Record" },
          ]}
          missed={log.missed()}
          footnote={roundFootnote(done)}
          personalBest={done.isBest && correct > 0}
          from={GAME}
          replayLabel="New cards"
          onReplay={deal}
          isPro={isPro}
        />
      )}
    </FullBleed>
  );
}
