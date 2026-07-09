"use client";

import React, { useCallback, useState } from "react";
import Image from "next/image";
import { AlertCircle, ArrowDown, Bookmark, CheckCircle2, X } from "lucide-react";
import type { QuestionGroup, QuestionItem } from "@/data/cambridge/types";

/**
 * Render IELTS instructions with the standard keyword phrases bolded. Mirrors
 * the way the official paper highlights TRUE/FALSE/NOT GIVEN, word limits, and
 * similar instruction markers. Keeps everything as React nodes so React 19
 * doesn't warn about un-keyed children when arrays mix raw strings with
 * <strong> elements.
 */
const INSTRUCTION_KEYWORDS = [
  "TRUE",
  "FALSE",
  "NOT GIVEN",
  "YES",
  "NO",
  "NO MORE THAN THREE WORDS AND/OR A NUMBER",
  "NO MORE THAN THREE WORDS",
  "NO MORE THAN TWO WORDS AND/OR A NUMBER",
  "NO MORE THAN TWO WORDS",
  "NO MORE THAN ONE WORD AND/OR A NUMBER",
  "ONE WORD ONLY",
  "ONE WORD AND/OR A NUMBER",
  "A NUMBER",
];

function renderInstructions(text: string): React.ReactNode {
  if (!text) return null;
  // Build a regex that matches any of the keywords as whole tokens. Longer
  // phrases first so "NO MORE THAN TWO WORDS" beats "NO" / "TWO".
  const pattern = new RegExp(
    `(${INSTRUCTION_KEYWORDS.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "g",
  );
  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    if (INSTRUCTION_KEYWORDS.includes(part)) {
      return (
        <strong key={`kw-${idx}`} className="font-semibold text-slate-900">
          {part}
        </strong>
      );
    }
    return <React.Fragment key={`tx-${idx}`}>{part}</React.Fragment>;
  });
}

// Scoring logic lives in @/lib/scoring (pure + unit-tested); re-exported here
// so existing imports from this module keep working.
import { isAnswerCorrect, type AnswerValue } from "@/lib/scoring";
export { scoreGroup, isAnswerCorrect } from "@/lib/scoring";
export type { AnswerValue } from "@/lib/scoring";

interface QuestionRendererProps {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  markedQuestions: Record<number, boolean>;
  onToggleMark: (qNum: number) => void;
  activeQuestion: number;
  setActiveQuestion: (qNum: number) => void;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  /** Optional: URL to the map image used by `map_labeling` groups (listening). */
  mapImageUrl?: string;
  /** Called when the user opens (qNum) or closes (null) an answer explanation. */
  onExplainRequest?: (qNum: number | null) => void;
  /** Paragraph labels from the current passage (e.g. ["A","B","C","D","E"]) used by matching_information. */
  paragraphLabels?: string[];
}

function getAnswerString(answers: Record<number, AnswerValue>, qNum: number): string {
  const v = answers[qNum];
  if (typeof v === "string") return v;
  return "";
}

function getAnswerArray(answers: Record<number, AnswerValue>, qNum: number): string[] {
  const v = answers[qNum];
  if (Array.isArray(v)) return v;
  return [];
}

function FlagButton({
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

/** Tiny inline icon placed next to the flag button. */
function ReviewIcon({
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

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleExplain?.(qNum);
      }}
      className={`inline-flex items-center justify-center w-4 h-4 rounded-full shrink-0 mt-0.5 transition-colors ${
        explainOpen
          ? "bg-rose-200 text-rose-600"
          : "bg-rose-100 text-rose-500 hover:bg-rose-200"
      }`}
      title="See correct answer"
    >
      <AlertCircle className="h-3 w-3" />
    </button>
  );
}

/** Explanation panel that drops below the question row when the icon is tapped. */
function ExplainPanel({
  qNum,
  submitted,
  correctAnswers,
  userAnswer,
  open,
}: {
  qNum: number;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  userAnswer: AnswerValue | undefined;
  open: boolean;
}) {
  if (!submitted || !open) return null;
  const correct = correctAnswers[qNum];
  if (isAnswerCorrect(userAnswer, correct)) return null;
  const correctStr = Array.isArray(correct) ? correct.join(" / ") : (correct ?? "—");
  return (
    <div className="mt-1.5 rounded-md border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800/40 px-2.5 py-2 text-[11px] leading-relaxed">
      <span className="text-rose-700 dark:text-rose-400 font-medium">Answer: </span>
      <span className="font-semibold text-slate-900 dark:text-slate-100">{correctStr}</span>
    </div>
  );
}

/**
 * IELTS-style question row.
 *
 * Layout: a small square number badge with a rose border on the LEFT, then
 * the statement / question body to the right. Answer options sit BELOW the
 * statement, aligned with the statement text (not the badge) via the
 * `QuestionBody` wrapper below.
 *
 * Active/wrong state is reflected as a subtle background tint only — no
 * outer border (the IELTS reference has no card chrome around questions).
 */
function QuestionShell({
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
  const tintCls = wrong
    ? "bg-rose-50/50"
    : active
      ? "bg-slate-50"
      : "";

  return (
    <div
      ref={(el) => registerQuestionRef(qNum, el)}
      onClick={() => setActiveQuestion(qNum)}
      onContextMenu={(e) => {
        e.preventDefault();
        onToggleMark(qNum);
      }}
      className={`flex gap-3 px-2 py-2 -mx-2 rounded-md transition-colors ${tintCls}`}
    >
      {hideNumber ? (
        // The box already shows the number; render a list bullet instead.
        <span
          className="shrink-0 mt-[0.6rem] w-1.5 h-1.5 rounded-full bg-slate-400"
          aria-hidden
        />
      ) : (
        /* Boxed red number badge (one of the only two reds on screen) */
        <span className="shrink-0 inline-flex items-center justify-center w-6 h-6 mt-0.5 border border-rose-500 text-slate-900 font-mono text-xs leading-none">
          {qNum}
        </span>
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
          open={!!explainOpen}
        />
      </div>
    </div>
  );
}

function TextInput({
  qNum,
  value,
  onAnswer,
  placeholder,
  disabled,
  review,
}: {
  qNum: number;
  value: string;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  placeholder?: string;
  disabled?: boolean;
  // When provided (after submit) the box is colour-coded and, if the response
  // was wrong, the correct answer is revealed inline next to it.
  review?: { correct: AnswerValue | undefined };
}) {
  const ok = review ? isAnswerCorrect(value, review.correct) : false;
  const stateCls = review
    ? ok
      ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
      : "border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
    : "border-slate-400 bg-white text-slate-900 focus:border-slate-700 focus:ring-1 focus:ring-slate-300 dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100";
  return (
    <span className="inline-flex items-baseline gap-1 align-middle">
      <input
        type="text"
        value={value}
        onChange={(e) => onAnswer(qNum, e.target.value)}
        placeholder={String(qNum)}
        title={placeholder}
        aria-label={`Question ${qNum}${placeholder ? ` — ${placeholder}` : ""}`}
        disabled={disabled}
        className={`inline-block min-w-[120px] max-w-full border px-3 py-1 text-center align-middle text-sm font-semibold outline-none transition-colors placeholder:font-bold placeholder:text-slate-500 dark:placeholder:text-slate-400 disabled:opacity-100 ${stateCls}`}
      />
      {review && !ok && (
        <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
          {Array.isArray(review.correct) ? review.correct.join(" / ") : (review.correct ?? "—")}
        </span>
      )}
    </span>
  );
}

function renderContextWithBlanks(
  context: string,
  range: [number, number],
  answers: Record<number, AnswerValue>,
  onAnswer: (qNum: number, value: AnswerValue) => void,
  submitted: boolean,
  counterRef?: { value: number },
  opts?: {
    correctAnswers?: Record<number, AnswerValue>;
    registerQuestionRef?: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion?: (qNum: number) => void;
  },
) {
  // Replace each "N_____" placeholder with an inline input. The context uses
  // patterns like "1_____" or just "_____" (in order). Every node returned is
  // wrapped in a keyed Fragment so React 19 doesn't warn about mixed
  // string/element children when this array is rendered.
  //
  // `counterRef` lets the caller thread a shared positional counter across
  // multiple invocations (e.g. one per table cell). Without it, anonymous
  // `_____` placeholders in adjacent cells would all bind to range[0]. Current
  // extracted data always uses explicit "N_____" so this is defensive.
  // A leading question number may be glued ("1_____") or spaced ("1 _____")
  // before the blank. Capture it (and swallow the gap) so it isn't left in the
  // text as a duplicate of the number badge we render next to the input.
  // The question number may sit before the gap ("1_____") or after it in
  // parentheses ("_____ (1)"); capture either and swallow it so it isn't left
  // in the text as a duplicate of the number now shown inside the input box.
  const placeholderRe = /(?:(\d+)\.?\s*)?(?:_{3,}|\.{3,}|…+)(?:\s*\((\d+)\))?/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  const ownCounter = counterRef ?? { value: range[0] };
  let match: RegExpExecArray | null;
  let pushedCount = 0;

  const push = (node: React.ReactNode) => {
    nodes.push(
      <React.Fragment key={`ctx-${pushedCount++}`}>{node}</React.Fragment>,
    );
  };

  while ((match = placeholderRe.exec(context)) !== null) {
    if (match.index > lastIndex) {
      push(context.slice(lastIndex, match.index));
    }
    const explicit = match[1]
      ? Number(match[1])
      : match[2]
        ? Number(match[2])
        : null;
    const qNum = explicit ?? ownCounter.value;
    if (qNum >= range[0] && qNum <= range[1]) {
      const v = answers[qNum];
      const strVal = typeof v === "string" ? v : "";
      push(
        <span
          ref={
            opts?.registerQuestionRef
              ? (el) => opts.registerQuestionRef!(qNum, el)
              : undefined
          }
          onClick={() => opts?.setActiveQuestion?.(qNum)}
          className="inline-block align-middle mx-0.5"
        >
          <TextInput
            qNum={qNum}
            value={strVal}
            onAnswer={onAnswer}
            disabled={submitted}
            review={submitted ? { correct: opts?.correctAnswers?.[qNum] } : undefined}
          />
        </span>,
      );
      if (explicit === null) ownCounter.value += 1;
    } else {
      push(match[0]);
    }
    lastIndex = placeholderRe.lastIndex;
  }
  if (lastIndex < context.length) {
    push(context.slice(lastIndex));
  }
  return nodes;
}

/**
 * Render a completion item's prompt with its gap as an inline boxed input. When
 * the prompt contains a "_____" marker the box replaces it in place (mid- or
 * end-of-sentence, like the real exam); otherwise the box is appended after the
 * prompt text. Either way the box shows the question number until answered.
 */
/** Strip embedded option labels+text from a multiple-choice prompt.
 * Some source data concatenates options into the prompt string
 * ("…question? A opt1 B opt2 C opt3 D opt4"). When options are
 * provided separately, only the question stem is shown here. */
function extractStem(
  prompt: string,
  opts: { label: string; text: string }[],
): string {
  if (!opts.length) return prompt;
  const firstText = opts[0].text?.trim();
  if (!firstText || firstText.length < 3) return prompt;
  const idx = prompt.indexOf(firstText);
  if (idx === -1) return prompt;
  return prompt.slice(0, idx).replace(/\s+[A-Z]\s*$/, "").trim() || prompt;
}

function renderItemPrompt(
  prompt: string,
  qNum: number,
  answers: Record<number, AnswerValue>,
  onAnswer: (qNum: number, value: AnswerValue) => void,
  submitted: boolean,
  correctAnswers?: Record<number, AnswerValue>,
) {
  if (/_{3,}|\.{3,}|…+/.test(prompt)) {
    return renderContextWithBlanks(
      prompt,
      [qNum, qNum],
      answers,
      onAnswer,
      submitted,
      undefined,
      correctAnswers ? { correctAnswers } : undefined,
    );
  }
  const v = answers[qNum];
  const strVal = typeof v === "string" ? v : "";
  return (
    <>
      {prompt}{" "}
      <span className="inline-block align-middle">
        <TextInput
          qNum={qNum}
          value={strVal}
          onAnswer={onAnswer}
          disabled={submitted}
          review={submitted && correctAnswers ? { correct: correctAnswers[qNum] } : undefined}
        />
      </span>
    </>
  );
}

function ContextBlock({
  group,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  registerQuestionRef,
  setActiveQuestion,
}: {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  setActiveQuestion: (qNum: number) => void;
}) {
  if (!group.context) return null;
  const ctx = group.context;
  // Threaded into every inline blank so the gaps support post-submit review,
  // focus tracking, and footer-navigator scroll — the notes ARE the answer
  // surface for these types (no duplicate items list below).
  const blankOpts = { correctAnswers, registerQuestionRef, setActiveQuestion };
  const looksLikeTable = ctx.includes("|") && ctx.includes("\n");

  // ─── Flow chart: bracketed-node syntax, one `[...]` per line ─────────
  // Linear vertical chart; connector lines (arrows, ↓, blanks) are ignored.
  // Blanks inside a node (`_____` or `N_____`) become typed inputs.
  if (group.type === "flow_chart_completion") {
    const nodeRe = /^\s*\[([\s\S]+?)\]\s*$/;
    const nodeTexts = ctx
      .split("\n")
      .map((line) => {
        const m = line.match(nodeRe);
        return m ? m[1].trim() : null;
      })
      .filter((n): n is string => n !== null);

    // Only render as a flow chart if we got at least 2 nodes — otherwise
    // fall through to plain-prose rendering as a safety net.
    if (nodeTexts.length >= 2) {
      const sharedCounter = { value: group.range[0] };
      return (
        <div className="border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 p-4 flex flex-col items-stretch gap-1.5">
          {nodeTexts.map((nodeText, idx) => (
            <React.Fragment key={idx}>
              <div className="border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100 text-center min-h-[40px] flex items-center justify-center">
                <span className="inline-flex flex-wrap items-center justify-center gap-1">
                  {renderContextWithBlanks(
                    nodeText,
                    group.range,
                    answers,
                    onAnswer,
                    submitted,
                    sharedCounter,
                    blankOpts,
                  )}
                </span>
              </div>
              {idx < nodeTexts.length - 1 && (
                <div className="flex justify-center">
                  <ArrowDown
                    className="h-4 w-4 text-muted-foreground/45"
                    strokeWidth={2}
                  />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    }
    // Fall through to plain prose rendering below.
  }

  if (looksLikeTable) {
    const lines = ctx.split("\n");
    const tableLines: string[] = [];
    const headerLines: string[] = [];
    let inTable = false;
    for (const line of lines) {
      // Match lines that contain `|` regardless of whether they start with it
      // (Cambridge data uses "Col1 | Col2 | Col3" not "| Col1 | Col2 |" format).
      if (line.includes("|")) {
        inTable = true;
        tableLines.push(line);
      } else if (!inTable) {
        headerLines.push(line);
      } else {
        // line after table — treat as trailing
        headerLines.push(line);
      }
    }
    const rows = tableLines
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => l.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()));
    // Skip separator row (e.g. ":---")
    const filtered = rows.filter((r) => !r.every((cell) => /^[: -]+$/.test(cell)));
    const [headerRow, ...bodyRows] = filtered;

    // Only render as an HTML table when parsing produced actual data rows.
    // If no body rows exist (e.g. a cross-section diagram that uses "|" as a
    // visual separator, not a real table), fall through to the prose renderer
    // below so blanks still become typed inputs.
    if (headerRow && bodyRows.length > 0) {
      // Share a single positional counter across every body cell so anonymous
      // "_____" placeholders bind in document order, not per-cell.
      const sharedCounter = { value: group.range[0] };
      const renderCell = (cell: string) =>
        renderContextWithBlanks(
          cell,
          group.range,
          answers,
          onAnswer,
          submitted,
          sharedCounter,
          blankOpts,
        );
      return (
        <div className="border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 space-y-0 overflow-hidden">
          {headerLines.filter((l) => l.trim().length > 0).map((line, idx) => (
            <p key={idx} className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-line px-4 pt-3">
              {line.replace(/\*\*/g, "")}
            </p>
          ))}
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-800 dark:border-slate-300">
                  {headerRow.map((c, i) => (
                    <th key={i} className="border border-slate-300 dark:border-slate-600 px-3 py-2 text-left font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800">
                      {c.replace(/\*\*/g, "")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyRows.map((row, ri) => (
                  <tr key={ri} className={ri % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-slate-50/60 dark:bg-slate-800/40"}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="border border-slate-200 dark:border-slate-700 px-3 py-2.5 align-top text-slate-800 dark:text-slate-200 leading-[2.2]">
                        {ci === 0 && !/(?:_{3,}|\.{3,}|…+)/.test(cell) ? (
                          <span className="font-semibold">{cell.replace(/\*\*/g, "")}</span>
                        ) : (
                          renderCell(cell)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }
  }

  const lines = ctx.split("\n");
  const lineHasBlank = (l: string) => /(?:_{3,}|\.{3,}|…+)/.test(l);

  // Note/summary completion types always render line-by-line so the structured
  // notes form is preserved — prose-collapsing destroys the visual hierarchy.
  const isNoteType =
    group.type === "note_completion" || group.type === "summary_completion";
  const isStructured =
    isNoteType ||
    lines.some((l) => /^\s*[•\-–—]/.test(l) || /^\s*\d+[.)]\s/.test(l));

  if (isStructured) {
    const proseCounter = { value: group.range[0] };
    return (
      <div className="border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-foreground">
        <div className="px-5 py-4 space-y-0">
          {lines.map((line, i) =>
            line.trim().length === 0 ? (
              <div key={i} className="h-3" aria-hidden />
            ) : isNoteType && !lineHasBlank(line) && line.trim().length < 60 ? (
              // Section header inside the notes form (e.g. "Health Condition")
              <div
                key={i}
                className="font-bold text-slate-900 dark:text-slate-100 mt-3 mb-0.5 first:mt-0"
              >
                {line.trim()}
              </div>
            ) : (
              <div key={i} className="leading-[2.6] text-slate-800 dark:text-slate-200">
                {renderContextWithBlanks(
                  line,
                  group.range,
                  answers,
                  onAnswer,
                  submitted,
                  proseCounter,
                  blankOpts,
                )}
              </div>
            ),
          )}
        </div>
      </div>
    );
  }

  // Flowing prose: soft-wrapped source lines are joined with a space so the
  // paragraph renders as continuous text with inline answer boxes.
  const proseText = lines.join(" ").replace(/ {2,}/g, " ").trim();
  return (
    <div className="border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-foreground">
      <p className="px-5 py-4 leading-[2.6] text-slate-800 dark:text-slate-200">
        {renderContextWithBlanks(
          proseText,
          group.range,
          answers,
          onAnswer,
          submitted,
          { value: group.range[0] },
          blankOpts,
        )}
      </p>
    </div>
  );
}

function ChoicesPool({ choices, title }: { choices: { label: string; text: string }[]; title?: string }) {
  return (
    <div className="border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900">
      {title && (
        <div className="border-b border-slate-300 dark:border-slate-600 px-4 py-2 bg-slate-50 dark:bg-slate-800">
          <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            {title}
          </h5>
        </div>
      )}
      <ul className="px-4 py-3 space-y-1.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
        {choices.map((c) => (
          <li key={c.label} className="flex gap-3">
            <span className="font-mono font-bold text-slate-700 dark:text-slate-300 shrink-0 w-6">{c.label}</span>
            <span>{c.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HeadingsList({ choices }: { choices: { label: string; text: string }[] }) {
  return (
    <div className="border-2 border-slate-800 rounded-sm bg-white dark:bg-slate-900">
      <div className="border-b-2 border-slate-800 py-2 px-4 text-center">
        <span className="text-sm font-bold tracking-wide text-slate-900 dark:text-slate-100 uppercase">
          List of Headings
        </span>
      </div>
      <ul className="py-3 px-5 space-y-1.5">
        {choices.map((c) => (
          <li key={c.label} className="flex gap-3 text-sm text-slate-800 dark:text-slate-200 leading-snug">
            <span className="font-mono text-slate-600 dark:text-slate-400 shrink-0 w-8">{c.label}</span>
            <span>{c.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MapLabelingBlock({ url, label = "Map / Plan", emptyText = "[Map image not available — refer to the audio]" }: { url?: string; label?: string; emptyText?: string }) {
  const [errored, setErrored] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  if (!url || errored) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-secondary/20 px-4 py-6 text-center text-[11px] text-muted-foreground">
        {emptyText}
      </div>
    );
  }

  return (
    <>
      <figure className="rounded-xl border border-border bg-card overflow-hidden">
        <figcaption className="flex items-center justify-between px-3 py-2 bg-secondary/30 border-b border-border">
          <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-mono">
            {label}
          </span>
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="text-[10px] font-semibold text-blue-700 hover:underline cursor-pointer"
          >
            Click to enlarge
          </button>
        </figcaption>
        <Image
          src={url}
          alt="Map for labelling"
          width={1400}
          height={900}
          sizes="(max-width: 768px) 100vw, 50vw"
          onClick={() => setZoomed(true)}
          onError={() => setErrored(true)}
          className="w-full h-auto block cursor-zoom-in bg-white"
        />
      </figure>

      {zoomed && (
        <div
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-6 cursor-zoom-out"
          role="dialog"
          aria-label="Enlarged map view"
        >
          <Image
            src={url}
            alt="Map for labelling — enlarged"
            width={1800}
            height={1200}
            sizes="100vw"
            className="max-w-full max-h-full object-contain rounded-lg shadow-2xl bg-white w-auto h-auto"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            onClick={() => setZoomed(false)}
            className="absolute top-4 right-4 rounded-full p-2 bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
            aria-label="Close enlarged view"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}

export function QuestionRenderer({
  group,
  answers,
  onAnswer,
  markedQuestions,
  onToggleMark,
  activeQuestion,
  setActiveQuestion,
  registerQuestionRef,
  submitted,
  correctAnswers,
  mapImageUrl,
  onExplainRequest,
  paragraphLabels,
}: QuestionRendererProps) {
  const [openExplain, setOpenExplain] = useState<number | null>(null);

  const handleToggleExplain = useCallback((qNum: number) => {
    setOpenExplain((prev) => {
      const next = prev === qNum ? null : qNum;
      onExplainRequest?.(next);
      return next;
    });
  }, [onExplainRequest]);

  const shellProps = (qNum: number) => ({
    qNum,
    active: activeQuestion === qNum,
    marked: !!markedQuestions[qNum],
    onToggleMark,
    setActiveQuestion,
    registerQuestionRef,
    submitted,
    correctAnswers,
    userAnswer: answers[qNum],
    wrong: submitted && !isAnswerCorrect(answers[qNum], correctAnswers[qNum]),
    explainOpen: openExplain === qNum,
    onToggleExplain: handleToggleExplain,
  });

  const cleanStr = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const hasWordLimitInInstructions =
    group.wordLimit &&
    group.instructions &&
    cleanStr(group.instructions).includes(cleanStr(group.wordLimit));

  const Heading = (
    <div className="space-y-2">
      <h4 className="text-base font-semibold text-slate-900">
        Questions {group.range[0]}&ndash;{group.range[1]}
      </h4>
      <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
        {renderInstructions(group.instructions)}
      </p>
      {group.wordLimit && !hasWordLimitInInstructions && (
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-900">
          {group.wordLimit}
        </p>
      )}
    </div>
  );

  switch (group.type) {
    case "true_false_not_given":
    case "yes_no_not_given": {
      const options =
        group.type === "true_false_not_given"
          ? (["TRUE", "FALSE", "NOT GIVEN"] as const)
          : (["YES", "NO", "NOT GIVEN"] as const);
      // Short column headers: T/F/NG or Y/N/NG
      const shortLabels =
        group.type === "true_false_not_given"
          ? (["T", "F", "NG"] as const)
          : (["Y", "N", "NG"] as const);
      return (
        <div className="space-y-4">
          {Heading}
          {/* IELTS paper-style table: items × T/F/NG radio columns */}
          <div className="border border-slate-400 dark:border-slate-600 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2 border-slate-900">
                  <th className="text-left px-4 py-3 font-semibold text-slate-900">
                    Items
                  </th>
                  {options.map((opt, i) => (
                    <th
                      key={opt}
                      className="px-2 py-3 text-center font-semibold text-slate-900 border-l border-slate-300 w-14"
                      title={opt}
                    >
                      <span className="hidden sm:inline">{opt}</span>
                      <span className="sm:hidden">{shortLabels[i]}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {group.items.map((item) => {
                  const val = getAnswerString(answers, item.number);
                  const isWrong = submitted && !isAnswerCorrect(answers[item.number], correctAnswers[item.number]);
                  const isCorrect = submitted && isAnswerCorrect(answers[item.number], correctAnswers[item.number]);
                  const rowBg = isWrong
                    ? "bg-rose-50/60"
                    : isCorrect
                      ? "bg-emerald-50/40"
                      : activeQuestion === item.number
                        ? "bg-slate-50"
                        : "bg-white";
                  return (
                    <tr
                      key={item.number}
                      ref={(el) => registerQuestionRef(item.number, el)}
                      onClick={() => setActiveQuestion(item.number)}
                      className={`border-t border-slate-200 transition-colors ${rowBg}`}
                    >
                      <td className="px-4 py-3 align-middle">
                        <div className="flex items-start gap-2.5">
                          <span className="shrink-0 inline-flex items-center justify-center w-6 h-6 mt-0.5 border border-rose-500 text-slate-900 font-mono text-xs leading-none">
                            {item.number}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-slate-900 leading-snug">
                              {item.prompt}
                            </p>
                            <ExplainPanel
                              qNum={item.number}
                              submitted={submitted}
                              correctAnswers={correctAnswers}
                              userAnswer={answers[item.number]}
                              open={openExplain === item.number}
                            />
                          </div>
                          <ReviewIcon
                            qNum={item.number}
                            submitted={submitted}
                            correctAnswers={correctAnswers}
                            userAnswer={answers[item.number]}
                            explainOpen={openExplain === item.number}
                            onToggleExplain={handleToggleExplain}
                          />
                          <FlagButton
                            qNum={item.number}
                            marked={!!markedQuestions[item.number]}
                            onToggleMark={onToggleMark}
                          />
                        </div>
                      </td>
                      {options.map((opt) => {
                        const selected = val === opt;
                        return (
                          <td
                            key={opt}
                            className="px-2 py-3 text-center align-middle border-l border-slate-200"
                          >
                            <label className="inline-flex items-center justify-center cursor-pointer">
                              <input
                                type="radio"
                                name={`q-${item.number}`}
                                checked={selected}
                                onChange={() => onAnswer(item.number, opt)}
                                disabled={submitted}
                                className="w-4 h-4 accent-slate-700"
                              />
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    case "matching_headings": {
      const choices = group.choices ?? [];
      return (
        <div className="space-y-5">
          {Heading}
          {choices.length > 0 && <HeadingsList choices={choices} />}
          <div className="space-y-2">
            {group.items.map((item) => {
              const val = getAnswerString(answers, item.number);
              const isWrong = submitted && !isAnswerCorrect(answers[item.number], correctAnswers[item.number]);
              const isCorrect = submitted && isAnswerCorrect(answers[item.number], correctAnswers[item.number]);
              return (
                <div
                  key={item.number}
                  ref={(el) => registerQuestionRef(item.number, el)}
                  onClick={() => setActiveQuestion(item.number)}
                  className={`flex flex-col px-2 py-2 -mx-2 rounded-md transition-colors ${
                    isWrong ? "bg-rose-50/50" : isCorrect ? "bg-emerald-50/40" : activeQuestion === item.number ? "bg-slate-50" : ""
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="shrink-0 inline-flex items-center justify-center w-6 h-6 border border-rose-500 text-slate-900 font-mono text-xs leading-none">
                      {item.number}
                    </span>
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200 shrink-0 w-24">
                      {item.prompt || `Paragraph ${String.fromCharCode(64 + (item.number - group.range[0] + 1))}`}
                    </span>
                    <select
                      value={val}
                      disabled={submitted}
                      onChange={(e) => onAnswer(item.number, e.target.value)}
                      className="flex-1 bg-white dark:bg-slate-900 border border-slate-400 dark:border-slate-600 text-sm px-2 py-1.5 focus:border-slate-700 outline-none text-slate-800 dark:text-slate-200"
                    >
                      <option value="">— Select —</option>
                      {choices.map((c) => (
                        <option key={c.label} value={c.label}>
                          {c.label}. {c.text}
                        </option>
                      ))}
                    </select>
                    <ReviewIcon
                      qNum={item.number}
                      submitted={submitted}
                      correctAnswers={correctAnswers}
                      userAnswer={answers[item.number]}
                      explainOpen={openExplain === item.number}
                      onToggleExplain={handleToggleExplain}
                    />
                    <FlagButton qNum={item.number} marked={!!markedQuestions[item.number]} onToggleMark={onToggleMark} />
                  </div>
                  <ExplainPanel
                    qNum={item.number}
                    submitted={submitted}
                    correctAnswers={correctAnswers}
                    userAnswer={answers[item.number]}
                    open={openExplain === item.number}
                  />
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    case "matching_information": {
      // Build the list of paragraph labels for the dropdown.
      // Prefer the labels from the actual passage (passed as prop); fall back to
      // parsing the instruction text (e.g. "paragraphs A–G"), then default A–D.
      let paraLabels: string[] = paragraphLabels ?? [];
      if (paraLabels.length === 0) {
        const paraMatch = group.instructions?.match(/([A-Z])\s*[–—-]\s*([A-Z])/);
        if (paraMatch) {
          const start = paraMatch[1].charCodeAt(0);
          const end = paraMatch[2].charCodeAt(0);
          for (let c = start; c <= end; c++) paraLabels.push(String.fromCharCode(c));
        } else {
          paraLabels = ["A", "B", "C", "D"];
        }
      }
      return (
        <div className="space-y-4">
          {Heading}
          <div className="space-y-2.5">
            {group.items.map((item) => {
              const val = getAnswerString(answers, item.number);
              return (
                <QuestionShell {...shellProps(item.number)} key={item.number}>
                  <>
                    <p className="text-sm text-foreground leading-relaxed mb-2">
                      {item.prompt}
                    </p>
                    <select
                      value={val}
                      disabled={submitted}
                      onChange={(e) => onAnswer(item.number, e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-400 dark:border-slate-600 text-sm px-2 py-1.5 focus:border-slate-700 outline-none"
                    >
                      <option value="">— Select paragraph —</option>
                      {paraLabels.map((label) => (
                        <option key={label} value={label}>
                          Paragraph {label}
                        </option>
                      ))}
                    </select>
                  </>
                </QuestionShell>
              );
            })}
          </div>
        </div>
      );
    }


    case "matching_features": {
      const choices = group.choices ?? [];
      return (
        <div className="space-y-4">
          {Heading}
          <ChoicesPool
            choices={choices}
            title="List of Options"
          />
          {/* IELTS paper-style table: items × option radio buttons */}
          <div className="border border-slate-400 dark:border-slate-600 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2 border-slate-900">
                  <th className="text-left px-4 py-3 font-semibold text-slate-900">
                    Items
                  </th>
                  {choices.map((c) => (
                    <th
                      key={c.label}
                      className="px-3 py-3 text-center font-semibold text-slate-900 border-l border-slate-300 w-12"
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {group.items.map((item) => {
                  const val = getAnswerString(answers, item.number);
                  const isWrong = submitted && !isAnswerCorrect(answers[item.number], correctAnswers[item.number]);
                  const isCorrect = submitted && isAnswerCorrect(answers[item.number], correctAnswers[item.number]);
                  const rowBg = isWrong
                    ? "bg-rose-50/60"
                    : isCorrect
                      ? "bg-emerald-50/40"
                      : activeQuestion === item.number
                        ? "bg-slate-50"
                        : "bg-white";
                  return (
                    <tr
                      key={item.number}
                      ref={(el) => registerQuestionRef(item.number, el)}
                      onClick={() => setActiveQuestion(item.number)}
                      className={`border-t border-slate-200 transition-colors ${rowBg}`}
                    >
                      <td className="px-4 py-3 align-middle">
                        <div className="flex items-start gap-2.5">
                          <span className="shrink-0 inline-flex items-center justify-center w-6 h-6 mt-0.5 border border-rose-500 text-slate-900 font-mono text-xs leading-none">
                            {item.number}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-slate-900 leading-snug">
                              {item.prompt}
                            </p>
                            <ExplainPanel
                              qNum={item.number}
                              submitted={submitted}
                              correctAnswers={correctAnswers}
                              userAnswer={answers[item.number]}
                              open={openExplain === item.number}
                            />
                          </div>
                          <ReviewIcon
                            qNum={item.number}
                            submitted={submitted}
                            correctAnswers={correctAnswers}
                            userAnswer={answers[item.number]}
                            explainOpen={openExplain === item.number}
                            onToggleExplain={handleToggleExplain}
                          />
                          <FlagButton
                            qNum={item.number}
                            marked={!!markedQuestions[item.number]}
                            onToggleMark={onToggleMark}
                          />
                        </div>
                      </td>
                      {choices.map((c) => {
                        const selected = val === c.label;
                        return (
                          <td
                            key={c.label}
                            className="px-3 py-3 text-center align-middle border-l border-slate-200"
                          >
                            <label className="inline-flex items-center justify-center cursor-pointer">
                              <input
                                type="radio"
                                name={`q-${item.number}`}
                                checked={selected}
                                onChange={() => onAnswer(item.number, c.label)}
                                disabled={submitted}
                                className="w-4 h-4 accent-slate-700"
                              />
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    case "matching_sentence_endings": {
      const choices = group.choices ?? [];
      return (
        <div className="space-y-4">
          {Heading}
          <ChoicesPool
            choices={choices}
            title="List of Endings"
          />
          <div className="space-y-2.5">
            {group.items.map((item) => {
              const val = getAnswerString(answers, item.number);
              return (
                <QuestionShell {...shellProps(item.number)} key={item.number}>
                  <>
                    <p className="text-sm text-foreground leading-relaxed mb-2">
                      {item.prompt}
                    </p>
                    <select
                      value={val}
                      disabled={submitted}
                      onChange={(e) => onAnswer(item.number, e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-400 dark:border-slate-600 text-sm px-2 py-1.5 focus:border-slate-700 outline-none"
                    >
                      <option value="">— Select —</option>
                      {choices.map((c) => (
                        <option key={c.label} value={c.label}>
                          {c.label}. {c.text}
                        </option>
                      ))}
                    </select>
                  </>
                </QuestionShell>
              );
            })}
          </div>
        </div>
      );
    }

    case "multiple_choice": {
      return (
        <div className="space-y-4">
          {Heading}
          <div className="space-y-4">
            {group.items.map((item) => {
              const val = getAnswerString(answers, item.number);
              // Options usually live on the item (Cambridge shape); fall back to
              // the shared group.choices pool (Daily-drill shape) so the question
              // never renders empty. Mirrors the multiple_choice_multi case.
              const opts = (item.options?.length ? item.options : group.choices) ?? [];
              return (
                <QuestionShell {...shellProps(item.number)} key={item.number}>
                  <>
                    <p className="text-sm text-slate-900 leading-snug mb-2">
                      {extractStem(item.prompt, opts)}
                    </p>
                    <div className="space-y-1">
                      {opts.length > 0 ? (
                        opts.map((opt) => {
                          const selected = val === opt.label;
                          return (
                            <label
                              key={opt.label}
                              className="flex items-start gap-2 text-sm text-slate-800 cursor-pointer select-none py-0.5"
                            >
                              <input
                                type="radio"
                                name={`q-${item.number}`}
                                checked={selected}
                                onChange={() => onAnswer(item.number, opt.label)}
                                disabled={submitted}
                                className="mt-1 w-3.5 h-3.5 accent-slate-700"
                              />
                              <span className="font-semibold text-slate-700 shrink-0">{opt.label}</span>
                              <span className={`leading-snug ${selected ? "text-slate-900" : ""}`}>
                                {opt.text}
                              </span>
                            </label>
                          );
                        })
                      ) : (
                        <div className="mt-2">
                          <TextInput
                            qNum={item.number}
                            value={val}
                            onAnswer={onAnswer}
                            disabled={submitted}
                          />
                        </div>
                      )}
                    </div>
                  </>
                </QuestionShell>
              );
            })}
          </div>
        </div>
      );
    }

    case "multiple_choice_multi": {
      // Multi-select grouped under the range; same option-list is repeated per item per the schema,
      // but we render a single picker with the answer applied to ALL items in the range.
      const first: QuestionItem | undefined = group.items[0];
      // Options live on items[0].options (Cambridge shape) OR on group.choices
      // (the Daily-drill shape — shared pool, empty item prompts).
      const opts = (first?.options?.length ? first.options : group.choices) ?? [];
      const expectedCount = group.range[1] - group.range[0] + 1;
      // Use the FIRST question number to hold the canonical array; mirror across the range.
      const canonical = group.range[0];
      const selected = getAnswerArray(answers, canonical);

      const toggle = (label: string) => {
        if (submitted) return;
        let next: string[];
        if (selected.includes(label)) {
          next = selected.filter((l) => l !== label);
        } else if (selected.length >= expectedCount) {
          // replace the oldest selection
          next = [...selected.slice(1), label];
        } else {
          next = [...selected, label];
        }
        // mirror to every q in the range so answered-state reflects correctly
        for (let n = group.range[0]; n <= group.range[1]; n += 1) {
          onAnswer(n, next);
        }
      };

      return (
        <div className="space-y-4">
          {Heading}
          <div
            ref={(el) => {
              for (let n = group.range[0]; n <= group.range[1]; n += 1) {
                registerQuestionRef(n, el);
              }
            }}
            onClick={() => setActiveQuestion(group.range[0])}
            className={`flex gap-3 px-2 py-2 -mx-2 rounded-md transition-colors ${
              activeQuestion >= group.range[0] && activeQuestion <= group.range[1]
                ? "bg-slate-50"
                : ""
            }`}
          >
            <span className="shrink-0 inline-flex items-center justify-center min-w-6 h-6 px-1 mt-0.5 border border-rose-500 text-slate-900 font-mono text-xs leading-none">
              {group.range[0]}&ndash;{group.range[1]}
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-2 mb-1">
                {first?.prompt ? (
                  <p className="text-sm text-slate-900 leading-snug">{first.prompt}</p>
                ) : <span />}
                <span className="text-[10px] font-mono text-slate-500 shrink-0">
                  {selected.length}/{expectedCount}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-2">Select <strong className="font-semibold text-slate-900 dark:text-slate-100">{expectedCount}</strong> answers. ({selected.length}/{expectedCount} chosen)</p>
              <div className="space-y-1">
                {opts.map((opt) => {
                  const checked = selected.includes(opt.label);
                  return (
                    <label
                      key={opt.label}
                      className="flex items-start gap-2 text-sm text-slate-800 cursor-pointer select-none py-0.5"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(opt.label)}
                        disabled={submitted}
                        className="mt-1 w-3.5 h-3.5 accent-slate-700"
                      />
                      <span className="font-semibold text-slate-700 shrink-0">{opt.label}</span>
                      <span className={`leading-snug ${checked ? "text-slate-900" : ""}`}>
                        {opt.text}
                      </span>
                    </label>
                  );
                })}
              </div>
              {submitted && (
                <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                  {Array.from({ length: expectedCount }, (_, i) => group.range[0] + i).map((qNum) => {
                    const ok = isAnswerCorrect(answers[qNum], correctAnswers[qNum]);
                    return (
                      <span
                        key={qNum}
                        className={
                          ok
                            ? "text-slate-700"
                            : "text-rose-600"
                        }
                      >
                        Q{qNum}: {ok ? "OK" : Array.isArray(correctAnswers[qNum]) ? (correctAnswers[qNum] as string[]).join("/") : (correctAnswers[qNum] ?? "—")}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    case "summary_completion":
    case "note_completion":
    case "table_completion":
    case "flow_chart_completion": {
      const hasContext = !!group.context;
      const contextHasBlanks = hasContext && /(?:_{3,}|\.{3,}|…+)/.test(group.context!);

      // Find which question numbers are covered by blanks in the context.
      // Mirrors renderContextWithBlanks: explicit "N_____" or "_____ (N)" are
      // assigned by number; anonymous "_____" are assigned positionally from
      // range[0] upward. Both forms count as covered.
      const contextCovered = new Set<number>();
      if (contextHasBlanks) {
        const blankRe = /(?:(\d+)\.?\s*)?(?:_{3,}|\.{3,}|…+)(?:\s*\((\d+)\))?/g;
        let bm: RegExpExecArray | null;
        let counter = group.range[0];
        while ((bm = blankRe.exec(group.context!)) !== null) {
          const explicit = bm[1] ? Number(bm[1]) : bm[2] ? Number(bm[2]) : null;
          const qNum = explicit ?? counter;
          if (qNum >= group.range[0] && qNum <= group.range[1]) {
            contextCovered.add(qNum);
            if (explicit === null) counter += 1;
          }
        }
      }
      // Items not covered by the context → render individually below
      const uncoveredItems = group.items.filter((it) => !contextCovered.has(it.number));

      return (
        <div className="space-y-4">
          {Heading}
          {hasContext && (
            contextHasBlanks ? (
              <ContextBlock
                group={group}
                answers={answers}
                onAnswer={onAnswer}
                submitted={submitted}
                correctAnswers={correctAnswers}
                registerQuestionRef={registerQuestionRef}
                setActiveQuestion={setActiveQuestion}
              />
            ) : (
              <h5 className="font-semibold text-slate-800">{group.context}</h5>
            )
          )}
          {group.choices && group.choices.length > 0 && (
            <ChoicesPool choices={group.choices} title="Options" />
          )}
          {/* Show items when: no context, context has no blanks, or some items aren't in the context */}
          {(!hasContext || !contextHasBlanks || uncoveredItems.length > 0) && (
            <div className="space-y-2.5">
              {(contextHasBlanks ? uncoveredItems : group.items).map((item) => (
                <QuestionShell {...shellProps(item.number)} key={item.number} hideNumber={false}>
                  <p className="text-sm text-foreground/90 leading-relaxed">
                    {renderItemPrompt(item.prompt, item.number, answers, onAnswer, submitted, correctAnswers)}
                  </p>
                </QuestionShell>
              ))}
            </div>
          )}
        </div>
      );
    }

    case "sentence_completion":
    case "diagram_labeling": {
      return (
        <div className="space-y-4">
          {Heading}
          {group.imageUrl && (
            <MapLabelingBlock url={group.imageUrl} label="Diagram" emptyText="[Diagram image not available]" />
          )}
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

    case "short_answer": {
      return (
        <div className="space-y-4">
          {Heading}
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

    case "map_labeling": {
      // Listening-only. Render a placeholder map area + a reference list of
      // choices (if provided) + one input per item.
      const choices = group.choices ?? [];
      return (
        <div className="space-y-4">
          {Heading}
          <MapLabelingBlock url={mapImageUrl} />
          {choices.length > 0 && (
            <ChoicesPool choices={choices} title="Labels" />
          )}
          <div className="space-y-2.5">
            {group.items.map((item) => {
              const val = getAnswerString(answers, item.number);
              const hasChoices = choices.length > 0;
              return (
                <QuestionShell {...shellProps(item.number)} key={item.number}>
                  <>
                    <p className="text-sm text-foreground leading-relaxed mb-2">
                      {item.prompt}
                    </p>
                    {hasChoices ? (
                      <select
                        value={val}
                        disabled={submitted}
                        onChange={(e) => onAnswer(item.number, e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-400 dark:border-slate-600 text-sm px-2 py-1.5 focus:border-slate-700 outline-none"
                      >
                        <option value="">— Select label —</option>
                        {choices.map((c) => (
                          <option key={c.label} value={c.label}>
                            {c.label}. {c.text}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={val}
                        disabled={submitted}
                        onChange={(e) => onAnswer(item.number, e.target.value.toUpperCase().slice(0, 3))}
                        maxLength={3}
                        placeholder="A–H"
                        className="w-20 text-center font-mono font-bold uppercase bg-white dark:bg-slate-900 border border-slate-400 dark:border-slate-600 px-2 py-1.5 focus:border-slate-700 outline-none"
                      />
                    )}
                  </>
                </QuestionShell>
              );
            })}
          </div>
        </div>
      );
    }

    default: {
      // Exhaustiveness: fall back to a generic renderer with a warning.
      const fallback = group as QuestionGroup;
      return (
        <div className="space-y-4">
          {Heading}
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
                    <TextInput qNum={item.number} value={val} onAnswer={onAnswer} disabled={submitted} />
                  </>
                </QuestionShell>
              );
            })}
          </div>
        </div>
      );
    }
  }
}
