"use client";

/**
 * Per-question chrome shared by the universal question renderer and the
 * drag-and-drop matching UI: the review-mark flag, the post-submit status icon
 * and the "Answer: …" reveal panel.
 *
 * Lives in its own module so `matching-dnd.tsx` can use it without importing
 * `reading-questions.tsx` (which imports the DnD component — a cycle).
 */

import React from "react";
import { AlertCircle, Bookmark, CheckCircle2 } from "lucide-react";
import { isAnswerCorrect, type AnswerValue } from "@/lib/scoring";

export function FlagButton({
  qNum,
  marked,
  onToggleMark,
}: {
  qNum: number;
  marked: boolean;
  onToggleMark: (qNum: number) => void;
}) {
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggleMark(qNum);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onToggleMark(qNum);
      }}
      title={marked ? "Marked for review (click to unflag)" : "Right-click or click flag to mark"}
      className={`shrink-0 inline-flex items-center justify-center w-5 h-5 transition-colors ${
        marked ? "text-amber-500" : "text-slate-300 hover:text-slate-500"
      }`}
    >
      <Bookmark className={`w-3.5 h-3.5 ${marked ? "fill-current" : ""}`} />
    </button>
  );
}

/** Status icon after submit — correct / incorrect. Optional click for drill evidence. */
export function ReviewIcon({
  qNum,
  submitted,
  correctAnswers,
  userAnswer,
  explainOpen,
  onToggleExplain,
}: {
  qNum: number;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  userAnswer: AnswerValue | undefined;
  explainOpen?: boolean;
  onToggleExplain?: (qNum: number) => void;
}) {
  if (!submitted) return null;
  const ok = isAnswerCorrect(userAnswer, correctAnswers[qNum]);

  if (ok) {
    return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />;
  }

  // Correct answers are always shown in ExplainPanel after submit. When a
  // handler is provided (drills), keep the icon clickable for passage evidence.
  if (onToggleExplain) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleExplain(qNum);
        }}
        className={`inline-flex items-center justify-center w-4 h-4 rounded-full shrink-0 mt-0.5 transition-colors ${
          explainOpen
            ? "bg-rose-200 text-rose-600"
            : "bg-rose-100 text-rose-500 hover:bg-rose-200"
        }`}
        title="Highlight evidence in passage"
      >
        <AlertCircle className="h-3 w-3" />
      </button>
    );
  }

  return (
    <span
      className="inline-flex items-center justify-center w-4 h-4 rounded-full shrink-0 mt-0.5 bg-rose-100 text-rose-500"
      title="Incorrect"
      aria-label="Incorrect"
    >
      <AlertCircle className="h-3 w-3" />
    </span>
  );
}

/** Correct answer revealed under wrong items immediately after submit. */
export function ExplainPanel({
  qNum,
  submitted,
  correctAnswers,
  userAnswer,
}: {
  qNum: number;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  userAnswer: AnswerValue | undefined;
}) {
  if (!submitted) return null;
  const correct = correctAnswers[qNum];
  if (isAnswerCorrect(userAnswer, correct)) return null;
  const correctStr = Array.isArray(correct) ? correct.join(" / ") : (correct ?? "—");
  return (
    <div className="mt-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] leading-relaxed">
      <span className="text-rose-700 font-medium">Answer: </span>
      <span className="font-semibold text-slate-900">{correctStr}</span>
    </div>
  );
}
