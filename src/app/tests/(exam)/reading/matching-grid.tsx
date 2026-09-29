"use client";

import React from "react";
import type { QuestionItem } from "@/data/cambridge/types";
import { isAnswerCorrect, type AnswerValue } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import {
  CD_BODY,
  CD_TITLE,
  CdQuestionNumber,
  ExplainPanel,
  FlagButton,
  ReviewIcon,
} from "./question-chrome";
import { getAnswerString } from "./question-shell";

/**
 * "Choose the correct group, A–E, for each item" — the test-day grid.
 *
 * Items run down the left, the option letters across the top, and every cell
 * holds a radio. The whole thing sits in a 1px box, with the option wordings
 * printed underneath in their own box (the paper's legend), exactly the way the
 * real player splits them. A per-row <select> was the older shape here and is
 * the one thing that made this question type read as a web form.
 */
export function CdMatchingGrid({
  items,
  choices,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  activeQuestion,
  setActiveQuestion,
  registerQuestionRef,
  markedQuestions,
  onToggleMark,
  openExplain,
  onToggleExplain,
  legendTitle,
  legendTitleClassName,
}: {
  items: QuestionItem[];
  choices: { label: string; text: string }[];
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  activeQuestion: number;
  setActiveQuestion: (qNum: number) => void;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  markedQuestions: Record<number, boolean>;
  onToggleMark: (qNum: number) => void;
  openExplain: number | null;
  onToggleExplain?: (qNum: number) => void;
  legendTitle?: string;
  legendTitleClassName?: string;
}) {
  const rule = "border-black";
  // Bare letter pools (paragraph A–F) print no legend — the letters carry it.
  const hasLegend = choices.some(
    (c) =>
      !!c.text &&
      String(c.text).trim().toLowerCase() !== String(c.label).trim().toLowerCase(),
  );

  return (
    <div className="space-y-4">
      {/*
        table-fixed + a colgroup, so the letter columns keep their 44px and the
        item column absorbs the rest. Left to `auto`, the browser squeezes A–E
        into ~20px each and the radios collide. The min-width stops the item
        column being crushed to one word per line in the narrow drill pane —
        past that the grid scrolls sideways rather than reflowing.
      */}
      <div className="overflow-x-auto border border-[#979797] px-4 py-3">
        <table
          className="w-full table-fixed border-collapse"
          style={{ minWidth: 260 + choices.length * 44 }}
        >
          <colgroup>
            <col />
            {choices.map((c) => (
              <col key={c.label} style={{ width: 44 }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th />
              {choices.map((c) => (
                <th
                  key={c.label}
                  scope="col"
                  className={`border-b ${rule} pb-1 text-center text-[16px] font-bold text-black`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const val = getAnswerString(answers, item.number);
              const ok = isAnswerCorrect(answers[item.number], correctAnswers[item.number]);
              return (
                <tr
                  key={item.number}
                  ref={(el) => registerQuestionRef(item.number, el)}
                  onClick={() => setActiveQuestion(item.number)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onToggleMark(item.number);
                  }}
                  className={`group/q ${
                    submitted ? (ok ? "bg-emerald-50/40" : "bg-rose-50/50") : ""
                  }`}
                >
                  <td className={`border-b ${rule} py-2 pr-4 align-middle`}>
                    <div className="flex items-center gap-2">
                      <CdQuestionNumber
                        label={item.number}
                        active={activeQuestion === item.number}
                      />
                      <span className={`min-w-0 flex-1 ${CD_BODY}`}>{item.prompt}</span>
                      <ReviewIcon
                        qNum={item.number}
                        submitted={submitted}
                        correctAnswers={correctAnswers}
                        userAnswer={answers[item.number]}
                        explainOpen={openExplain === item.number}
                        onToggleExplain={onToggleExplain}
                      />
                      <FlagButton
                        qNum={item.number}
                        marked={!!markedQuestions[item.number]}
                        onToggleMark={onToggleMark}
                      />
                    </div>
                    <ExplainPanel
                      qNum={item.number}
                      submitted={submitted}
                      correctAnswers={correctAnswers}
                      userAnswer={answers[item.number]}
                    />
                  </td>
                  {choices.map((c) => (
                    <td
                      key={c.label}
                      className={`border-b border-l ${rule} text-center align-middle`}
                    >
                      <input
                        type="radio"
                        name={`q-${item.number}`}
                        checked={val === c.label}
                        onChange={() => onAnswer(item.number, c.label)}
                        disabled={submitted}
                        aria-label={`Question ${item.number}, option ${c.label}`}
                        className="h-[13px] w-[13px] accent-black disabled:opacity-100"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {hasLegend && (
        <div className="inline-block min-w-[16rem] border border-[#979797]">
          {legendTitle && (
            <div className="border-b border-[#979797] px-3 py-2">
              <h5 className={cn(CD_TITLE, legendTitleClassName)}>{legendTitle}</h5>
            </div>
          )}
          <table className="w-full border-collapse">
            <tbody>
              {choices.map((c) => (
                <tr key={c.label}>
                  <th
                    scope="row"
                    className="w-[52px] border-b border-r border-[#979797] px-3 py-2 text-left text-[16px] font-bold text-black last:border-b-0"
                  >
                    {c.label}
                  </th>
                  <td className={`border-b border-[#979797] px-3 py-2 last:border-b-0 ${CD_BODY}`}>
                    {c.text}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
