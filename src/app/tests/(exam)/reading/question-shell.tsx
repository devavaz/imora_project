"use client";

import React from "react";
import type { AnswerValue } from "@/lib/scoring";
import {
  CdQuestionNumber,
  ExplainPanel,
  FlagButton,
  ReviewIcon,
} from "./question-chrome";

export function getAnswerString(answers: Record<number, AnswerValue>, qNum: number): string {
  const v = answers[qNum];
  if (typeof v === "string") return v;
  return "";
}

export function getAnswerArray(answers: Record<number, AnswerValue>, qNum: number): string[] {
  const v = answers[qNum];
  if (Array.isArray(v)) return v;
  return [];
}

/** One look for every answer <select> (matching types, letter banks). */
const ANSWER_SELECT_BASE =
  "h-9 min-w-0 rounded-[3px] border bg-white px-2.5 text-[16px] text-slate-800 outline-none transition-colors disabled:opacity-100";

export function answerSelectCls(opts: {
  submitted: boolean;
  ok?: boolean;
  width?: string;
}): string {
  const width = opts.width ?? "w-full max-w-[22rem]";
  const state = opts.submitted
    ? opts.ok
      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
      : "border-rose-500 bg-rose-50 text-rose-900"
    : "border-slate-400 hover:border-slate-500 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10";
  return `${ANSWER_SELECT_BASE} ${width} ${state}`;
}

/**
 * IELTS-style question row.
 *
 * Layout: the question number on the LEFT — boxed in #568cc3 only while it is
 * the current question, bare bold text otherwise — then the statement to the
 * right, with any answer options stacked below it and aligned to the statement
 * (not the number).
 *
 * At rest the row carries no chrome at all, which is what the real player looks
 * like. The only tints are ours and only appear after submit (green / rose),
 * where the real player has already left the screen.
 */
export function QuestionShell({
  qNum,
  active,
  marked,
  onToggleMark,
  setActiveQuestion,
  registerQuestionRef,
  submitted,
  correctAnswers,
  userAnswer,
  children,
  wrong,
  hideNumber,
  explainOpen,
  onToggleExplain,
}: {
  qNum: number;
  active: boolean;
  marked: boolean;
  onToggleMark: (qNum: number) => void;
  setActiveQuestion: (qNum: number) => void;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  userAnswer: AnswerValue | undefined;
  children: React.ReactNode;
  wrong?: boolean;
  /** Suppress the left number badge for gap-fill types where the question
   *  number is already shown inside the answer box (renders a bullet instead). */
  hideNumber?: boolean;
  explainOpen?: boolean;
  onToggleExplain?: (qNum: number) => void;
}) {
  const isCorrect = submitted && !wrong;
  const tintCls = wrong
    ? "bg-rose-50/50"
    : isCorrect
      ? "bg-emerald-50/40"
      : "";

  return (
    <div
      ref={(el) => registerQuestionRef(qNum, el)}
      onClick={() => setActiveQuestion(qNum)}
      onContextMenu={(e) => {
        e.preventDefault();
        onToggleMark(qNum);
      }}
      className={`group/q flex gap-2 px-2 py-1 -mx-2 transition-colors ${tintCls}`}
    >
      {hideNumber ? (
        // The box already shows the number; render a list bullet instead.
        <span
          className="shrink-0 mt-[0.6rem] w-1.5 h-1.5 rounded-full bg-black"
          aria-hidden
        />
      ) : (
        <CdQuestionNumber label={qNum} active={active} />
      )}
      <div className="flex-1 min-w-0">
        {/* Statement / question body and options */}
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">{children}</div>
          <ReviewIcon
            qNum={qNum}
            submitted={submitted}
            correctAnswers={correctAnswers}
            userAnswer={userAnswer}
            explainOpen={explainOpen}
            onToggleExplain={onToggleExplain}
          />
          <FlagButton qNum={qNum} marked={marked} onToggleMark={onToggleMark} />
        </div>
        <ExplainPanel
          qNum={qNum}
          submitted={submitted}
          correctAnswers={correctAnswers}
          userAnswer={userAnswer}
        />
      </div>
    </div>
  );
}
