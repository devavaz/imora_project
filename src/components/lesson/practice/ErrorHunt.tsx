"use client";

import { CheckCircle } from "@phosphor-icons/react";

import type { ErrorHuntExercise } from "@/lib/exercises/types";

/**
 * Recognition. One sentence, one wrong word, tap it.
 *
 * There is no Check button on purpose: the tap *is* the answer, and the half
 * second saved is the difference between an exercise that feels like a drill
 * and one that feels like a form. The sentence stays on screen after the
 * answer lands — the correction is shown in place, struck through and replaced,
 * because "ecosystem → ecosystems" only teaches anything while the rest of the
 * sentence is still around it.
 */
export default function ErrorHunt({
  exercise,
  picked,
  settled,
  revealed,
  size = "md",
  onPick,
}: {
  exercise: ErrorHuntExercise;
  /** Index of the token the reader tapped, or null before their first tap. */
  picked: number | null;
  settled: boolean;
  revealed: boolean;
  /** `"lg"` when the exercise is the whole screen rather than a section of one. */
  size?: "md" | "lg";
  onPick: (index: number) => void;
}) {
  const show = settled || revealed;

  return (
    <div
      className={`flex flex-wrap items-center gap-x-1.5 gap-y-2 leading-relaxed max-md:text-[15px] ${
        size === "lg" ? "text-[21px]" : "text-[17px]"
      }`}
    >
      {exercise.tokens.map((token, i) => {
        const isWrong = i === exercise.wrong;
        const isPicked = picked === i;

        // Before the answer: a quiet, obviously tappable word.
        // After: the wrong one is corrected in place, a wrong guess is marked,
        // everything else recedes so the eye lands on the fix.
        let tone =
          "border-transparent text-foreground/85 hover:border-primary/40 hover:bg-primary/[0.07]";
        if (show) {
          if (isWrong) tone = "border-primary/40 bg-primary/10 text-primary";
          else tone = "border-transparent text-foreground/40";
        } else if (isPicked) {
        // An un-settled pick is, by definition, a wrong one: a correct answer
        // settles the exercise on the spot. So marking it costs no extra
        // state and shows the reader what they have already ruled out.
          tone = "border-coral/40 bg-coral/10 text-coral";
        }

        return (
          <button
            key={`${token}-${i}`}
            type="button"
            disabled={show}
            aria-pressed={isPicked}
            onClick={() => onPick(i)}
            className={`rounded-md border-b-2 px-1.5 py-0.5 font-medium transition-all ${
              show ? "cursor-default" : "cursor-pointer active:scale-[0.96]"
            } ${tone}`}
          >
            {show && isWrong ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="text-coral/70 line-through decoration-coral/60">{token}</span>
                <span className="font-bold text-primary">{exercise.fix}</span>
                <CheckCircle size={14} weight="fill" className="practice-pop text-primary" />
              </span>
            ) : (
              token
            )}
          </button>
        );
      })}
    </div>
  );
}
