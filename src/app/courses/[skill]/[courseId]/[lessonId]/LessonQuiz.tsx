"use client";

import { useRef, useState } from "react";
import { CheckCircle, XCircle, Check, Brain, Sparkle } from "@phosphor-icons/react";
import type { LessonQuizQuestion } from "@/data/courses/types";

/**
 * Knowledge-check quiz shown at the foot of a lesson, above the finish button.
 * One card at a time: picking an answer flashes correct/incorrect, then advances
 * to the next question in the same card. All questions must be answered to finish.
 */
export default function LessonQuiz({
  questions,
  barClass,
  tintClass,
  onAllAnswered,
}: {
  questions: LessonQuizQuestion[];
  /** Solid skill colour, e.g. "bg-coral" (from SKILL_META.bar). */
  barClass: string;
  /** Skill text tint, e.g. "text-coral". */
  tintClass: string;
  onAllAnswered: (allAnswered: boolean) => void;
}) {
  const [current, setCurrent] = useState(0);
  const [picked, setPicked] = useState<number | null>(null); // chosen index for the current card
  const [correctCount, setCorrectCount] = useState(0);
  const advancing = useRef(false);

  const finished = current >= questions.length;
  const q = finished ? null : questions[current];

  const pick = (ci: number) => {
    if (advancing.current || picked !== null || !q) return;
    advancing.current = true;
    setPicked(ci);
    if (ci === q.answer) setCorrectCount((n) => n + 1);

    // Flash feedback, then move to the next question on the same card.
    setTimeout(() => {
      const next = current + 1;
      if (next >= questions.length) onAllAnswered(true);
      setCurrent(next);
      setPicked(null);
      advancing.current = false;
    }, 850);
  };

  const answeredSoFar = finished ? questions.length : current;
  const progress = Math.round((answeredSoFar / questions.length) * 100);

  return (
    <section className="mt-12 border-t border-border/50 pt-8">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${barClass}/12 ${tintClass}`}>
            <Brain size={18} weight="fill" />
          </span>
          <div>
            <h2 className="text-lg font-black tracking-tight text-foreground">Knowledge Check</h2>
            <p className="text-xs text-muted">
              {finished ? "Complete" : `Question ${current + 1} of ${questions.length}`}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-mono font-semibold text-muted tabular-nums">
          {answeredSoFar}/{questions.length}
        </span>
      </div>

      {/* Progress bar */}
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-border/60">
        <div className={`h-full rounded-full ${barClass} transition-all duration-500`} style={{ width: `${progress}%` }} />
      </div>

      {/* The single card */}
      <div className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
        {!finished && q ? (
          <div key={current} className="animate-in fade-in slide-in-from-right-4 duration-300">
            <p className="mb-4 text-[15px] font-bold leading-snug text-foreground">{q.q}</p>

            <div className="space-y-2">
              {q.choices.map((choice, ci) => {
                const answered = picked !== null;
                const isPicked = picked === ci;
                const isKey = ci === q.answer;
                let state = "border-border bg-background hover:border-foreground/25 hover:bg-surface";
                if (answered) {
                  if (isKey) state = "border-primary/40 bg-primary/8 text-foreground";
                  else if (isPicked) state = "border-coral/40 bg-coral/8 text-foreground";
                  else state = "border-border bg-background opacity-60";
                }
                return (
                  <button
                    key={ci}
                    type="button"
                    onClick={() => pick(ci)}
                    disabled={answered}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium text-foreground/85 transition-all ${state} ${
                      answered ? "cursor-default" : "cursor-pointer"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                        answered && isKey
                          ? "border-primary bg-primary text-white"
                          : answered && isPicked
                            ? "border-coral bg-coral text-white"
                            : "border-border text-muted"
                      }`}
                    >
                      {answered && isKey ? (
                        <Check size={12} weight="bold" />
                      ) : answered && isPicked ? (
                        <XCircle size={12} weight="bold" />
                      ) : (
                        String.fromCharCode(65 + ci)
                      )}
                    </span>
                    <span className="flex-1">{choice}</span>
                  </button>
                );
              })}
            </div>

            {/* Feedback flash */}
            {picked !== null && (
              <div
                className={`mt-3 flex items-center gap-2 text-[13px] font-bold ${
                  picked === q.answer ? "text-primary" : "text-coral"
                }`}
              >
                {picked === q.answer ? (
                  <CheckCircle size={16} weight="fill" />
                ) : (
                  <XCircle size={16} weight="fill" />
                )}
                {picked === q.answer ? "Correct" : "Not quite"}
              </div>
            )}
          </div>
        ) : (
          /* Summary */
          <div className="animate-in fade-in zoom-in-95 duration-300 flex flex-col items-center gap-2 py-4 text-center">
            <Sparkle size={28} weight="fill" className={tintClass} />
            <p className="text-lg font-black text-foreground">
              You scored {correctCount}/{questions.length}
            </p>
            <p className="text-sm font-medium text-muted">You can finish the lesson now.</p>
          </div>
        )}
      </div>
    </section>
  );
}
