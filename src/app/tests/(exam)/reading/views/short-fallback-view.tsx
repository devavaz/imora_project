"use client";

import React from "react";
import type { QuestionGroup } from "@/data/cambridge/types";
import { renderItemPrompt, TextInput } from "../blank-inputs";
import { getAnswerString, QuestionShell } from "../question-shell";
import type { TypeViewProps } from "../question-renderer-types";

/** short_answer, and the exhaustiveness fallback for any unrecognised type */
export function ShortFallbackView({
  renderType,
  heading,
  group,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  shellProps,
}: TypeViewProps) {
  if (renderType === "short_answer") {
    return (
      <div className="space-y-4">
        {heading}
        <div className="space-y-2.5">
          {group.items.map((item) => (
            <QuestionShell {...shellProps(item.number)} key={item.number}>
              <p className="text-sm text-foreground leading-relaxed">
                {renderItemPrompt(item.prompt, item.number, answers, onAnswer, submitted, correctAnswers)}
              </p>
            </QuestionShell>
          ))}
        </div>
      </div>
    );
  }

  // Exhaustiveness: fall back to a generic renderer with a warning.
  const fallback = group as QuestionGroup;
  return (
    <div className="space-y-4">
      {heading}
      <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-3 text-[11px] text-amber-800 dark:text-amber-300">
        Unknown question type rendered as plain text inputs.
      </div>
      <div className="space-y-2.5">
        {fallback.items.map((item) => {
          const val = getAnswerString(answers, item.number);
          return (
            <QuestionShell {...shellProps(item.number)} key={item.number}>
              <>
                <p className="text-sm text-foreground leading-relaxed mb-2">{item.prompt}</p>
                <TextInput
                  qNum={item.number}
                  value={val}
                  onChangeValue={(v) => onAnswer(item.number, v)}
                  disabled={submitted}
                />
              </>
            </QuestionShell>
          );
        })}
      </div>
    </div>
  );
}
