"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowClockwise, ArrowLeft, SealCheck } from "@phosphor-icons/react";

import PracticeDeck from "@/components/lesson/practice/PracticeDeck";
import type { ExerciseResult } from "@/lib/exercises/types";
import type { ReviewCard } from "@/lib/grammar/review";
import { gradedScore } from "@/lib/grammar/review";

/**
 * The review sitting — the same deck, dealt from every lesson at once.
 *
 * It is deliberately *not* a route. Selection on this board has always been
 * local state (the rail moves between nodes without navigating), so a review is
 * one more thing the lesson pane can be showing; giving it a URL would buy a
 * back button that lands the reader somewhere they did not leave from, and cost
 * the whole compiled-body payload a second time.
 *
 * There is no read screen and no beat reveal. A review is not a lesson — the
 * reader has already read all of these — so the deck is the entire screen and
 * the only exit is finishing it or the button that says so.
 *
 * The receipt reports what was answered, not a band or a streak. This screen's
 * job ends when it hands the results back; XP, the schedule and the session
 * record are the caller's, because they are the same three writes a finished
 * lesson makes and they should not have two implementations.
 */
const COPY = {
  title: "Review",
  back: "Back to lessons",
  done: "Review complete",
  again: "Nothing more due today",
  finish: "Done",
  scored: (correct: number, total: number) => `${correct} of ${total} first try`,
  unscored: "Recall cards only — nothing to score",
};

export default function ReviewStage({
  cards,
  heading = COPY.title,
  blocked,
  onDone,
  onClose,
}: {
  cards: ReviewCard[];
  /** What this sitting is — "Review", or the checkpoint's own name. */
  heading?: string;
  /**
   * Why there is nothing to deal. A checkpoint says so until its chapter is
   * finished; a review with an empty queue would never be opened in the first
   * place, since the tile is not a button when nothing is due.
   */
  blocked?: string;
  /** Handed the raw results; the caller schedules, pays and records. */
  onDone: (results: ExerciseResult[]) => void;
  onClose: () => void;
}) {
  const exercises = useMemo(() => cards.map((c) => c.exercise), [cards]);
  const [settled, setSettled] = useState(0);
  const [finished, setFinished] = useState<ExerciseResult[] | null>(null);
  const reported = useRef(false);

  const complete = (results: ExerciseResult[]) => {
    // `onDone` writes; the deck can only fire once, but a double write here
    // would double-count a session, so the guard is cheap insurance.
    if (reported.current) return;
    reported.current = true;
    setFinished(results);
    onDone(results);
  };

  const score = finished ? gradedScore(finished) : null;

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
      <header className="shrink-0 px-5 pb-2.5 pt-3.5 max-md:px-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-muted transition-colors hover:text-foreground"
          >
            <ArrowLeft size={12} weight="bold" />
            {COPY.back}
          </button>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <ArrowClockwise size={13} weight="bold" />
            {heading}
          </span>
        </div>
        {/* One bar, as on a lesson — but a review is all practice, so it fills
            across the whole sitting rather than the back half. */}
        <div className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-border/60">
          <div
            className="h-full origin-left rounded-full bg-primary/70 transition-[width] duration-500 ease-out"
            style={{ width: `${(settled / Math.max(1, cards.length)) * 100}%` }}
          />
        </div>
      </header>

      {blocked ? (
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 py-4 max-md:px-4">
          <div className="my-auto w-full max-w-[34rem] text-center">
            <span className="mx-auto grid h-12 w-12 rotate-45 place-items-center rounded-[14px] bg-secondary/60 text-muted">
              <SealCheck size={20} weight="duotone" className="-rotate-45" />
            </span>
            <h1 className="mt-5 text-[1.75rem] font-bold tracking-tight text-foreground max-md:text-xl">
              {heading}
            </h1>
            <p className="mx-auto mt-2 max-w-[42ch] text-sm leading-relaxed text-muted">
              {blocked}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-7 inline-flex items-center gap-2 rounded-lg bg-surface px-8 py-3 text-sm font-bold text-foreground ring-1 ring-black/[0.06] transition-all hover:bg-white active:scale-[0.97]"
            >
              {COPY.back}
            </button>
          </div>
        </div>
      ) : finished ? (
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 py-4 max-md:px-4">
          <div className="my-auto w-full max-w-[34rem] text-center">
            <span className="mx-auto grid h-12 w-12 rotate-45 place-items-center rounded-[14px] bg-primary/10 text-primary">
              <SealCheck size={20} weight="duotone" className="-rotate-45" />
            </span>
            <h1 className="mt-5 text-[1.75rem] font-bold tracking-tight text-foreground max-md:text-xl">
              {COPY.done}
            </h1>
            <p className="mx-auto mt-2 max-w-[42ch] text-sm leading-relaxed text-muted">
              {score && score.total > 0
                ? COPY.scored(score.correct, score.total)
                : COPY.unscored}
            </p>
            <p className="mx-auto mt-6 max-w-[42ch] text-sm leading-relaxed text-muted">
              {COPY.again}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-7 inline-flex items-center gap-2 rounded-lg bg-primary px-8 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
            >
              {COPY.finish}
            </button>
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-hidden">
          <PracticeDeck exercises={exercises} onProgress={setSettled} onDone={complete} />
        </div>
      )}
    </section>
  );
}
