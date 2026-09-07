"use client";

import { GAP_SLOT } from "@/lib/exercises/check";
import { optionOrder } from "@/lib/exercises/check";
import type { GapExercise } from "@/lib/exercises/types";

/**
 * Choose — the second rung. One blank, a few forms of the same thing.
 *
 * The chosen option drops into the blank rather than only lighting up below it,
 * so the reader reads their own answer back inside the sentence. A form is only
 * right or wrong in a sentence; an option list is where that fact goes missing.
 *
 * Like error-hunt there is no Check button: the tap is the answer.
 */
export default function Gap({
  exercise,
  picked,
  settled,
  revealed,
  size = "md",
  onPick,
}: {
  exercise: GapExercise;
  picked: number | null;
  settled: boolean;
  revealed: boolean;
  size?: "md" | "lg";
  onPick: (index: number) => void;
}) {
  const show = settled || revealed;
  const [before, after] = exercise.sentence.split(GAP_SLOT);
  const chosen = show ? exercise.answer : picked;
  const filled = show ? exercise.options[exercise.answer] : picked !== null ? exercise.options[picked] : null;
  const text = size === "lg" ? "text-[21px]" : "text-[17px]";

  // Options are permuted on the way to the screen; `picked` stays in

  // authored index space. See `optionOrder`.

  const order = optionOrder(exercise.id, exercise.options.length);


  return (
    <div className="space-y-6">
      <p className={`leading-relaxed text-foreground/85 ${text}`}>
        {before}
        <span
          className={`mx-1.5 inline-block min-w-[6ch] border-b-2 px-1 text-center font-bold transition-colors ${
            show
              ? "border-primary text-primary"
              : chosen !== null
                ? "border-coral text-coral"
                : "border-foreground/40 text-muted/60"
          }`}
        >
          {filled ?? "?"}
        </span>
        {after}
      </p>

      <div className="flex flex-wrap gap-2.5">
        {order.map((authored) => {
          const option = exercise.options[authored];
          const isPicked = picked === authored;
          const isKey = authored === exercise.answer;

          let tone =
            "border-border bg-background text-foreground/85 hover:border-primary/45 hover:bg-primary/[0.06]";
          if (show) {
            if (isKey) tone = "border-primary/45 bg-primary/10 text-primary";
            else tone = "border-border bg-background text-muted/50";
          } else if (isPicked) {
          // An un-settled pick is, by definition, a wrong one: a correct answer
          // settles the exercise on the spot. So marking it costs no extra
          // state and shows the reader what they have already ruled out.
            tone = "border-coral/45 bg-coral/10 text-coral";
          }

          return (
            <button
              key={option}
              type="button"
              disabled={show}
              onClick={() => onPick(authored)}
              className={`rounded-lg border font-semibold transition-all ${
                show ? "cursor-default" : "cursor-pointer active:scale-[0.96]"
              } ${size === "lg" ? "px-4 py-2.5 text-[17px]" : "px-3.5 py-2 text-[15px]"} ${tone}`}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}
