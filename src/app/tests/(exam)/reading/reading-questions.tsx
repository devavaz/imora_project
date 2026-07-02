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

export type AnswerValue = string | string[];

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

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Score an entire question group, returning the number of marks earned.
 *
 * For `multiple_choice_multi` groups, this avoids the "user picks fewer letters
 * than required" ambiguity: the user's selection is stored as an array mirrored
 * across every qNum in the range, and Cambridge awards 1 mark per correct
 * letter chosen (no full-set requirement). We compute the intersection between
 * the user's set and the correct set.
 *
 * For all other group types, we fall back to per-question grading via
 * `isAnswerCorrect`.
 */
export function scoreGroup(
  group: QuestionGroup,
  userAnswers: Record<number, AnswerValue>,
  correctAnswers: Record<number, AnswerValue>,
): number {
  const [start, end] = group.range;
  const expectedCount = end - start + 1;

  if (group.type === "multiple_choice_multi") {
    const userRaw = userAnswers[start];
    const correctRaw = correctAnswers[start];
    const userArr = Array.isArray(userRaw)
      ? userRaw
      : typeof userRaw === "string" && userRaw.length > 0
        ? [userRaw]
        : [];
    const correctArr = Array.isArray(correctRaw)
      ? correctRaw
      : typeof correctRaw === "string" && correctRaw.length > 0
        ? [correctRaw]
        : [];
    const correctSet = new Set(correctArr.map(normalize));
    let hits = 0;
    const seen = new Set<string>();
    for (const u of userArr) {
      const n = normalize(u);
      if (seen.has(n)) continue;
      seen.add(n);
      if (correctSet.has(n)) hits += 1;
    }
    return Math.min(hits, expectedCount);
  }

  let total = 0;
  for (let qNum = start; qNum <= end; qNum += 1) {
    if (isAnswerCorrect(userAnswers[qNum], correctAnswers[qNum])) total += 1;
  }
  return total;
}

export function isAnswerCorrect(
  userAnswer: AnswerValue | undefined,
  correct: AnswerValue | undefined,
): boolean {
  if (correct === undefined || userAnswer === undefined) return false;
  if (Array.isArray(correct)) {
    // If user answer is array → multi-choice: compare as set, case-insensitive
    if (Array.isArray(userAnswer)) {
      if (userAnswer.length !== correct.length) {
        // multi-answer alternates may have differing length, fall through to single check
        const userSet = new Set(userAnswer.map(normalize));
        const correctSet = new Set(correct.map(normalize));
        if (userSet.size !== correctSet.size) {
          // try alt-answer mode: any user answer matching any correct alt
          return userAnswer.some((u) => correct.some((c) => normalize(u) === normalize(c)));
        }
        for (const v of userSet) if (!correctSet.has(v)) return false;
        return true;
      }
      const userSet = new Set(userAnswer.map(normalize));
      const correctSet = new Set(correct.map(normalize));
      for (const v of userSet) if (!correctSet.has(v)) return false;
      return true;
    }
    // single value vs array of accepted alternatives
    return correct.some((c) => normalize(c) === normalize(userAnswer));
  }
  // correct is a string
  if (Array.isArray(userAnswer)) {
    return userAnswer.some((u) => normalize(u) === normalize(correct));
  }
  return normalize(userAnswer) === normalize(correct);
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
      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
      : "border-rose-500 bg-rose-50 text-rose-900"
    : "border-slate-300 bg-white text-slate-900 focus:border-slate-600 focus:ring-2 focus:ring-slate-200";
  return (
    <span className="inline-flex items-baseline gap-1 align-middle">
      <input
        type="text"
        value={value}
        onChange={(e) => onAnswer(qNum, e.target.value)}
        // The box shows the question number until the candidate types, mirroring
        // the real computer-delivered exam (no "type your answer" hint). The word
        // limit stays available on hover / to assistive tech via title + aria.
        placeholder={String(qNum)}
        title={placeholder}
        aria-label={`Question ${qNum}${placeholder ? ` — ${placeholder}` : ""}`}
        disabled={disabled}
        className={`inline-block min-w-[100px] max-w-full rounded-md border px-3 py-1 text-center align-middle text-sm font-semibold outline-none transition-colors placeholder:font-bold placeholder:text-slate-500 disabled:opacity-100 ${stateCls}`}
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
  const placeholderRe = /(?:(\d+)\.?\s*)?(?:_{3,}|\.{3,})(?:\s*\((\d+)\))?/g;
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
function renderItemPrompt(
  prompt: string,
  qNum: number,
  answers: Record<number, AnswerValue>,
  onAnswer: (qNum: number, value: AnswerValue) => void,
  submitted: boolean,
) {
  if (/_{3,}/.test(prompt)) {
    return renderContextWithBlanks(prompt, [qNum, qNum], answers, onAnswer, submitted);
  }
  const v = answers[qNum];
  const strVal = typeof v === "string" ? v : "";
  return (
    <>
      {prompt}{" "}
      <span className="inline-block align-middle">
        <TextInput qNum={qNum} value={strVal} onAnswer={onAnswer} disabled={submitted} />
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
        <div className="rounded-xl border border-border bg-secondary/20 p-4 flex flex-col items-stretch gap-1.5">
          {nodeTexts.map((nodeText, idx) => (
            <React.Fragment key={idx}>
              <div className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm leading-relaxed text-foreground/95 shadow-2xs text-center min-h-[40px] flex items-center justify-center">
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
      if (line.trim().startsWith("|")) {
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
      <div className="rounded-xl border border-border bg-secondary/20 p-4 space-y-3">
        {headerLines.filter((l) => l.trim().length > 0).map((line, idx) => (
          <p key={idx} className="text-xs leading-relaxed text-muted-foreground whitespace-pre-line">
            {line.replace(/\*\*/g, "")}
          </p>
        ))}
        {headerRow && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border border-border rounded-md overflow-hidden">
              <thead className="bg-card">
                <tr>
                  {headerRow.map((c, i) => (
                    <th key={i} className="border border-border p-2 text-left font-semibold text-foreground">
                      {c.replace(/\*\*/g, "")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyRows.map((row, ri) => (
                  <tr key={ri} className="bg-background">
                    {row.map((cell, ci) => (
                      <td key={ci} className="border border-border p-2 align-top text-foreground/90 leading-relaxed">
                        {ci === 0 && !/(?:_{3,}|\.{3,})/.test(cell) ? (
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
        )}
      </div>
    );
  }

  // Plain prose with inline blanks — rendered line by line so rows containing
  // an input box get real vertical breathing room (a single pre-line blob crams
  // box-bearing lines together). A shared counter keeps positional blanks
  // numbered in document order across lines; blank lines become section gaps.
  const proseCounter = { value: group.range[0] };
  return (
    <div className="rounded-xl border border-border bg-secondary/20 p-4 text-sm text-foreground">
      {ctx.split("\n").map((line, i) =>
        line.trim().length === 0 ? (
          <div key={i} className="h-2.5" aria-hidden />
        ) : (
          <div key={i} className="leading-relaxed py-1.5">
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
  );
}

function ChoicesPool({ choices, title }: { choices: { label: string; text: string }[]; title?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-2">
      {title && (
        <h5 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {title}
        </h5>
      )}
      <ul className="space-y-1.5 text-xs text-foreground/90 leading-relaxed">
        {choices.map((c) => (
          <li key={c.label} className="flex gap-2">
            <span className="font-mono font-bold text-slate-700 shrink-0">{c.label}</span>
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
          <div className="rounded-xl border border-border overflow-hidden">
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
        <div className="space-y-4">
          {Heading}
          <ChoicesPool choices={choices} title="List of Headings" />
          <div className="space-y-2.5">
            {group.items.map((item) => {
              const val = getAnswerString(answers, item.number);
              return (
                <QuestionShell {...shellProps(item.number)} key={item.number}>
                  <p className="text-sm text-foreground leading-relaxed mb-2">
                    {item.prompt}
                  </p>
                  <select
                    value={val}
                    disabled={submitted}
                    onChange={(e) => onAnswer(item.number, e.target.value)}
                    className="w-full bg-card border border-border rounded-md text-xs px-2 py-1.5 focus:border-slate-700 outline-none"
                  >
                    <option value="">— Select heading —</option>
                    {choices.map((c) => (
                      <option key={c.label} value={c.label}>
                        {c.label}. {c.text}
                      </option>
                    ))}
                  </select>
                </QuestionShell>
              );
            })}
          </div>
        </div>
      );
    }

    case "matching_information": {
      // Derive paragraph labels from instructions (e.g. "A–D" → ["A","B","C","D"])
      const paraMatch = group.instructions?.match(/([A-Z])\s*[–—-]\s*([A-Z])/);
      const paraLabels: string[] = [];
      if (paraMatch) {
        const start = paraMatch[1].charCodeAt(0);
        const end = paraMatch[2].charCodeAt(0);
        for (let c = start; c <= end; c++) paraLabels.push(String.fromCharCode(c));
      } else {
        // Fallback: use A–D (most common 3-4 paragraph setup)
        for (let c = 65; c <= 68; c++) paraLabels.push(String.fromCharCode(c));
      }
      return (
        <div className="space-y-4">
          {Heading}
          {/* IELTS paper-style table: items × paragraph label radio columns */}
          <div className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2 border-slate-900">
                  <th className="text-left px-4 py-3 font-semibold text-slate-900">
                    Items
                  </th>
                  {paraLabels.map((label) => (
                    <th
                      key={label}
                      className="px-3 py-3 text-center font-semibold text-slate-900 border-l border-slate-300 w-12"
                    >
                      {label}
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
                      {paraLabels.map((label) => {
                        const selected = val === label;
                        return (
                          <td
                            key={label}
                            className="px-3 py-3 text-center align-middle border-l border-slate-200"
                          >
                            <label className="inline-flex items-center justify-center cursor-pointer">
                              <input
                                type="radio"
                                name={`q-${item.number}`}
                                checked={selected}
                                onChange={() => onAnswer(item.number, label)}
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
          <div className="rounded-xl border border-border overflow-hidden">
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
                  <p className="text-sm text-foreground leading-relaxed mb-2">
                    {item.prompt}
                  </p>
                  <select
                    value={val}
                    disabled={submitted}
                    onChange={(e) => onAnswer(item.number, e.target.value)}
                    className="w-full bg-card border border-border rounded-md text-xs px-2 py-1.5 focus:border-slate-700 outline-none"
                  >
                    <option value="">— Select —</option>
                    {choices.map((c) => (
                      <option key={c.label} value={c.label}>
                        {c.label}. {c.text}
                      </option>
                    ))}
                  </select>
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
                  <p className="text-sm text-slate-900 leading-snug mb-2">
                    {item.prompt}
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
              <p className="text-[11px] text-slate-500 mb-2">Choose <strong className="font-semibold text-slate-900">{expectedCount}</strong> answers.</p>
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

    case "form_completion":
    case "summary_completion":
    case "note_completion":
    case "table_completion":
    case "flow_chart_completion": {
      const hasContext = !!group.context;
      const contextHasBlanks = hasContext && /(?:_{3,}|\.{3,})/.test(group.context!);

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
          {(!hasContext || !contextHasBlanks) && (
            <div className="space-y-2.5">
              {group.items.map((item) => (
                <QuestionShell {...shellProps(item.number)} key={item.number} hideNumber={false}>
                  <p className="text-sm text-foreground/90 leading-relaxed">
                    {renderItemPrompt(item.prompt, item.number, answers, onAnswer, submitted)}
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
              <QuestionShell {...shellProps(item.number)} key={item.number} hideNumber>
                <p className="text-sm text-foreground leading-relaxed">
                  {renderItemPrompt(item.prompt, item.number, answers, onAnswer, submitted)}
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
              <QuestionShell {...shellProps(item.number)} key={item.number} hideNumber>
                <p className="text-sm text-foreground leading-relaxed">
                  {renderItemPrompt(item.prompt, item.number, answers, onAnswer, submitted)}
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
                  <p className="text-sm text-foreground leading-relaxed mb-2">
                    {item.prompt}
                  </p>
                  {hasChoices ? (
                    <select
                      value={val}
                      disabled={submitted}
                      onChange={(e) => onAnswer(item.number, e.target.value)}
                      className="w-full bg-card border border-border rounded-md text-xs px-2 py-1.5 focus:border-slate-700 outline-none"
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
                      className="w-20 text-center font-mono font-bold uppercase bg-card border border-border rounded-md px-2 py-1.5 focus:border-slate-700 outline-none"
                    />
                  )}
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
                  <p className="text-sm text-foreground leading-relaxed mb-2">{item.prompt}</p>
                  <TextInput qNum={item.number} value={val} onAnswer={onAnswer} disabled={submitted} />
                </QuestionShell>
              );
            })}
          </div>
        </div>
      );
    }
  }
}
