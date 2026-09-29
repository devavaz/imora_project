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
import {
  WarningCircle,
  Bookmark,
  CheckCircle,
  Eye,
  EyeSlash,
} from "@phosphor-icons/react";
import { isAnswerCorrect, type AnswerValue } from "@/lib/scoring";

/* ------------------------------------------------------------------ */
/* Measured test-day tokens                                            */
/* ------------------------------------------------------------------ */
/**
 * Taken off 2x screenshots of the Inspera reading player (page 1512 x 982 CSS
 * px), the same source as `CdExamShell`'s header/navigator measurements.
 * Re-measure before changing any of them.
 *
 *   body copy        Arial 16px / 22px, black, left aligned (never justified)
 *   group title      17px bold — "Questions 1–3"
 *   option row       40px pitch, full-pane #e9e9e9 band on hover/selection
 *   current question 1px #568cc3 box around the number; others are bare
 */
export const CD = {
  /** Current-question outline + focus ring. Same blue as the navigator. */
  blue: "#568cc3",
  /** Selected / hovered option band. */
  band: "#e9e9e9",
  /** Answer-box and table rule. */
  rule: "#535353",
  /** Dashed drop-target rule. */
  dashed: "#767676",
} as const;

/** Body copy inside the question pane. */
export const CD_BODY = "text-[16px] leading-[22px] text-black";
/** "Questions 1–3" and the paper titles that sit inside skeleton boxes. */
export const CD_TITLE = "text-[17px] font-bold leading-[22px] text-black";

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
      /* The real player shows nothing here, so the flag stays invisible until
         the row is hovered/focused — or until it is actually carrying a mark. */
      className={`shrink-0 inline-flex items-center justify-center w-5 h-5 transition-opacity focus-visible:opacity-100 ${
        marked
          ? "text-amber-500 opacity-100"
          : "text-slate-400 opacity-0 group-hover/q:opacity-100 hover:text-slate-700"
      }`}
    >
      <Bookmark className={`w-3.5 h-3.5 ${marked ? "fill-current" : ""}`} />
    </button>
  );
}

/**
 * The question number to the left of a statement.
 *
 * On test day only the *current* question is boxed (1px #568cc3); every other
 * number is bare bold text. The box is drawn with a transparent border when
 * inactive so nothing shifts as the current question moves down the list.
 */
export function CdQuestionNumber({
  label,
  active,
}: {
  label: React.ReactNode;
  active: boolean;
}) {
  return (
    <span
      className="shrink-0 inline-flex h-[21px] min-w-[19px] items-center justify-center border px-[3px] text-[16px] font-bold leading-none text-black"
      style={{ borderColor: active ? CD.blue : "transparent" }}
    >
      {label}
    </span>
  );
}

/**
 * One answer option — TRUE / FALSE / NOT GIVEN, or an A–G multiple-choice line.
 *
 * The band behind a hovered or selected option runs the full width of the
 * question column and the row sits on a 40px pitch, both measured off the real
 * player. The band is pulled left past the question-number column (19px box +
 * 8px gap) so it starts at the column edge the way it does on test day.
 *
 * Option letters come from the authored choice data and remain visible while
 * answering, so instructions such as "Choose TWO letters, A–E" correspond to
 * what the candidate can see on screen.
 */
export function CdOptionRow({
  type,
  name,
  checked,
  onChange,
  disabled,
  optionLabel,
  text,
  showLabel,
  state,
}: {
  type: "radio" | "checkbox";
  name: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  /** A–G. */
  optionLabel?: string;
  text: React.ReactNode;
  showLabel?: boolean;
  /** Post-submit marking, ours: this option is the right one / was wrongly picked. */
  state?: "right" | "wrong";
}) {
  const band =
    state === "right"
      ? "bg-emerald-50"
      : state === "wrong"
        ? "bg-rose-50"
        : checked
          ? "bg-[#e9e9e9]"
          : "hover:bg-[#e9e9e9]";

  return (
    <label
      className={`-ml-[27px] flex min-h-[40px] cursor-pointer select-none items-center gap-2 py-1 pl-[14px] pr-2 text-[16px] leading-[22px] text-black transition-colors ${band} ${
        disabled ? "cursor-default" : ""
      }`}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="h-[13px] w-[13px] shrink-0 accent-black disabled:opacity-100"
      />
      {showLabel && optionLabel && (
        <span className="shrink-0 font-bold">{optionLabel}</span>
      )}
      <span className="min-w-0">{text}</span>
    </label>
  );
}

/**
 * Drills only, after marking: on a question you got wrong, highlight the line
 * in the passage that decides it. Worded rather than an icon — the bare red "!"
 * this replaced was not found by the one person who went looking for it.
 */
export function EvidenceToggle({
  open,
  onToggle,
  className = "",
}: {
  open: boolean;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-[#767676] hover:text-black ${className}`}
    >
      {open ? <EyeSlash className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      {open ? "Hide evidence" : "Show evidence"}
    </button>
  );
}

/** Status icon after submit — correct / incorrect; on drills, the evidence toggle. */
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
    return <CheckCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />;
  }

  // Correct answers are always shown in ExplainPanel after submit. When a
  // handler is provided (drills), the mark becomes the passage-evidence toggle.
  if (onToggleExplain) {
    return (
      <EvidenceToggle
        open={!!explainOpen}
        onToggle={() => onToggleExplain(qNum)}
        className="mt-0.5"
      />
    );
  }

  return (
    <span
      className="inline-flex items-center justify-center w-4 h-4 rounded-full shrink-0 mt-0.5 bg-rose-100 text-rose-500"
      title="Incorrect"
      aria-label="Incorrect"
    >
      <WarningCircle className="h-3 w-3" />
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
