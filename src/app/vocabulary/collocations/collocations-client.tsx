"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Link2 } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  buildCollocationItems,
  pickGameWords,
  type CollocationItem,
} from "@/lib/vocab/games";
import { markSeen, readSeen } from "@/lib/vocab/seen";
import type { Word } from "../data";
import { GameResults, accuracyOf, useGameProgress } from "../game-kit";
import {
  BTN_PRIMARY,
  EmptyState,
  FullBleed,
  ProgressRail,
  SessionExit,
  SessionTopBar,
  Spinner,
} from "../session-chrome";
import { useWordPool } from "../word-pool";

/**
 * Collocations — the partners.
 *
 * `substantial evidence`, not `substantial proof`. Every entry in the corpus
 * lists the words it is genuinely used with, so the question is cut from the
 * authored list: one of the word's own collocations with the word itself
 * blanked out — "___ the impact", "a ___ solution" — and four headwords to
 * choose between. It is the one game this corpus can play that a generic word
 * list cannot.
 *
 * **The distractors are checked against the pattern, not just the word.**
 * English collocation is many-to-many: "mitigate risk" and "substantial risk"
 * are both real, so offering *substantial* against "___ risk" would be a
 * second right answer. `buildCollocationItems` rules out any headword whose
 * own list satisfies the same blank — that check is what makes the questions
 * answerable, and it is only possible because the partnerships are authored
 * rather than inferred. A collocation that leaves no content word behind is
 * dropped outright: "and ___" is not a question.
 */

/** Rotation log this game keeps — see lib/vocab/seen. */
const GAME = "collocations" as const;

const ROUND = 10;
const OPTIONS = 4;
/** How long a correct pick sits on screen before the next phrase. */
const ADVANCE_MS = 900;

export function CollocationsClient() {
  const { words, isPro, loading: poolLoading } = useWordPool();
  const {
    entries,
    loading: progressLoading,
    penalise,
    flushProgress,
  } = useGameProgress();
  const loading = poolLoading || progressLoading;

  // See match-client: read at deal time so a rating cannot redeal the round.
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const [items, setItems] = useState<Array<CollocationItem<Word>>>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [missed, setMissed] = useState(0);
  const [done, setDone] = useState(false);
  const [ready, setReady] = useState(false);
  const seeded = useRef(false);

  const deal = useCallback(() => {
    const chosen = pickGameWords(words, entriesRef.current, ROUND * 2, {
      seen: readSeen(GAME),
    });
    // Distractors are drawn from the whole accessible corpus, not just the
    // ten words on deck — a pool of ten would keep offering the same four.
    const round = buildCollocationItems(chosen, words, ROUND, OPTIONS);
    // Words with no usable pattern were never asked; leave them in rotation.
    markSeen(GAME, round.map((i) => i.w.word));
    setItems(round);
    setIndex(0);
    setPicked(null);
    setCorrect(0);
    setMissed(0);
    setDone(false);
    setReady(true);
  }, [words]);

  useEffect(() => {
    if (loading || seeded.current) return;
    seeded.current = true;
    deal();
  }, [loading, deal]);

  useEffect(() => {
    if (done) void flushProgress();
  }, [done, flushProgress]);

  const item = items[index];

  const next = useCallback(() => {
    // The last phrase stays under the overlay rather than being wiped.
    if (index + 1 >= items.length) {
      setDone(true);
      return;
    }
    setPicked(null);
    setIndex((i) => i + 1);
  }, [index, items.length]);

  const choose = useCallback(
    (option: string) => {
      if (!item || picked) return;
      setPicked(option);
      if (option.toLowerCase() === item.w.word.toLowerCase()) {
        setCorrect((c) => c + 1);
        window.setTimeout(next, ADVANCE_MS);
        return;
      }
      setMissed((m) => m + 1);
      penalise(item.w.word);
    },
    [item, picked, penalise, next],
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
        <EmptyState
          icon={<Link2 className="h-8 w-8" strokeWidth={2} />}
          title="No partnerships to build yet"
          body="This game needs a few words with collocations to choose between. Open a deck or run today's session and they turn up here."
        />
      </SessionExit>
    );
  }

  const answered = picked !== null;
  const gotIt =
    answered && picked!.toLowerCase() === (item?.w.word.toLowerCase() ?? "");

  return (
    <FullBleed>
      <SessionTopBar closeLabel="Close collocations">
        <ProgressRail percent={(index / items.length) * 100} />
        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground/70">
          {correct}/{items.length}
        </span>
      </SessionTopBar>

      <div
        className="flex flex-1 flex-col items-center justify-center px-4 py-6"
        aria-hidden={done || undefined}
        inert={done}
      >
        {item && (
          <div className="w-full max-w-lg">
            <p className="mb-4 text-center text-[11px] font-bold uppercase tracking-widest text-amber-600">
              Which word goes here?
            </p>

            <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-border sm:p-8">
              <p className="text-2xl font-semibold leading-snug tracking-tight text-foreground sm:text-3xl">
                {item.before}
                <span
                  className={cn(
                    "mx-1 inline-block min-w-[5ch] border-b-2 pb-0.5 align-baseline transition-colors",
                    answered
                      ? gotIt
                        ? "border-emerald-500 text-emerald-600"
                        : "border-coral text-coral"
                      : "border-amber-400 text-transparent",
                  )}
                >
                  {answered ? item.answer : " "}
                </span>
                {item.after}
              </p>

              {answered && (
                <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
                  <strong className="text-foreground">{item.w.word}</strong>{" "}
                  <span className="italic">{item.w.pos}</span> —{" "}
                  {item.w.definition}
                </p>
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2">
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
                        "cursor-pointer border-border bg-white text-foreground hover:border-amber-500/60 active:scale-[0.98]",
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

            {answered && !gotIt && (
              <button
                type="button"
                onClick={next}
                className={cn(BTN_PRIMARY, "mt-3 w-full")}
              >
                Next phrase
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            <p className="mt-4 text-center text-[11px] text-muted-foreground/55">
              Every phrase here is one the deck lists for that word. Anything
              you miss comes back in your next review session.
            </p>
          </div>
        )}
      </div>

      {done && (
        <GameResults
          title={correct === items.length ? "Every partner found" : "Round over"}
          blurb="Collocation is what separates a word you have met from a word you can use. Anything you missed is back in your review queue."
          stats={[
            { value: String(correct), label: "Right" },
            { value: String(missed), label: "Missed" },
            { value: `${accuracyOf(correct, items.length)}%`, label: "Accuracy" },
          ]}
          replayLabel="New phrases"
          onReplay={deal}
          isPro={isPro}
        />
      )}
    </FullBleed>
  );
}
