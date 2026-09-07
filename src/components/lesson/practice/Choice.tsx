"use client";

import { Check, X } from "@phosphor-icons/react";

import { optionOrder } from "@/lib/exercises/check";
import type { ChoiceExercise } from "@/lib/exercises/types";

/**
 * Know — rung 1. A question about the rule, and three to five answers to it.
 *
 * The graded version of the flashcard above it: the same question, asked in a
 * form the app can mark. Everything below this rung shows the reader a sentence
 * to work on; this one shows them nothing but the question, which is why it
 * belongs early — it checks that the rule arrived before the set starts asking
 * them to use it.
 *
 * **The badge is the answer, not a bullet.** An option row is a letter and a
 * label, and the letter is where the verdict lands: it fills green with a tick
 * on the key and red with a cross on a wrong pick, so the marking happens in
 * the one spot the eye is already using to tell the rows apart. Tinting whole
 * rows instead would put four bands of colour on screen and make the answer the
 * quietest thing on it.
 *
 * Like gap and error-hunt there is no Check button: the tap is the answer, and
 * an un-settled pick is by definition a wrong one — a correct answer settles
 * the exercise on the spot.
 */

/** A, B, C… The label a reader can point at, and what the badge holds. */
const LETTERS = "ABCDE";

export default function Choice({
  exercise,
  picked,
  settled,
  revealed,
  size = "md",
  onPick,
}: {
  exercise: ChoiceExercise;
  picked: number | null;
  settled: boolean;
  revealed: boolean;
  size?: "md" | "lg";
  onPick: (index: number) => void;
}) {
  const show = settled || revealed;
  const stem = size === "lg" ? "text-[21px]" : "text-[17px]";
  const label = size === "lg" ? "text-[17px]" : "text-[15px]";
  const badge = size === "lg" ? "h-11 w-11" : "h-9 w-9";
  // Every authored `answer` in the Task 1 sets is 0, so the options are
  // permuted on the way to the screen. `picked` stays in authored index
  // space — see `optionOrder`.
  const order = optionOrder(exercise.id, exercise.options.length);

  return (
    <div className="drill-stack">
      <p className={`font-bold leading-relaxed text-foreground ${stem}`}>
        {exercise.question}
      </p>

      <div className="space-y-2">
        {order.map((authored, i) => {
          const option = exercise.options[authored];
          const isKey = authored === exercise.answer;
          // Only ever true before the exercise settles — see the note above.
          const isWrongPick = !show && picked === authored;
          const markRight = show && isKey;

          let ring = "border-border text-muted";
          let text = "text-foreground/85";
          if (markRight) {
            ring = "border-transparent bg-primary text-white";
            text = "font-semibold text-foreground";
          } else if (isWrongPick) {
            ring = "border-transparent bg-coral text-white";
            text = "text-coral";
          } else if (show) {
            // Settled and not the key: step back so the answer is the only
            // thing still lit.
            ring = "border-border text-muted/40";
            text = "text-muted/50";
          }

          return (
            <button
              key={option}
              type="button"
              disabled={show}
              onClick={() => onPick(authored)}
              className={`flex w-full items-center gap-4 rounded-xl px-2 py-2 text-left transition-all ${
                show ? "cursor-default" : "cursor-pointer hover:bg-primary/[0.05] active:scale-[0.99]"
              }`}
            >
              <span
                className={`grid ${badge} shrink-0 place-items-center rounded-2xl border font-bold transition-all ${
                  markRight ? "practice-pop" : ""
                } ${ring} ${label}`}
              >
                {markRight ? (
                  <Check size={size === "lg" ? 20 : 17} weight="bold" />
                ) : isWrongPick ? (
                  <X size={size === "lg" ? 20 : 17} weight="bold" />
                ) : (
                  LETTERS[i]
                )}
              </span>
              <span className={`min-w-0 leading-snug transition-colors ${text} ${label}`}>
                {option}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
