"use client";

import React, { useCallback, useState } from "react";
import { AlertCircle, Bookmark, CheckCircle2, Minus, Plus } from "lucide-react";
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

/**
 * Answer-blank patterns in completion contexts. Supports the forms Cambridge
 * extracts actually use:
 *   1_____   1 _____   1.........   1………
 *   £(2)_____   (3)_____   7 $_____   20£_____
 *   _____   _____ (4)
 *
 * Capture groups (first non-undefined wins as the question number):
 *   1 = (N) before gap   2 = plain N before gap   3 = (N) after gap
 */
const BLANK_CORE = "(?:_{3,}|\\.{3,}|…+)";
const PLACEHOLDER_RE_SOURCE =
  `(?:£\\s*)?(?:\\((\\d+)\\)|(\\d+))\\.?\\s*(?:£|\\$)?\\s*${BLANK_CORE}` +
  `|(?:${BLANK_CORE})(?:\\s*\\((\\d+)\\))?`;

function makePlaceholderRe(): RegExp {
  return new RegExp(PLACEHOLDER_RE_SOURCE, "g");
}

function blankQuestionNumber(
  match: RegExpExecArray,
  fallback: number,
): { qNum: number; explicit: number | null } {
  const explicitRaw = match[1] ?? match[2] ?? match[3] ?? null;
  const explicit = explicitRaw != null ? Number(explicitRaw) : null;
  return { qNum: explicit ?? fallback, explicit };
}

/** True if a string contains any fillable answer blank. */
function hasAnswerBlank(text: string): boolean {
  return makePlaceholderRe().test(text);
}

/**
 * Which question numbers in [lo, hi] appear as blanks in `context`.
 * Mirrors renderContextWithBlanks numbering (explicit N, else positional).
 */
function contextCoveredNumbers(
  context: string,
  range: [number, number],
): Set<number> {
  const covered = new Set<number>();
  const re = makePlaceholderRe();
  let m: RegExpExecArray | null;
  let counter = range[0];
  while ((m = re.exec(context)) !== null) {
    const { qNum, explicit } = blankQuestionNumber(m, counter);
    if (qNum >= range[0] && qNum <= range[1]) {
      covered.add(qNum);
      if (explicit === null) counter += 1;
    }
  }
  return covered;
}

// Scoring logic lives in @/lib/scoring (pure + unit-tested); re-exported here
// so existing imports from this module keep working.
import { isAnswerCorrect, type AnswerValue } from "@/lib/scoring";
import { AdminImageSlot } from "@/components/AdminImageSlot";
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
  /** Admin-only: slot id for the map/diagram image so the admin overlay can replace it. */
  adminSlotId?: string;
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
  const isCorrect = submitted && !wrong;
  const tintCls = wrong
    ? "bg-rose-50/50"
    : isCorrect
      ? "bg-emerald-50/40"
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
  choices,
}: {
  qNum: number;
  value: string;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  placeholder?: string;
  disabled?: boolean;
  // When provided (after submit) the box is colour-coded and, if the response
  // was wrong, the correct answer is revealed inline next to it.
  review?: { correct: AnswerValue | undefined };
  /** When set, blanks use a letter dropdown so the word bank stays usable. */
  choices?: { label: string; text: string }[];
}) {
  const ok = review ? isAnswerCorrect(value, review.correct) : false;
  const stateCls = review
    ? ok
      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
      : "border-rose-500 bg-rose-50 text-rose-900"
    : "border-slate-400 bg-white text-slate-900 focus:border-slate-700 focus:ring-1 focus:ring-slate-300";

  // Letter bank → native select with full option text (best for flow charts).
  if (choices && choices.length > 0) {
    const matched = choices.find(
      (c) => c.label.toLowerCase() === value.trim().toLowerCase(),
    );
    return (
      <span className="inline-flex max-w-full flex-row items-baseline gap-1 align-middle">
        <select
          value={matched ? matched.label : value}
          onChange={(e) => onAnswer(qNum, e.target.value)}
          disabled={disabled}
          aria-label={`Question ${qNum}${placeholder ? ` — ${placeholder}` : ""}`}
          title={matched ? `${matched.label} — ${matched.text}` : `Question ${qNum}`}
          className={`inline-block min-w-[7.5rem] max-w-[min(100%,18rem)] border px-2 py-1.5 text-left align-middle text-sm font-semibold outline-none transition-colors disabled:opacity-100 ${stateCls}`}
        >
          <option value="">{qNum}</option>
          {choices.map((c) => (
            <option key={c.label} value={c.label}>
              {/* Word banks sometimes had label===text → avoid "word — word" */}
              {!c.text || c.label === c.text
                ? c.label
                : `${c.label} — ${c.text}`}
            </option>
          ))}
        </select>
        {review && !ok && (
          <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
            {Array.isArray(review.correct) ? review.correct.join(" / ") : (review.correct ?? "—")}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className="inline-flex items-baseline gap-1 align-middle mx-0.5">
      <input
        type="text"
        value={value}
        onChange={(e) => onAnswer(qNum, e.target.value)}
        placeholder={String(qNum)}
        title={placeholder}
        aria-label={`Question ${qNum}${placeholder ? ` — ${placeholder}` : ""}`}
        disabled={disabled}
        className={`inline-block min-w-[120px] max-w-full border px-3 py-1 text-center align-middle text-sm font-semibold outline-none transition-colors placeholder:font-normal placeholder:text-slate-400 disabled:opacity-100 ${stateCls}`}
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
    /** Letter bank for select blanks (flow-chart / matching pools). */
    choices?: { label: string; text: string }[];
  },
) {
  // Replace each answer blank with an inline input. See PLACEHOLDER_RE_SOURCE
  // for supported forms (N_____, £(N)_____, bare _____, etc.).
  //
  // `counterRef` lets the caller thread a shared positional counter across
  // multiple invocations (e.g. one per table cell). Without it, anonymous
  // `_____` placeholders in adjacent cells would all bind to range[0].
  const placeholderRe = makePlaceholderRe();
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  const ownCounter = counterRef ?? { value: range[0] };
  let match: RegExpExecArray | null;
  let pushedCount = 0;

  const push = (node: React.ReactNode) => {
    if (typeof node === "string") {
      const parts = node.split(/<br\s*\/?>/i);
      parts.forEach((part, i) => {
        if (i > 0) {
          nodes.push(<br key={`br-${pushedCount++}`} />);
        }
        if (part.length > 0) {
          nodes.push(
            <React.Fragment key={`ctx-${pushedCount++}`}>{part}</React.Fragment>,
          );
        }
      });
    } else {
      nodes.push(
        <React.Fragment key={`ctx-${pushedCount++}`}>{node}</React.Fragment>,
      );
    }
  };

  while ((match = placeholderRe.exec(context)) !== null) {
    if (match.index > lastIndex) {
      push(context.slice(lastIndex, match.index));
    }
    const { qNum, explicit } = blankQuestionNumber(match, ownCounter.value);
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
            choices={opts?.choices}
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
  if (hasAnswerBlank(prompt)) {
    return renderContextWithBlanks(
      prompt,
      [qNum, qNum],
      answers,
      onAnswer,
      submitted,
      undefined,
      { correctAnswers },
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

/** Parse flow-chart context into a title + ordered steps.
 * Supports:
 *  - bracketed nodes: one `[step]` per line
 *  - vertical arrows: lines separated by `↓` / `▼` / bare `v`
 *  - horizontal chains: steps joined by `→` / `->` / `⇒` (kept as one step row)
 *  - plain multi-line skeletons used by IELTS Trainer data
 */
function parseFlowChartSteps(ctx: string): { title?: string; steps: string[] } {
  const raw = ctx.replace(/\r\n/g, "\n").trim();
  if (!raw) return { steps: [] };

  // Pre-extract a title separated from the body by a blank line (\n\n).
  // This handles contexts like "My Title\n\nStep A\n↓\nStep B" where filtering
  // empty lines would otherwise merge the title into the first step.
  let body = raw;
  let blankSepTitle: string | undefined;
  const blankSepIdx = raw.indexOf("\n\n");
  if (blankSepIdx !== -1) {
    const candidate = raw.slice(0, blankSepIdx).trim();
    const candidateHasBlank = /(?:_{3,}|\.{3,}|…+|\d+\s*_{2,})/.test(candidate);
    if (!candidate.includes("\n") && !candidateHasBlank && candidate.length <= 80) {
      blankSepTitle = candidate;
      body = raw.slice(blankSepIdx).trim();
    }
  }

  // 1) Bracketed-node syntax (legacy Cambridge extracts)
  const nodeRe = /^\s*\[([\s\S]+?)\]\s*$/;
  const bracketed = body
    .split("\n")
    .map((line) => {
      const m = line.match(nodeRe);
      return m ? m[1].trim() : null;
    })
    .filter((n): n is string => n !== null && n.length > 0);
  if (bracketed.length >= 2) return { title: blankSepTitle, steps: bracketed };

  // 2) Normalise vertical arrow lines into a splitter token, then split
  const hasVerticalArrow = /(?:^|\n)\s*(?:↓|▼|⬇|v)\s*(?:\n|$)/i.test(body) || body.includes("↓");
  if (hasVerticalArrow) {
    const normalised = body
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => (/^(?:↓|▼|⬇|v)$/i.test(l) ? "§§§" : l))
      .join("\n");
    // Also allow inline "text ↓ text"
    const chunks = normalised
      .split(/\s*§§§\s*|\s*↓\s*/)
      .map((c) => c.replace(/\n+/g, " ").trim())
      .filter((c) => c.length > 0);

    if (chunks.length >= 2) {
      if (blankSepTitle) return { title: blankSepTitle, steps: chunks };
      // First chunk is a title when it has no blank and is short
      const firstHasBlank = /(?:_{3,}|\.{3,}|…+|\d+\s*_{2,})/.test(chunks[0]);
      if (!firstHasBlank && chunks[0].length <= 48 && chunks.length >= 3) {
        return { title: chunks[0], steps: chunks.slice(1) };
      }
      return { steps: chunks };
    }
  }

  // 3) Multi-line skeleton without explicit arrows — each non-empty line is a step
  const lines = body
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^(?:↓|▼|⬇|->|→|⇒)$/i.test(l));

  if (lines.length >= 2) {
    if (blankSepTitle) return { title: blankSepTitle, steps: lines };
    const firstHasBlank = /(?:_{3,}|\.{3,}|…+|\d+\s*_{2,})/.test(lines[0]);
    if (!firstHasBlank && lines[0].length <= 48) {
      return { title: lines[0], steps: lines.slice(1) };
    }
    return { steps: lines };
  }

  // 4) Single-line horizontal chain
  if (/→|->|⇒/.test(body)) {
    const parts = body
      .split(/\s*(?:→|->|⇒)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) return { title: blankSepTitle, steps: parts };
  }

  return { steps: body ? [body] : [] };
}

function FlowChartBlock({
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
  const { title, steps } = parseFlowChartSteps(group.context);
  if (steps.length === 0) return null;

  const blankOpts = {
    correctAnswers,
    registerQuestionRef,
    setActiveQuestion,
    choices: group.choices,
  };
  const sharedCounter = { value: group.range[0] };
  const isHorizontal =
    steps.length >= 2 &&
    steps.every((s) => !s.includes("\n")) &&
    /→|->|⇒/.test(group.context) &&
    !group.context.includes("↓");

  const renderStepBody = (stepText: string) => {
    // Horizontal sub-chain inside a step (e.g. "A → B → C")
    if (/(?:→|->|⇒)/.test(stepText) && !/(?:_{3,}|\.{3,}|…+)/.test(stepText.split(/(?:→|->|⇒)/)[0] ?? "")) {
      // leave to blank renderer for whole string
    }
    if (/(?:→|->|⇒)/.test(stepText)) {
      const bits = stepText
        .split(/\s*(?:→|->|⇒)\s*/)
        .map((b) => b.trim())
        .filter(Boolean);
      if (bits.length >= 2) {
        return (
          <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
            {bits.map((bit, bi) => (
              <React.Fragment key={bi}>
                <span className="inline-flex flex-wrap items-center justify-center gap-1">
                  {renderContextWithBlanks(
                    bit,
                    group.range,
                    answers,
                    onAnswer,
                    submitted,
                    sharedCounter,
                    blankOpts,
                  )}
                </span>
                {bi < bits.length - 1 && (
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200/80 text-[10px] font-bold text-slate-500 dark:bg-slate-700 dark:text-slate-300"
                    aria-hidden
                  >
                    →
                  </span>
                )}
              </React.Fragment>
            ))}
          </span>
        );
      }
    }
    return (
      <span className="inline-flex flex-wrap items-center justify-center gap-1 text-center">
        {renderContextWithBlanks(
          stepText,
          group.range,
          answers,
          onAnswer,
          submitted,
          sharedCounter,
          blankOpts,
        )}
      </span>
    );
  };

  if (isHorizontal) {
    return (
      <div className="border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 overflow-hidden">
        {title && (
          <div className="border-b-2 border-slate-800 dark:border-slate-300 bg-slate-50 dark:bg-slate-800 px-3 py-2">
            <p className="text-center text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-slate-100">
              {title}
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-stretch justify-center gap-2 p-4">
          {steps.map((step, idx) => {
            const stepHasBlank = /(?:_{3,}|\.{3,}|…+|\d+\s*_{2,})/.test(step);
            return (
              <React.Fragment key={idx}>
                <div className={`min-w-[140px] max-w-[220px] flex-1 border px-3 py-2.5 text-sm leading-[2.2] text-slate-800 dark:text-slate-200 ${stepHasBlank ? "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40"}`}>
                  <div className="flex min-h-[2.5rem] items-center justify-center">
                    {renderStepBody(step)}
                  </div>
                </div>
                {idx < steps.length - 1 && (
                  <div className="flex items-center self-center text-slate-500 dark:text-slate-400" aria-hidden>
                    <span className="text-lg font-semibold leading-none">→</span>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 overflow-hidden">
      {title && (
        <div className="border-b-2 border-slate-800 dark:border-slate-300 bg-slate-50 dark:bg-slate-800 px-3 py-2">
          <p className="text-center text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-slate-100">
            {title}
          </p>
        </div>
      )}
      <div className="flex flex-col items-stretch gap-0 py-3 px-4">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          const stepHasBlank = /(?:_{3,}|\.{3,}|…+|\d+\s*_{2,})/.test(step);
          return (
            <div key={idx} className="flex flex-col items-center">
              <div className={`w-full border px-3 py-2.5 text-sm leading-[2.2] text-slate-800 dark:text-slate-200 ${stepHasBlank ? "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40"}`}>
                <div className="flex items-center justify-center">
                  <div className="min-w-0 flex-1 text-center">
                    {renderStepBody(step)}
                  </div>
                </div>
              </div>
              {!isLast && (
                <div className="flex flex-col items-center" aria-hidden>
                  <div className="w-0.5 h-3 bg-slate-400 dark:bg-slate-500" />
                  <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[7px] border-t-slate-400 dark:border-t-slate-500" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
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

  // ─── Flow chart: dedicated step-card layout ──────────────────────────
  if (group.type === "flow_chart_completion") {
    const parsed = parseFlowChartSteps(ctx);
    if (parsed.steps.length >= 1) {
      return (
        <FlowChartBlock
          group={group}
          answers={answers}
          onAnswer={onAnswer}
          submitted={submitted}
          correctAnswers={correctAnswers}
          registerQuestionRef={registerQuestionRef}
          setActiveQuestion={setActiveQuestion}
        />
      );
    }
    // Fall through to plain prose rendering as a safety net.
  }

  if (looksLikeTable) {
    const lines = ctx.split("\n");
    const tableLines: string[] = [];
    /** Non-pipe lines before the first table row (titles, form fields with blanks). */
    const preambleLines: string[] = [];
    /** Non-pipe lines after the table block. */
    const trailingLines: string[] = [];
    let inTable = false;
    for (const line of lines) {
      // Match lines that contain `|` regardless of whether they start with it
      // (Cambridge data uses "Col1 | Col2 | Col3" not "| Col1 | Col2 |" format).
      if (line.includes("|")) {
        inTable = true;
        tableLines.push(line);
      } else if (!inTable) {
        preambleLines.push(line);
      } else {
        trailingLines.push(line);
      }
    }
    const rows = tableLines
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => l.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()));
    // Skip separator row (e.g. ":---")
    const filtered = rows.filter((r) => !r.every((cell) => /^[: -]+$/.test(cell)));
    const cellHasBlank = (c: string) => hasAnswerBlank(c);
    const rowHasBlank = (r: string[]) => r.some(cellHasBlank);

    // Many Cambridge extracts put every row as "Label: value | Label: value"
    // with no separate header row — the first row still has answer blanks.
    // Treating that row as <th> made those blanks unfillable plain text.
    let headerRow: string[] | undefined;
    let bodyRows: string[][] = [];
    if (filtered.length === 0) {
      // fall through
    } else if (filtered.length === 1) {
      // Single pipe-row: not a multi-row table — fall through to prose.
    } else if (!rowHasBlank(filtered[0])) {
      // Classic markdown table: first row is a true header.
      headerRow = filtered[0];
      bodyRows = filtered.slice(1);
    } else {
      // First row is data (contains blanks). Prefer labels from "Key: value"
      // cell prefixes shared across rows; otherwise use empty column headers.
      const labelFrom = (cell: string) => {
        const m = cell.match(/^([^:|]+):\s+/);
        return m ? m[1].trim() : "";
      };
      const labels = filtered[0].map(labelFrom);
      const labelsOk =
        labels.length > 0 &&
        labels.every((l) => l.length > 0) &&
        filtered.every(
          (row) =>
            row.length === labels.length &&
            row.every((cell, i) => {
              const lab = labelFrom(cell);
              return lab === labels[i] || lab === "";
            }),
        );
      if (labelsOk) {
        headerRow = labels;
        bodyRows = filtered.map((row) =>
          row.map((cell) => {
            const m = cell.match(/^[^:|]+:\s+(.*)$/);
            return m ? m[1] : cell;
          }),
        );
      } else {
        headerRow = filtered[0].map((_, i) => "");
        bodyRows = filtered;
      }
    }

    // Only render as an HTML table when parsing produced actual data rows.
    // If no body rows exist (e.g. a cross-section diagram that uses "|" as a
    // visual separator, not a real table), fall through to the prose renderer
    // below so blanks still become typed inputs.
    if (headerRow && bodyRows.length > 0) {
      // Shared counter across preamble → table → trailing so anonymous blanks
      // and document order stay correct for mixed form+table skeletons
      // (e.g. C8 S1 booking form fields then an events table).
      const sharedCounter = { value: group.range[0] };
      const renderChunk = (text: string) =>
        renderContextWithBlanks(
          text,
          group.range,
          answers,
          onAnswer,
          submitted,
          sharedCounter,
          blankOpts,
        );
      const showHeader = headerRow.some((c) => c.trim().length > 0);
      const renderNoteLines = (noteLines: string[], keyPrefix: string) =>
        noteLines.map((line, idx) =>
          line.trim().length === 0 ? (
            <div key={`${keyPrefix}-sp-${idx}`} className="h-2" aria-hidden />
          ) : hasAnswerBlank(line) ? (
            <div
              key={`${keyPrefix}-${idx}`}
              className="px-4 pt-2 leading-[2.4] text-sm text-slate-800 dark:text-slate-200"
            >
              {renderChunk(line)}
            </div>
          ) : (
            <p
              key={`${keyPrefix}-${idx}`}
              className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-line px-4 pt-2 font-semibold first:pt-3"
            >
              {line.replace(/\*\*/g, "")}
            </p>
          ),
        );
      return (
        <div className="border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 space-y-0 overflow-hidden">
          {renderNoteLines(preambleLines, "pre")}
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              {showHeader && (
                <thead>
                  <tr className="border-b-2 border-slate-800 dark:border-slate-300">
                    {headerRow.map((c, i) => (
                      <th key={i} className="border border-slate-300 dark:border-slate-600 px-3 py-2 text-left font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800">
                        {c.replace(/\*\*/g, "")}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {bodyRows.map((row, ri) => (
                  <tr key={ri} className={ri % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-slate-50/60 dark:bg-slate-800/40"}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="border border-slate-200 dark:border-slate-700 px-3 py-2.5 align-top text-slate-800 dark:text-slate-200 leading-[2.2]">
                        {ci === 0 && !cellHasBlank(cell) ? (
                          <span className="font-semibold">{cell.replace(/\*\*/g, "")}</span>
                        ) : (
                          renderChunk(cell)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {renderNoteLines(trailingLines, "trail")}
        </div>
      );
    }
  }

  const lines = ctx.split("\n");
  const lineHasBlank = (l: string) => hasAnswerBlank(l);

  // Notes keep a line-by-line form (labels + gaps). Summaries are continuous
  // prose — OCR soft-wraps used to be treated as hard lines, which made short
  // fragments ("The", "by some") render as bold section headers mid-sentence.
  const isNoteType = group.type === "note_completion";
  const hasListMarkers = lines.some(
    (l) => /^\s*[•\-–—]/.test(l) || /^\s*\d+[.)]\s/.test(l),
  );
  // Line-by-line only for real notes (or list-shaped summaries).
  const isStructured = isNoteType || hasListMarkers;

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

  // Flowing prose (summary_completion + plain table fallbacks): soft-wrapped
  // source lines are joined with a space. Double newlines stay as paragraphs.
  const paragraphs = ctx
    .split(/\n\s*\n/)
    .map((p) => p.split("\n").join(" ").replace(/ {2,}/g, " ").trim())
    .filter(Boolean);
  const proseBlocks =
    paragraphs.length > 0
      ? paragraphs
      : [lines.join(" ").replace(/ {2,}/g, " ").trim()];
  // One counter across all paragraphs so bare `_____` blanks stay sequential.
  const proseCounter = { value: group.range[0] };
  return (
    <div className="border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-foreground">
      <div className="px-5 py-4 space-y-3">
        {proseBlocks.map((proseText, i) => (
          <p
            key={i}
            className="leading-[2.6] text-slate-800 dark:text-slate-200"
          >
            {renderContextWithBlanks(
              proseText,
              group.range,
              answers,
              onAnswer,
              submitted,
              proseCounter,
              blankOpts,
            )}
          </p>
        ))}
      </div>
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
        {choices.map((c) => {
          const same =
            !c.text ||
            String(c.label).trim().toLowerCase() ===
              String(c.text).trim().toLowerCase();
          return (
            <li key={c.label} className="flex gap-3">
              {!same && (
                <span className="font-mono font-bold text-slate-700 dark:text-slate-300 shrink-0 w-6">
                  {c.label}
                </span>
              )}
              <span>{same ? c.label : c.text}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Letter bank that stays visible while the flow chart scrolls.
 * - Mobile: sticky top strip (scrolls with the exam panel, pins at top)
 * - Desktop: sticky sidebar next to the chart
 */
function StickyChoicesBank({
  choices,
  title = "List of options",
}: {
  choices: { label: string; text: string }[];
  title?: string;
}) {
  return (
    <div
      className={[
        // Pin inside the questions overflow-y-auto pane
        "sticky top-0 z-20",
        "rounded-xl border border-slate-300/90 bg-white/95 shadow-sm backdrop-blur-md",
        "dark:border-slate-600 dark:bg-slate-900/95",
        // Desktop: sit as a sidebar column; still sticky for long charts
        "lg:top-2 lg:max-h-[min(70vh,36rem)] lg:overflow-y-auto",
      ].join(" ")}
    >
      <div className="border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        <h5 className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
          {title}
        </h5>
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          Pick a letter in each blank — the list stays here while you fill the chart.
        </p>
      </div>

      {/* Compact letter row — always visible at a glance */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
        {choices.map((c) => (
          <span
            key={`chip-${c.label}`}
            title={`${c.label} — ${c.text}`}
            className="inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-50 px-1.5 font-mono text-xs font-bold text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          >
            {c.label}
          </span>
        ))}
      </div>

      {/* Full definitions */}
      <ul className="max-h-[40vh] space-y-1.5 overflow-y-auto px-3 py-2.5 text-sm leading-snug lg:max-h-none">
        {choices.map((c) => {
          const same =
            !c.text ||
            String(c.label).trim().toLowerCase() ===
              String(c.text).trim().toLowerCase();
          return (
            <li key={c.label} className="flex gap-2.5">
              {!same && (
                <span className="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded border border-slate-300 bg-slate-50 font-mono text-[11px] font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                  {c.label}
                </span>
              )}
              <span className="text-slate-800 dark:text-slate-200">
                {same ? c.label : c.text}
              </span>
            </li>
          );
        })}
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

/** Map/diagram zoom: 75%–140% of base size (step 10%). Caps keep it readable without dominating the shell. */
const MAP_ZOOM_MIN = 0.75;
const MAP_ZOOM_MAX = 1.4;
const MAP_ZOOM_STEP = 0.1;
const MAP_ZOOM_DEFAULT = 1;

function MapLabelingBlock({ url, label = "Map / Plan", emptyText = "[Map image not available — refer to the audio]", slotId }: { url?: string; label?: string; emptyText?: string; slotId?: string }) {
  const [errored, setErrored] = useState(false);
  const [zoom, setZoom] = useState(MAP_ZOOM_DEFAULT);
  // Only wrap with admin upload when we have a real slot (drills used to pass "").
  const wrap = (node: React.ReactNode) =>
    slotId ? <AdminImageSlot slotId={slotId}>{node}</AdminImageSlot> : <>{node}</>;

  if (!url || errored) {
    return wrap(
      <div className="rounded-xl border border-dashed border-border bg-secondary/20 px-4 py-6 text-center text-[11px] text-muted-foreground">
        {emptyText}
      </div>,
    );
  }

  const canZoomOut = zoom > MAP_ZOOM_MIN + 0.001;
  const canZoomIn = zoom < MAP_ZOOM_MAX - 0.001;
  const zoomOut = () =>
    setZoom((z) => Math.max(MAP_ZOOM_MIN, Math.round((z - MAP_ZOOM_STEP) * 100) / 100));
  const zoomIn = () =>
    setZoom((z) => Math.min(MAP_ZOOM_MAX, Math.round((z + MAP_ZOOM_STEP) * 100) / 100));

  // Base size * zoom; hard caps so + never fills the whole viewport
  const maxH = `min(${Math.round(62 * zoom)}vh, ${Math.round(640 * zoom)}px)`;
  const maxW = `${Math.round(100 * zoom)}%`;

  return wrap(
    <figure className="rounded-xl border border-border bg-card/40 w-full max-w-full mx-auto">
      <figcaption className="flex items-center justify-between gap-2 px-3 py-2 bg-secondary/30 border-b border-border">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-mono">
          {label}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={zoomOut}
            disabled={!canZoomOut}
            title="Smaller"
            aria-label="Make image smaller"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-secondary/60 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[2.5rem] text-center text-[10px] font-mono text-muted-foreground tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={zoomIn}
            disabled={!canZoomIn}
            title="Larger"
            aria-label="Make image larger"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-secondary/60 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </figcaption>
      {/* Scroll, don't clip — reading diagrams often have fine labels at the edges */}
      <div className="overflow-auto bg-white p-3 flex items-start justify-center min-h-[200px] max-h-[min(70vh,720px)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- external diagram URLs (Wikimedia/R2); intrinsic sizing avoids Next/Image aspect-box cropping */}
        <img
          src={url}
          alt="Diagram for labelling"
          onError={() => setErrored(true)}
          style={{
            maxHeight: maxH,
            maxWidth: maxW,
            width: "auto",
            height: "auto",
          }}
          className="block bg-transparent mx-auto select-none"
          draggable={false}
        />
      </div>
    </figure>,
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
  adminSlotId,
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
                    ? "bg-rose-50/50"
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
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onToggleMark(item.number);
                      }}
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
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onToggleMark(item.number);
                  }}
                  className={`flex flex-col px-2 py-2 -mx-2 rounded-md transition-colors ${
                    isWrong ? "bg-rose-50/50" : isCorrect ? "bg-emerald-50/40" : activeQuestion === item.number ? "bg-slate-50" : ""
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="shrink-0 inline-flex items-center justify-center w-6 h-6 border border-rose-500 text-slate-900 font-mono text-xs leading-none">
                      {item.number}
                    </span>
                    <span className="text-sm font-medium text-slate-800 shrink-0 w-24">
                      {item.prompt && !hasAnswerBlank(item.prompt)
                        ? item.prompt
                        : `Paragraph ${String.fromCharCode(64 + (item.number - group.range[0] + 1))}`}
                    </span>
                    <select
                      value={val}
                      disabled={submitted}
                      onChange={(e) => onAnswer(item.number, e.target.value)}
                      className="flex-1 bg-white border border-slate-400 text-sm px-2 py-1.5 focus:border-slate-700 outline-none text-slate-800"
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
      // Listening "Matching" (LISTENING_DRILL_TYPES label): statements → option
      // list via group.choices. Same table UI as matching_features.
      // Reading: match statements to paragraph letters (no choice texts).
      const hasChoicePool = (group.choices?.length ?? 0) > 0;
      const hasPassageParas = (paragraphLabels?.length ?? 0) > 0;
      // Listening product type "Matching": statements → option pool (choices).
      // Reading: statements → paragraph letters only.
      if (!(hasChoicePool && !hasPassageParas)) {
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
                // Graceful fallback: if the item prompt is just a blank marker and
                // the group has explicit word-bank choices, render as word-bank
                // completion (handles mis-typed question groups in source data).
                if (hasAnswerBlank(item.prompt) && group.choices && group.choices.length > 0) {
                  return (
                    <QuestionShell {...shellProps(item.number)} key={item.number}>
                      <div className="py-0.5">
                        {renderContextWithBlanks(
                          item.prompt,
                          [item.number, item.number],
                          answers,
                          onAnswer,
                          submitted,
                          undefined,
                          { correctAnswers, choices: group.choices },
                        )}
                      </div>
                    </QuestionShell>
                  );
                }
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
                        className="w-full bg-white border border-slate-400 text-sm px-2 py-1.5 text-slate-800 focus:border-slate-700 outline-none"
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
      // Listening Matching with choices — share matching_features table UI.
    }
    // falls through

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
                    ? "bg-rose-50/50"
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
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onToggleMark(item.number);
                      }}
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
                      className="w-full bg-white border border-slate-400 text-sm px-2 py-1.5 text-slate-800 focus:border-slate-700 outline-none"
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

              // Word-bank path only when the prompt is blank-dominated
              // (e.g. "30_____" or bare "_____"). Incomplete MCQ stems like
              // "The human brain has _____ / ..." must keep A–D radios — not a
              // fill-in. (Ellipsis-normalized stems used to trigger this bug.)
              const wordBankStyle =
                hasAnswerBlank(item.prompt) &&
                opts.length > 0 &&
                item.prompt.replace(makePlaceholderRe(), "").replace(/\d+/g, "").trim().length < 12;
              if (wordBankStyle) {
                return (
                  <QuestionShell {...shellProps(item.number)} key={item.number}>
                    <div className="py-0.5">
                      {renderContextWithBlanks(
                        item.prompt,
                        [item.number, item.number],
                        answers,
                        onAnswer,
                        submitted,
                        undefined,
                        { correctAnswers, choices: opts },
                      )}
                    </div>
                  </QuestionShell>
                );
              }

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
      // Multi-select: one option pool, answers mirrored across every q in the range.
      const first: QuestionItem | undefined = group.items[0];
      // Options live on items[0].options (Cambridge shape) OR on group.choices (Daily-drill shape).
      const opts = (first?.options?.length ? first.options : group.choices) ?? [];
      const expectedCount = group.range[1] - group.range[0] + 1;
      // Canonical question number holds the answer array; mirrored to every q in range.
      const canonical = group.range[0];
      const selected = getAnswerArray(answers, canonical);

      const toggle = (label: string) => {
        if (submitted) return;
        let next: string[];
        if (selected.includes(label)) {
          next = selected.filter((l) => l !== label);
        } else if (selected.length >= expectedCount) {
          next = [...selected.slice(1), label];
        } else {
          next = [...selected, label];
        }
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
            onContextMenu={(e) => {
              e.preventDefault();
              onToggleMark(group.range[0]);
            }}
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
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  {first?.prompt && (
                    <p className="text-sm text-slate-900 leading-snug mb-1">{first.prompt}</p>
                  )}
                  <p className="text-sm text-slate-600 dark:text-slate-400 mb-2">
                    Select{" "}
                    <strong className="font-semibold text-slate-900 dark:text-slate-100">
                      {expectedCount}
                    </strong>{" "}
                    answers.{" "}
                    <span className="text-[11px] font-mono">
                      ({selected.length}/{expectedCount})
                    </span>
                  </p>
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
                    <div className="mt-2 space-y-1">
                      {Array.from({ length: expectedCount }, (_, i) => group.range[0] + i).map(
                        (qNum) => (
                          <ExplainPanel
                            key={qNum}
                            qNum={qNum}
                            submitted={submitted}
                            correctAnswers={correctAnswers}
                            userAnswer={answers[qNum]}
                            open={openExplain === qNum}
                          />
                        ),
                      )}
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-center gap-1.5 shrink-0 mt-0.5">
                  {submitted &&
                    Array.from({ length: expectedCount }, (_, i) => group.range[0] + i).map(
                      (qNum) => (
                        <ReviewIcon
                          key={qNum}
                          qNum={qNum}
                          submitted={submitted}
                          correctAnswers={correctAnswers}
                          userAnswer={answers[qNum]}
                          explainOpen={openExplain === qNum}
                          onToggleExplain={handleToggleExplain}
                        />
                      ),
                    )}
                  <FlagButton
                    qNum={group.range[0]}
                    marked={!!markedQuestions[group.range[0]]}
                    onToggleMark={onToggleMark}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    case "flow_chart_completion": {
      const hasContext = !!group.context;
      const contextHasBlanks = hasContext && hasAnswerBlank(group.context!);
      const contextCovered = contextHasBlanks
        ? contextCoveredNumbers(group.context!, group.range)
        : new Set<number>();
      const uncoveredItems = group.items.filter((it) => !contextCovered.has(it.number));
      const parsed = hasContext ? parseFlowChartSteps(group.context!) : { steps: [] as string[] };
      const hasLetterBank = !!(group.choices && group.choices.length > 0);

      const chart = hasContext && parsed.steps.length > 0 ? (
        <FlowChartBlock
          group={group}
          answers={answers}
          onAnswer={onAnswer}
          submitted={submitted}
          correctAnswers={correctAnswers}
          registerQuestionRef={registerQuestionRef}
          setActiveQuestion={setActiveQuestion}
        />
      ) : hasContext ? (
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
          <h5 className="font-semibold text-slate-800 dark:text-slate-100">{group.context}</h5>
        )
      ) : null;

      return (
        <div className="space-y-4">
          {Heading}
          {/* Letter bank stays visible: sticky top on mobile, sticky sidebar on desktop */}
          {hasLetterBank ? (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
              <div className="min-w-0 shrink-0 lg:w-60 xl:w-64">
                <StickyChoicesBank
                  choices={group.choices!}
                  title="List of options"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-3">{chart}</div>
            </div>
          ) : (
            chart
          )}
          {/* Fallback list only for items not represented by blanks in the chart */}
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

    case "summary_completion":
    case "note_completion":
    case "table_completion": {
      const hasContext = !!group.context;
      const contextHasBlanks = hasContext && hasAnswerBlank(group.context!);
      // Numbers present as blanks in context (same rules as renderContextWithBlanks).
      // Anything missing still renders as a standalone card below.
      const contextCovered = contextHasBlanks
        ? contextCoveredNumbers(group.context!, group.range)
        : new Set<number>();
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

    case "sentence_completion": {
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

    case "diagram_labeling": {
      // Prefer caller-resolved mapImageUrl (R2 / absolute). Raw group.imageUrl is
      // a fallback for exam pages that pass neither pre-resolved.
      const diagramUrl = mapImageUrl || group.imageUrl;
      // Always stack diagram → questions. Reading drills nest this inside a
      // ~40% questions column; side-by-side there crushed the image. Listening
      // still looks good with a full-width diagram on top.
      return (
        <div className="space-y-5 w-full max-w-3xl mx-auto">
          <div className="text-left">{Heading}</div>
          <MapLabelingBlock
            url={diagramUrl}
            label="Diagram"
            emptyText="[Diagram image not available — hover to upload]"
            slotId={adminSlotId}
          />
          <div className="space-y-2.5 min-w-0 w-full">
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
      // Listening-only. Map has letter labels A–F; questions are place names.
      // Do NOT show "A beehives / B pond" word bank — that lets students answer
      // without listening (question text = choice text). Dropdown is letters only.
      const choices = group.choices ?? [];
      const letterOptions =
        choices.length > 0
          ? choices.map((c) => c.label)
          : Array.from(
              new Set(
                group.items
                  .map((it) => String(correctAnswers[it.number] ?? "").trim().toUpperCase())
                  .filter((L) => /^[A-I]$/.test(L)),
              ),
            ).sort();
      // Prefer A–F from choices; if no choices and no review key yet, fall back A–I
      const letters =
        letterOptions.length > 0
          ? letterOptions
          : ["A", "B", "C", "D", "E", "F", "G", "H", "I"];
      const questionsCol = (
        <div className="min-w-0 space-y-3 w-full max-w-sm">
          <p className="text-[11px] text-muted-foreground leading-snug">
            Use the map. Letters A–{letters[letters.length - 1] ?? "F"} mark places on the plan —
            listen and match each place to a letter.
          </p>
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
                      className="w-full max-w-[12rem] bg-white border border-slate-400 text-sm px-2 py-1.5 text-slate-800 focus:border-slate-700 outline-none"
                    >
                      <option value="">— Letter —</option>
                      {letters.map((L) => (
                        <option key={L} value={L}>
                          {L}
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
      return (
        <div className="space-y-5 max-w-5xl mx-auto w-full">
          <div className="text-center sm:text-left">{Heading}</div>
          {/*
            Map column stretches to the questions column height so sticky has room
            to keep the map visible while scrolling to the last question.
          */}
          <div className="flex flex-col md:flex-row gap-6 md:gap-8 md:items-stretch md:justify-center">
            <div className="w-full md:w-[min(100%,560px)] shrink-0 flex justify-center md:self-stretch">
              <div className="w-full md:sticky md:top-2 md:self-start z-[1]">
                <MapLabelingBlock url={mapImageUrl} slotId={adminSlotId} />
              </div>
            </div>
            <div className="w-full md:w-[min(100%,360px)] shrink-0 flex justify-center md:justify-start">
              {questionsCol}
            </div>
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
