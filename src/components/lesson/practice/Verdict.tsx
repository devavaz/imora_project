"use client";

import { CheckCircle, XCircle } from "@phosphor-icons/react";

import type { VerdictExercise } from "@/lib/exercises/types";

/**
 * Notice — the first rung. One sentence, thumbs up or down.
 *
 * Two buttons and nothing else on purpose: this is the rung that costs the
 * reader almost nothing, which is what lets a set open with the rule *applied*
 * rather than with a task. The whole question is answerable in about a second.
 *
 * When the sentence was wrong, the repair replaces it in place afterwards.
 * "That was wrong" on its own teaches suspicion; the corrected sentence sitting
 * where the broken one was is the actual lesson.
 */
const COPY = { right: "Correct", wrong: "Wrong" };

export default function Verdict({
  exercise,
  picked,
  settled,
  revealed,
  size = "md",
  onPick,
}: {
  exercise: VerdictExercise;
  /** What the reader claimed, or null before they claimed anything. */
  picked: boolean | null;
  settled: boolean;
  revealed: boolean;
  size?: "md" | "lg";
  onPick: (isCorrect: boolean) => void;
}) {
  const show = settled || revealed;
  const repaired = show && !exercise.correct && exercise.fix;

  return (
    <div className="space-y-5">
      <p
        className={`leading-relaxed ${size === "lg" ? "text-[21px]" : "text-[17px]"} ${
          show && !exercise.correct ? "text-foreground/45 line-through decoration-coral/50" : "text-foreground/85"
        }`}
      >
        {exercise.sentence}
      </p>

      {repaired && (
        <p
          className={`practice-rise font-semibold text-primary ${
            size === "lg" ? "text-[21px]" : "text-[17px]"
          }`}
        >
          {exercise.fix}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {[true, false].map((claim) => {
          const isPicked = picked === claim;
          const isKey = claim === exercise.correct;

          let tone =
            "border-border bg-background text-foreground/85 hover:border-primary/45 hover:bg-primary/[0.06]";
          if (show) {
            if (isKey) tone = "border-primary/45 bg-primary/10 text-primary";
            else tone = "border-border bg-background text-muted/60";
          } else if (isPicked) {
          // An un-settled pick is, by definition, a wrong one: a correct answer
          // settles the exercise on the spot. So marking it costs no extra
          // state and shows the reader what they have already ruled out.
            tone = "border-coral/45 bg-coral/10 text-coral";
          }

          return (
            <button
              key={String(claim)}
              type="button"
              disabled={show}
              onClick={() => onPick(claim)}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-6 font-bold transition-all ${
                show ? "cursor-default" : "cursor-pointer active:scale-[0.97]"
              } ${size === "lg" ? "py-4 text-base" : "py-3 text-sm"} ${tone}`}
            >
              {claim ? (
                <CheckCircle size={18} weight="fill" />
              ) : (
                <XCircle size={18} weight="fill" />
              )}
              {claim ? COPY.right : COPY.wrong}
            </button>
          );
        })}
      </div>
    </div>
  );
}
