"use client";

import { useState } from "react";
import { Check, X, ArrowRight } from "@phosphor-icons/react";
import type { ComprehensionData } from "@/lib/english-course/types";
import ActivityShell from "./activity-shell";

const LETTERS = "ABCDE";

export default function ComprehensionActivity({
  data,
  onBack,
  onDone,
}: {
  data: ComprehensionData;
  onBack: () => void;
  onDone: () => void;
}) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [settled, setSettled] = useState(false);

  const total = data.questions.length;
  const q = data.questions[questionIndex];
  const isCorrect = picked === q.answer;
  const isLast = questionIndex >= total - 1;

  const handlePick = (i: number) => {
    if (settled) return;
    setPicked(i);
    setSettled(true);
  };

  const advance = () => {
    if (isLast) {
      onDone();
      return;
    }
    setPicked(null);
    setSettled(false);
    setQuestionIndex((i) => i + 1);
  };

  return (
    <ActivityShell title="Think In English" current={questionIndex + 1} total={total} onBack={onBack}>
      <div className="flex flex-1 flex-col px-6 py-6 max-md:px-4">
        <div className="mx-auto w-full max-w-[40rem]">
          {/* Reading passage */}
          <div className="rounded-xl bg-surface/60 px-5 py-4 text-[15px] leading-relaxed text-foreground/90 ring-1 ring-border/40">
            {data.passage}
          </div>

          {/* Question */}
          <div className="mt-6">
            <p className="text-[17px] font-bold leading-relaxed text-foreground">
              {q.question}
            </p>

            <div className="mt-4 space-y-2">
              {q.options.map((option, i) => {
                const isKey = i === q.answer;
                const isWrongPick = settled && picked === i && !isKey;
                const markRight = settled && isKey;

                let ring = "border-border text-muted";
                let text = "text-foreground/85";
                if (markRight) {
                  ring = "border-transparent bg-primary text-white";
                  text = "font-semibold text-foreground";
                } else if (isWrongPick) {
                  ring = "border-transparent bg-coral text-white";
                  text = "text-coral";
                } else if (settled) {
                  ring = "border-border text-muted/40";
                  text = "text-muted/50";
                }

                return (
                  <button
                    key={i}
                    type="button"
                    disabled={settled}
                    onClick={() => handlePick(i)}
                    className={`flex w-full items-center gap-4 rounded-xl px-2 py-2 text-left transition-all ${
                      settled ? "cursor-default" : "cursor-pointer hover:bg-primary/[0.05] active:scale-[0.99]"
                    }`}
                  >
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-2xl border text-[15px] font-bold transition-all ${ring}`}
                    >
                      {markRight ? (
                        <Check size={17} weight="bold" />
                      ) : isWrongPick ? (
                        <X size={17} weight="bold" />
                      ) : (
                        LETTERS[i]
                      )}
                    </span>
                    <span className={`min-w-0 text-[15px] leading-snug transition-colors ${text}`}>
                      {option}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Footer — only shows after picking */}
      {settled && (
        <footer
          className={`shrink-0 border-t px-5 py-4 max-md:px-4 ${
            isCorrect ? "border-primary/20 bg-primary/[0.04]" : "border-coral/20 bg-coral/[0.04]"
          }`}
        >
          <div className="mx-auto flex max-w-[40rem] items-center gap-4">
            <span className={`text-sm font-bold ${isCorrect ? "text-primary" : "text-coral"}`}>
              {isCorrect ? "Correct!" : "Not quite."}
            </span>
            <button
              type="button"
              onClick={advance}
              className="btn-solid ml-auto flex items-center gap-2 px-6 text-sm font-bold"
            >
              {isLast ? "Finish" : "Continue"}
              <ArrowRight size={15} weight="bold" />
            </button>
          </div>
        </footer>
      )}
    </ActivityShell>
  );
}
