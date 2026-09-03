"use client";

import { ArrowsClockwise, CheckCircle, Eye, XCircle } from "@phosphor-icons/react";

import type { FlashcardExercise } from "@/lib/exercises/types";

/**
 * Recall — rung 0. A cue on the front, the rule on the back, and the reader's
 * own answer to "did you have it?".
 *
 * This is the vocabulary review's card (`/vocabulary/[deckId]/review`) pointed
 * at a grammar rule: the same `[perspective]` / `preserve-3d` / `rotateY(180)`
 * flip, the same order of operations — recall first, reveal second, judge last.
 * Keeping the mechanic identical is the point. A reader who has done a review
 * session knows what to do with this the moment it appears, and the one thing a
 * flashcard has to get right is that the answer is *not* visible while you are
 * trying to remember it.
 *
 * Two differences from the vocabulary card, both because this one sits inside a
 * graded set rather than an SRS schedule:
 *
 *   - **Two ratings, not four.** Nothing here schedules a next review, so
 *     "Hard" and "Good" would be a distinction the app then throws away. The
 *     only question the deck can act on is whether to ask again.
 *   - **The height is the content's.** A review card is one of hundreds and
 *     needs a fixed frame so the deck does not jump; this one is alone on the
 *     screen, so a `min-h` sized for the longest possible rule would leave most
 *     cards floating in whitespace. Both faces are absolutely positioned (that
 *     is how the flip works, and it is also why neither can size anything), so
 *     an invisible copy of both — stacked in one grid cell, so it measures the
 *     taller — gives the frame its height. The card therefore cannot resize
 *     mid-flip and reflow the rating buttons out from under a finger.
 *
 * Presentational, like every other kind: `flipped` and the verdict live in
 * `PracticeDeck` beside the rest of the set's state.
 */

const COPY = {
  flip: "Show answer",
  hint: "Answer it in your head first, then flip the card.",
  knew: "I knew it",
  missed: "Not yet",
  judge: "Be honest — nothing here is worth fooling yourself for.",
  shown: "Answer shown",
};

export default function Flashcard({
  exercise,
  flipped,
  settled,
  revealed,
  size = "md",
  onFlip,
  onRate,
}: {
  exercise: FlashcardExercise;
  flipped: boolean;
  settled: boolean;
  revealed: boolean;
  size?: "md" | "lg";
  onFlip: () => void;
  /** `true` = recalled it. The deck turns that into the exercise's result. */
  onRate: (knew: boolean) => void;
}) {
  const show = flipped || settled || revealed;
  const cue = size === "lg" ? "text-[23px]" : "text-[19px]";
  const answer = size === "lg" ? "text-[21px]" : "text-[17px]";

  const back = (
    <>
      <p className={`font-bold leading-snug text-primary ${answer}`}>{exercise.back}</p>
      {exercise.example && (
        <p
          className={`mt-3 border-l-2 border-primary/25 pl-3 leading-relaxed text-foreground/70 ${
            size === "lg" ? "text-[17px]" : "text-[15px]"
          }`}
        >
          {exercise.example}
        </p>
      )}
    </>
  );

  return (
    <div className="space-y-5">
      <div
        role="button"
        tabIndex={settled ? -1 : 0}
        aria-label={show ? exercise.back : COPY.flip}
        onClick={() => {
          if (!settled) onFlip();
        }}
        onKeyDown={(e) => {
          if (settled) return;
          if (e.key === "Enter" || e.code === "Space") {
            e.preventDefault();
            onFlip();
          }
        }}
        className={`group/card w-full outline-none [perspective:1600px] ${
          settled ? "cursor-default" : "cursor-pointer"
        }`}
      >
        <div
          className="relative w-full transition-transform duration-500 ease-out [transform-style:preserve-3d]"
          style={{ transform: show ? "rotateY(180deg)" : "rotateY(0deg)" }}
        >
          {/* The frame. Never seen — it exists only so the two absolutely
              positioned faces have a height. Both copies sit in one grid cell,
              so the frame is as tall as the *taller* face rather than as tall as
              both: stacking them would leave a card padded with the other side's
              height, and the reader would be looking at a box half full. */}
          <div className="invisible grid px-6 py-7" aria-hidden>
            <p className={`[grid-area:1/1] font-semibold leading-snug ${cue}`}>
              {exercise.front}
            </p>
            <div className="[grid-area:1/1]">{back}</div>
          </div>

          <div className="absolute inset-0 flex flex-col justify-center rounded-2xl bg-background px-6 py-7 ring-1 ring-border transition-shadow [backface-visibility:hidden] [-webkit-backface-visibility:hidden] group-hover/card:shadow-md">
            <p className={`font-semibold leading-snug text-foreground ${cue}`}>
              {exercise.front}
            </p>
          </div>

          <div className="absolute inset-0 flex flex-col justify-center overflow-y-auto rounded-2xl bg-primary/[0.05] px-6 py-7 ring-1 ring-primary/20 [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)]">
            {back}
          </div>
        </div>
      </div>

      {!show ? (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onFlip}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98]"
          >
            <ArrowsClockwise size={16} weight="bold" />
            {COPY.flip}
          </button>
          <p className="text-center text-[12px] text-muted">{COPY.hint}</p>
        </div>
      ) : settled ? null : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-3">
            {[true, false].map((knew) => (
              <button
                key={String(knew)}
                type="button"
                onClick={() => onRate(knew)}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border font-bold transition-all active:scale-[0.97] ${
                  size === "lg" ? "py-4 text-base" : "py-3 text-sm"
                } ${
                  knew
                    ? "border-border bg-background text-foreground/85 hover:border-primary/45 hover:bg-primary/[0.06]"
                    : "border-border bg-background text-foreground/85 hover:border-coral/45 hover:bg-coral/[0.06]"
                }`}
              >
                {knew ? (
                  <CheckCircle size={18} weight="fill" />
                ) : (
                  <XCircle size={18} weight="fill" />
                )}
                {knew ? COPY.knew : COPY.missed}
              </button>
            ))}
          </div>
          <p className="text-center text-[12px] text-muted">{COPY.judge}</p>
        </div>
      )}

      {revealed && (
        <p className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
          <Eye size={13} weight="fill" />
          {COPY.shown}
        </p>
      )}
    </div>
  );
}
