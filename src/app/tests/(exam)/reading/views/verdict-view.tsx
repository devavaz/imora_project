"use client";

import React from "react";
import { isAnswerCorrect } from "@/lib/scoring";
import { CD_BODY, CdOptionRow } from "../question-chrome";
import { getAnswerString, QuestionShell } from "../question-shell";
import type { TypeViewProps } from "../question-renderer-types";

/** true_false_not_given / yes_no_not_given */
export function VerdictView({
  renderType,
  heading,
  group,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  shellProps,
}: TypeViewProps) {
  const options =
    renderType === "true_false_not_given"
      ? (["TRUE", "FALSE", "NOT GIVEN"] as const)
      : (["YES", "NO", "NOT GIVEN"] as const);
  return (
    <div className="space-y-4">
      {heading}
      {/* Statement, then the three verdicts stacked as radio rows — the
          test-day shape. An inline segmented control reads as a web form
          and was the loudest tell that this was not the real player. */}
      <div className="space-y-3">
        {group.items.map((item) => {
          const val = getAnswerString(answers, item.number);
          return (
            <QuestionShell key={item.number} {...shellProps(item.number)}>
              <p className={CD_BODY}>{item.prompt}</p>
              <div
                role="radiogroup"
                aria-label={`Question ${item.number}`}
                className="mt-1"
              >
                {options.map((opt) => {
                  const selected = val === opt;
                  const isRight =
                    submitted && isAnswerCorrect(opt, correctAnswers[item.number]);
                  return (
                    <CdOptionRow
                      key={opt}
                      type="radio"
                      name={`q-${item.number}`}
                      checked={selected}
                      onChange={() => onAnswer(item.number, opt)}
                      disabled={submitted}
                      text={opt}
                      state={
                        submitted && isRight
                          ? "right"
                          : submitted && selected
                            ? "wrong"
                            : undefined
                      }
                    />
                  );
                })}
              </div>
            </QuestionShell>
          );
        })}
      </div>
    </div>
  );
}
