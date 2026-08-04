"use client";

import React, { useCallback, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { QuestionGroup, QuestionItem, QuestionType } from "@/data/cambridge/types";

/**
 * Map OCR/legacy type strings to the canonical renderer type.
 * Keep in sync with scripts/cambridge/lib/schema.mjs TYPE_ALIASES.
 */
export function resolveRenderType(type: string): QuestionType | string {
  const key = String(type ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const aliases: Record<string, QuestionType> = {
    matching: "matching_features",
    classification: "matching_features",
    classify: "matching_features",
    matching_feature: "matching_features",
    sentence_endings: "matching_sentence_endings",
    sentence_ending: "matching_sentence_endings",
    matching_sentence_ending: "matching_sentence_endings",
    matching_heading: "matching_headings",
    matching_info: "matching_information",
    mcq: "multiple_choice",
    multi_choice: "multiple_choice_multi",
    form: "form_completion",
    note: "note_completion",
    summary: "summary_completion",
    table: "table_completion",
    flowchart: "flow_chart_completion",
    flow_chart: "flow_chart_completion",
    diagram: "diagram_labeling",
    map: "map_labeling",
    plan: "map_labeling",
    plan_labeling: "map_labeling",
    short: "short_answer",
    tfng: "true_false_not_given",
    ynng: "yes_no_not_given",
    true_false: "true_false_not_given",
    yes_no: "yes_no_not_given",
  };
  return aliases[key] ?? type;
}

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
  // Answer counts: the paper sets these bold too ("Choose THREE correct
  // answers.", "List TWO things…").
  "TWO",
  "THREE",
  "FOUR",
  "FIVE",
];

/**
 * Alternation is first-match-wins, and the list above is authored for reading,
 * not for regex precedence — left as-is, "NO" shadows "NO MORE THAN TWO WORDS"
 * and only the first two letters come out bold. Always try the longest phrase.
 */
const INSTRUCTION_PATTERN = INSTRUCTION_KEYWORDS.slice()
  .sort((a, b) => b.length - a.length)
  .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

export function renderInstructions(text: string): React.ReactNode {
  if (!text) return null;
  // Whole tokens only, so "NO" doesn't fire inside "NOTES".
  const pattern = new RegExp(`\\b(${INSTRUCTION_PATTERN})\\b`, "g");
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
 *   5_____ , _____ and _____   (multi-part gaps for one question)
 *
 * Capture groups (first non-undefined wins as the question number):
 *   1 = (N) before gap   2 = plain N before gap   3 = (N) after gap
 */
const BLANK_CORE = "(?:_{3,}|\\.{3,}|…+)";
const PLACEHOLDER_RE_SOURCE =
  `(?:£\\s*)?(?:\\((\\d+)\\)|(\\d+))\\.?\\s*(?:£|\\$)?\\s*${BLANK_CORE}` +
  `|(?:${BLANK_CORE})(?:\\s*\\((\\d+)\\))?`;

export function makePlaceholderRe(): RegExp {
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

/**
 * Cambridge extracts often write both a line label and a numbered blank for the
 * same question, e.g. "9 By using… the 9_____" or "4. 4_____". The input already
 * shows the question number as its placeholder — leave either label and the UI
 * doubles the number. Strip list-style labels that match this blank.
 */
function stripRedundantBlankNumberLabel(
  preText: string,
  explicit: number,
): string {
  let text = preText;
  // Immediately before the blank: "4. 4_____" / "4 4_____"
  text = text.replace(new RegExp(`\\b${explicit}\\.?\\s*$`), "");
  // Line label at the start of this segment: "9 Sentence… 9_____"
  text = text.replace(
    new RegExp(`^\\s*${explicit}(?:[.)]|\\s)\\s*`),
    "",
  );
  // Prose-joined multi-item contexts: "…sources. 10 In addition… 10_____"
  // Only strip when the number starts a new sentence (capital / open paren).
  text = text.replace(
    new RegExp(
      `([.!?]\\s+)${explicit}(?:[.)]\\s+|\\s+)(?=[A-Z(])`,
      "g",
    ),
    "$1",
  );
  text = text.replace(
    new RegExp(
      `(\\n\\s*)${explicit}(?:[.)]\\s+|\\s+)(?=[A-Z(])`,
      "g",
    ),
    "$1",
  );
  return text;
}

/**
 * Text between two gaps that belong to the *same* question number, e.g.
 * `33_____ and _____` or `5_____ , _____ and _____`. Requires a real connector
 * (and/or/comma/&/dash) — pure whitespace alone means sequential bare blanks.
 */
function isMultiPartConnector(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (!/^(?:[\s,;&./–—\-]|and|or)+$/i.test(t)) return false;
  return /and|or|,|&|–|—/.test(t.toLowerCase());
}

type ResolvedBlank = {
  qNum: number;
  explicit: number | null;
  index: number;
  length: number;
};

/** Resolve each blank in `context` to a question number (multi-part aware). */
export function resolveBlankNumbers(
  context: string,
  range: [number, number],
  /** Starting counter for bare blanks (shared across table cells / prose lines). */
  startCounter?: number,
): { blanks: ResolvedBlank[]; nextCounter: number } {
  const re = makePlaceholderRe();
  const blanks: ResolvedBlank[] = [];
  let m: RegExpExecArray | null;
  let counter = startCounter ?? range[0];
  let lastQNum: number | null = null;
  let lastEnd = 0;

  while ((m = re.exec(context)) !== null) {
    const { explicit } = blankQuestionNumber(m, counter);
    const pre = context.slice(lastEnd, m.index);
    let qNum: number;
    if (explicit !== null) {
      qNum = explicit;
      if (counter <= explicit) counter = explicit + 1;
    } else if (lastQNum !== null && isMultiPartConnector(pre)) {
      qNum = lastQNum;
    } else {
      qNum = counter;
      counter += 1;
    }
    blanks.push({
      qNum,
      explicit,
      index: m.index,
      length: m[0].length,
    });
    lastQNum = qNum;
    lastEnd = m.index + m[0].length;
  }
  return { blanks, nextCounter: counter };
}

/** True if a string contains any fillable answer blank. */
export function hasAnswerBlank(text: string): boolean {
  return makePlaceholderRe().test(text);
}

/**
 * Which question numbers in [lo, hi] appear as blanks in `context`.
 * Mirrors renderContextWithBlanks numbering (explicit N, multi-part, positional).
 */
export function contextCoveredNumbers(
  context: string,
  range: [number, number],
): Set<number> {
  const covered = new Set<number>();
  for (const b of resolveBlankNumbers(context, range).blanks) {
    if (b.qNum >= range[0] && b.qNum <= range[1]) covered.add(b.qNum);
  }
  return covered;
}

// Scoring logic lives in @/lib/scoring (pure + unit-tested); re-exported here
// so existing imports from this module keep working.
import { isAnswerCorrect, type AnswerValue } from "@/lib/scoring";
import {
  isShortFormFieldRest,
  normalizeFlattenedNoteContext,
  parseFormContext,
  type FormRow,
} from "@/lib/note-context";
import { AdminImageSlot } from "@/components/AdminImageSlot";
import { cn } from "@/lib/utils";
import {
  CD_BODY,
  CD_TITLE,
  CdOptionRow,
  CdQuestionNumber,
  ExplainPanel,
  FlagButton,
  ReviewIcon,
} from "./question-chrome";
import { MatchingDragDrop, type MatchingChrome } from "./matching-dnd";
import {
  consumeStyleTokens,
  parseStyledTitle,
  styledTitleClass,
} from "@/lib/title-style";
import {
  DEFAULT_LAYOUT_PROFILE,
  type LayoutProfile,
} from "@/data/cambridge/layout-profiles";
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
  /** Drills: highlight passage evidence when the incorrect status icon is tapped. */
  onExplainRequest?: (qNum: number | null) => void;
  /** Paragraph labels from the current passage (e.g. ["A","B","C","D","E"]) used by matching_information. */
  paragraphLabels?: string[];
  /**
   * Book-family presentation (Cambridge official vs ZIM markup vs …).
   * Resolve with `resolveLayoutProfile(bookId)` so categories never share
   * heuristics accidentally.
   */
  layout?: LayoutProfile;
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

/** One look for every answer <select> (matching types, letter banks). */
const ANSWER_SELECT_BASE =
  "h-9 min-w-0 rounded-[3px] border bg-white px-2.5 text-[16px] text-slate-800 outline-none transition-colors disabled:opacity-100";

function answerSelectCls(opts: {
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

export function TextInput({
  qNum,
  value,
  onChangeValue,
  placeholder,
  disabled,
  review,
  choices,
  showCorrectHint = true,
  wide = false,
}: {
  qNum: number;
  value: string;
  /** Sets this input's value (string). Parent maps multi-part into AnswerValue. */
  onChangeValue: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  // When provided (after submit) the box is colour-coded and, if the response
  // was wrong, the correct answer is revealed inline next to it.
  review?: { correct: AnswerValue | undefined; ok?: boolean };
  /** When set, blanks use a letter dropdown so the word bank stays usable. */
  choices?: { label: string; text: string }[];
  /** Hide the green "correct answer" hint (e.g. only show once after the last part). */
  showCorrectHint?: boolean;
  /** Stretch to fill parent cell width (for blank-only table cells). */
  wide?: boolean;
}) {
  const ok =
    review?.ok ??
    (review ? isAnswerCorrect(value, review.correct) : false);

  // Measured off the real test-day player — 144 x 22.5px, square, 1px
  // #535353, bold black text, 2px #568cc3 ring on focus (drawn as a shadow
  // so nothing shifts).
  const stateCls = review
    ? ok
      ? "border-emerald-600 bg-emerald-50 text-emerald-900"
      : "border-rose-600 bg-rose-50 text-rose-900"
    : "border-[#535353] bg-white text-black hover:border-black focus:border-[#568cc3] focus:shadow-[0_0_0_1px_#568cc3]";

  /** Shape + type of the box itself, independent of its answered state. */
  const boxCls = "h-[23px] px-1.5 text-[15px] font-bold leading-none";

  // Letter bank → native select with full option text (best for flow charts).
  if (choices && choices.length > 0) {
    const matched = choices.find(
      (c) => c.label.toLowerCase() === value.trim().toLowerCase(),
    );
    return (
      <span className="mx-1 inline-flex max-w-full flex-row items-center gap-1 align-middle">
        <select
          value={matched ? matched.label : value}
          onChange={(e) => onChangeValue(e.target.value)}
          disabled={disabled}
          aria-label={`Question ${qNum}${placeholder ? ` — ${placeholder}` : ""}`}
          title={matched ? `${matched.label} — ${matched.text}` : `Question ${qNum}`}
          className={`inline-block max-w-full border text-left align-middle outline-none transition-colors disabled:opacity-100 ${boxCls} w-[144px] ${stateCls}`}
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
        {review && !ok && showCorrectHint && (
          <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
            {Array.isArray(review.correct) ? review.correct.join(" / ") : (review.correct ?? "—")}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={wide ? "flex w-full items-center gap-1" : "mx-1 inline-flex items-center gap-1 align-middle"}>
      <input
        type="text"
        value={value}
        onChange={(e) => onChangeValue(e.target.value)}
        placeholder={String(qNum)}
        title={placeholder}
        aria-label={`Question ${qNum}${placeholder ? ` — ${placeholder}` : ""}`}
        disabled={disabled}
        className={`border text-center align-middle outline-none transition-colors disabled:opacity-100 ${boxCls} placeholder:font-bold placeholder:text-black ${
          wide ? "block w-full" : "inline-block w-[144px] max-w-full"
        } ${stateCls}`}
      />
      {review && !ok && showCorrectHint && (
        <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
          {Array.isArray(review.correct) ? review.correct.join(" / ") : (review.correct ?? "—")}
        </span>
      )}
    </span>
  );
}

function partValueAt(
  answer: AnswerValue | undefined,
  partIndex: number,
  totalParts: number,
): string {
  if (totalParts <= 1) {
    if (typeof answer === "string") return answer;
    if (Array.isArray(answer)) return answer[0] ?? "";
    return "";
  }
  if (Array.isArray(answer)) return answer[partIndex] ?? "";
  // Legacy single-string answer on a multi-part gap: show it only in the first box.
  if (typeof answer === "string") return partIndex === 0 ? answer : "";
  return "";
}

function setPartValue(
  prev: AnswerValue | undefined,
  partIndex: number,
  totalParts: number,
  next: string,
): AnswerValue {
  if (totalParts <= 1) return next;
  const arr: string[] = Array.isArray(prev)
    ? [...prev]
    : typeof prev === "string" && prev
      ? [prev]
      : [];
  while (arr.length < totalParts) arr.push("");
  arr[partIndex] = next;
  return arr;
}

export function renderContextWithBlanks(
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
    /** Stretch inputs to fill parent cell (blank-only table cells). */
    wide?: boolean;
  },
) {
  // Replace each answer blank with an inline input. See PLACEHOLDER_RE_SOURCE
  // for supported forms (N_____, £(N)_____, bare _____, multi-part, etc.).
  //
  // `counterRef` lets the caller thread a shared positional counter across
  // multiple invocations (e.g. one per table cell). Without it, anonymous
  // `_____` placeholders in adjacent cells would all bind to range[0].
  // When counterRef is set we fall back to sequential numbering per call so
  // table cells keep working; full-context multi-part uses resolveBlankNumbers.
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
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

  // Prefer whole-string multi-part resolution when not streaming a shared
  // counter (tables). With counterRef, keep legacy sequential bare numbering.
  type BlankHit = {
    qNum: number;
    explicit: number | null;
    index: number;
    length: number;
    partIndex: number;
    totalParts: number;
  };

  const startCounter = counterRef?.value ?? range[0];
  const { blanks: resolved, nextCounter } = resolveBlankNumbers(
    context,
    range,
    startCounter,
  );
  if (counterRef) counterRef.value = nextCounter;

  const partCounts = new Map<number, number>();
  const partSeen = new Map<number, number>();
  for (const b of resolved) {
    if (b.qNum >= range[0] && b.qNum <= range[1]) {
      partCounts.set(b.qNum, (partCounts.get(b.qNum) ?? 0) + 1);
    }
  }
  const blanks: BlankHit[] = resolved.map((b) => {
    const totalParts = partCounts.get(b.qNum) ?? 1;
    const partIndex = partSeen.get(b.qNum) ?? 0;
    partSeen.set(b.qNum, partIndex + 1);
    return { ...b, partIndex, totalParts };
  });

  for (const blank of blanks) {
    const { qNum, explicit, index, length, partIndex, totalParts } = blank;
    if (index > lastIndex) {
      let preText = context.slice(lastIndex, index);
      // Strip redundant list labels that match the blank number (e.g. "4. 4_____",
      // "9 Sentence… 9_____") — the input placeholder already shows the number.
      if (explicit !== null) {
        preText = stripRedundantBlankNumberLabel(preText, explicit);
      }
      push(preText);
    }
    if (qNum >= range[0] && qNum <= range[1]) {
      const strVal = partValueAt(answers[qNum], partIndex, totalParts);
      const correct = opts?.correctAnswers?.[qNum];
      const fullUser = answers[qNum];
      const reviewOk =
        submitted && correct !== undefined
          ? isAnswerCorrect(fullUser, correct)
          : false;
      // Show the full correct answer once after the last multi-part gap.
      const showHint = totalParts <= 1 || partIndex === totalParts - 1;
      push(
        <span
          ref={
            opts?.registerQuestionRef && partIndex === 0
              ? (el) => opts.registerQuestionRef!(qNum, el)
              : undefined
          }
          onClick={() => opts?.setActiveQuestion?.(qNum)}
          // A blank-only table cell stretches the box to fill the cell; anywhere
          // else the gap stays inline so it wraps like a word in the sentence.
          className={opts?.wide ? "block" : "inline align-middle"}
        >
          <TextInput
            qNum={qNum}
            value={strVal}
            onChangeValue={(v) =>
              onAnswer(qNum, setPartValue(answers[qNum], partIndex, totalParts, v))
            }
            disabled={submitted}
            review={
              submitted
                ? { correct, ok: reviewOk }
                : undefined
            }
            showCorrectHint={showHint}
            choices={opts?.choices}
            wide={opts?.wide}
          />
        </span>,
      );
    } else {
      push(context.slice(index, index + length));
    }
    lastIndex = index + length;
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
export function extractStem(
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
  const strVal = typeof v === "string" ? v : Array.isArray(v) ? v[0] ?? "" : "";
  return (
    <>
      {prompt}{" "}
      <span className="inline-block align-middle">
        <TextInput
          qNum={qNum}
          value={strVal}
          onChangeValue={(val) => onAnswer(qNum, val)}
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
/**
 * Some extracts repeat the letter bank inside the chart context
 * ("Options:\nA — lifestyle changes\n…"). The bank is already rendered above the
 * chart, so drop it rather than printing the whole list inside the first node.
 */
function stripEmbeddedOptionList(
  ctx: string,
  choices?: { label: string; text: string }[],
): string {
  if (!choices || choices.length < 2) return ctx;
  const optionLine = /^\s*[A-Za-z]{1,4}\s*[—–:.)-]\s*\S/;
  const lines = ctx.replace(/\r\n/g, "\n").split("\n");
  // The list sits at the top of the chart, sometimes under its title.
  const start = lines.findIndex((l) => /^\s*options?\s*:?\s*$/i.test(l));
  if (start === -1 || start > 3) return ctx;
  let end = start + 1;
  while (end < lines.length && (optionLine.test(lines[end]) || !lines[end].trim())) {
    end++;
  }
  // Only strip when we actually consumed a run of option lines.
  if (end - start < 3) return ctx;
  return [...lines.slice(0, start), ...lines.slice(end)].join("\n").trim();
}

type BranchNode = { key?: string; body: string };

/**
 * Column text is hard-wrapped to fit the printed page, so re-flow it into one
 * paragraph; a leading "Theory 1:" style label stays as the branch heading.
 */
function toBranch(lines: string[]): BranchNode {
  const [first, ...rest] = lines;
  if (/[:：]$/.test(first) && rest.length > 0) {
    return { key: first.replace(/[:：]$/, ""), body: rest.join(" ") };
  }
  return { body: lines.join(" ") };
}

/**
 * Charts that fork into two parallel branches encode the split as a "↙   ↘"
 * line followed by whitespace-aligned columns. Read as plain lines the two
 * columns interleave into nonsense, so pull them apart into real branches.
 */
function parseForkChart(
  ctx: string,
): {
  title?: string;
  head: string[];
  branches: [BranchNode, BranchNode];
} | null {
  const raw = ctx.replace(/\r\n/g, "\n");
  const lines = raw.split("\n");
  const forkIdx = lines.findIndex((l) => l.includes("↙") && l.includes("↘"));
  if (forkIdx === -1) return null;

  let title: string | undefined;
  let headSource = lines.slice(0, forkIdx);
  const blankSepIdx = raw.indexOf("\n\n");
  if (blankSepIdx > 0) {
    const candidate = raw.slice(0, blankSepIdx).trim();
    if (!candidate.includes("\n") && !hasAnswerBlank(candidate) && candidate.length <= 80) {
      title = candidate;
      headSource = headSource.slice(headSource.indexOf(lines[0]) + 1);
    }
  }
  const head = headSource
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^(?:↓|▼|⬇)$/.test(l));

  const tail = lines.slice(forkIdx + 1).filter((l) => l.trim().length > 0);
  if (head.length === 0 || tail.length === 0) return null;

  const left: string[] = [];
  const right: string[] = [];
  let boundary = -1;
  for (const line of tail) {
    const split = line.match(/^(\s*)(\S.*?)\s{2,}(\S.*)$/);
    if (split) {
      if (boundary < 0) boundary = split[1].length + split[2].length;
      left.push(split[2].trim());
      right.push(split[3].trim());
    } else {
      const indent = line.match(/^(\s*)/)?.[1].length ?? 0;
      (boundary >= 0 && indent >= boundary ? right : left).push(line.trim());
    }
  }
  if (left.length === 0 || right.length === 0) return null;
  return { title, head, branches: [toBranch(left), toBranch(right)] };
}

/**
 * Split a flow-chart context into ordered step texts. `arrowLabels[i]` is the
 * annotation printed on the arrow *entering* step i (Cambridge charts label
 * transitions: "↓ combine under vacuum").
 */
export function parseFlowChartSteps(ctx: string): {
  title?: string;
  steps: string[];
  arrowLabels?: (string | undefined)[];
} {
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
      .map((l) => {
        if (/^(?:↓|▼|⬇|v)$/i.test(l)) return "§§§";
        // "↓ combine under vacuum" — an annotated transition, not a step.
        const labelled = l.match(/^(?:↓|▼|⬇)\s+(\S.*)$/);
        return labelled ? `§§§⟪${labelled[1]}⟫` : l;
      })
      .join("\n");
    // Also allow inline "text ↓ text"
    const rawChunks = normalised
      .split(/\s*§§§\s*|\s*↓\s*/)
      // Keep intra-step newlines (collapse only surrounding spaces) so a
      // process "main key" line — e.g. "Decide on sample:" above its detail —
      // stays separable from its body when we render the step card.
      .map((c) => c.replace(/[^\S\n]*\n[^\S\n]*/g, "\n").trim());

    const chunks: string[] = [];
    const labels: (string | undefined)[] = [];
    for (const chunk of rawChunks) {
      const m = chunk.match(/^⟪(.+?)⟫\s*/);
      const text = m ? chunk.slice(m[0].length).trim() : chunk;
      if (!text) continue;
      chunks.push(text);
      labels.push(m?.[1]);
    }
    const anyLabel = labels.some(Boolean);

    if (chunks.length >= 2) {
      if (blankSepTitle) {
        return {
          title: blankSepTitle,
          steps: chunks,
          arrowLabels: anyLabel ? labels : undefined,
        };
      }
      // First chunk is a title when it has no blank and is short
      const firstHasBlank = /(?:_{3,}|\.{3,}|…+|\d+\s*_{2,})/.test(chunks[0]);
      if (!firstHasBlank && chunks[0].length <= 48 && chunks.length >= 3) {
        return {
          title: chunks[0],
          steps: chunks.slice(1),
          arrowLabels: anyLabel ? labels.slice(1) : undefined,
        };
      }
      return { steps: chunks, arrowLabels: anyLabel ? labels : undefined };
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

/**
 * Split a flow-chart step into its bold "main key" (the process label that
 * names what happens at this stage — e.g. "Decide on sample:") and the detail
 * body that carries the answer blank. Returns `{ body }` with no key when the
 * step is a plain instruction with no separable label.
 */
export function splitMainKey(raw: string): { key?: string; body: string } {
  const stepText = raw.replace(/<br\s*\/?>/gi, "\n");
  const nlIdx = stepText.search(/\n/);
  if (nlIdx !== -1) {
    const head = stepText.slice(0, nlIdx).trim();
    const rest = stepText.slice(nlIdx + 1).trim();
    // The heading line is a key only when it holds no blank itself (the answer
    // lives in the detail below) and there is a detail body to head.
    if (head && rest && !hasAnswerBlank(head)) {
      return { key: head.replace(/[:：]\s*$/, ""), body: rest };
    }
  }
  // Single line "Label: detail" — split only when the label is short, blank-free
  // and real detail follows (guards against times like "9:00" and blank labels).
  const m = stepText.match(/^([^:：\n]{2,40})[:：]\s+(\S[\s\S]*)$/);
  if (m && !hasAnswerBlank(m[1]) && m[2].trim().length > 0) {
    return { key: m[1].trim(), body: m[2].trim() };
  }
  // No separable key — hand back the original so <br> line breaks still render.
  return { body: raw };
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

  const blankOpts = {
    correctAnswers,
    registerQuestionRef,
    setActiveQuestion,
    choices: group.choices,
  };
  const sharedCounter = { value: group.range[0] };

  const renderBlanks = (text: string) =>
    renderContextWithBlanks(
      text,
      group.range,
      answers,
      onAnswer,
      submitted,
      sharedCounter,
      blankOpts,
    );

  // Blanks are rendered as *inline* content (never flex items) so a gap wraps
  // inside the sentence like a word instead of being pushed onto its own line.
  const renderInline = (text: string) => {
    if (/(?:→|->|⇒)/.test(text)) {
      const bits = text
        .split(/\s*(?:→|->|⇒)\s*/)
        .map((b) => b.trim())
        .filter(Boolean);
      if (bits.length >= 2) {
        return (
          <span>
            {bits.map((bit, bi) => (
              <React.Fragment key={bi}>
                {renderBlanks(bit)}
                {bi < bits.length - 1 && (
                  <span className="mx-1.5 text-slate-400" aria-hidden>
                    →
                  </span>
                )}
              </React.Fragment>
            ))}
          </span>
        );
      }
    }
    return <span>{renderBlanks(text)}</span>;
  };

  /**
   * One box treatment for every node in the chart. A gap no longer switches the
   * border to dashed — the input already reads as the blank, and alternating
   * dashed/solid boxes made printed charts look like two different diagrams.
   */
  const renderBox = (
    text: string,
    options?: {
      isBoldTitle?: boolean;
      align?: "center" | "left";
      className?: string;
    },
  ) => {
    const hasBlank = hasAnswerBlank(text);
    const isEmphasisTitle =
      options?.isBoldTitle ||
      (text.trim() === text.trim().toUpperCase() && text.trim().length > 3 && !hasBlank);

    return (
      <div
        className={`w-full border border-slate-800 bg-white px-4 py-2.5 ${
          hasBlank ? "leading-[2.1]" : "leading-relaxed"
        } ${options?.align === "left" ? "text-left" : "text-center"} ${
          isEmphasisTitle
            ? "text-[16px] font-bold uppercase tracking-[0.12em] text-slate-900"
            : "text-[16px] text-slate-800"
        } ${options?.className ?? ""}`}
      >
        {renderInline(text)}
      </div>
    );
  };

  const ArrowDown = ({ label }: { label?: string } = {}) =>
    label ? (
      <div className="flex items-center gap-2 py-2">
        <div className="flex flex-col items-center" aria-hidden>
          <div className="h-3.5 w-px bg-slate-400" />
          <div className="h-0 w-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-slate-400" />
        </div>
        <span className="text-[12px] italic leading-snug text-slate-600">{label}</span>
      </div>
    ) : (
      <div className="flex flex-col items-center py-2" aria-hidden>
        <div className="h-3.5 w-px bg-slate-400" />
        <div className="h-0 w-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-slate-400" />
      </div>
    );

  // Special layout detector for Chemistry Experimental Design Procedure
  const isExperimentalDesignChart =
    group.context.toLowerCase().includes("experimental design procedure") ||
    group.context.toLowerCase().includes("safety assessment form");

  if (isExperimentalDesignChart) {
    return (
      <div className="my-6 overflow-x-auto p-2">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-0">
          {/* Title inside flow chart container if present */}
          {group.context.toLowerCase().includes("experimental design procedure") && (
            <div className="mb-4 text-center font-bold text-base sm:text-lg text-slate-900 dark:text-slate-100 uppercase tracking-wide">
              Experimental Design Procedure For Final Year Projects in Chemistry
            </div>
          )}

          {/* Step 1: Top box */}
          <div className="w-full max-w-[420px]">
            {renderBox("Student submits experiment safety assessment form to laboratory supervisor")}
          </div>

          {/* Downward arrow from Step 1 to Step 2 */}
          <ArrowDown />

          {/* Step 2: Supervisor reviews */}
          <div className="relative w-full max-w-[420px]">
            {renderBox("Laboratory supervisor reviews the application")}
          </div>

          {/* Downward arrow from Step 2 to Step 3, with dotted side arrow pointing to Step 3 */}
          <div className="relative w-full max-w-[420px] flex flex-col items-center">
            <ArrowDown />
            {/* Dotted curve arrow representing "copy to Professor" */}
            <div className="absolute left-[80%] top-[-30px] hidden sm:flex flex-col items-start" aria-hidden>
              <svg className="w-24 h-16 overflow-visible" viewBox="0 0 90 60" fill="none">
                <path
                  d="M -60,-15 C 30,-10 40,30 -5,45"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  fill="none"
                  className="text-slate-500 dark:text-slate-400"
                />
                <polygon
                  points="-5,45 -14,40 -12,50"
                  fill="currentColor"
                  className="text-slate-500 dark:text-slate-400"
                />
                <text x="35" y="15" fill="currentColor" className="text-[10px] italic font-medium fill-slate-600 dark:fill-slate-400">
                  copy to Professor
                </text>
              </svg>
            </div>
          </div>

          {/* Step 3: 26_____ makes a recommendation to the professor */}
          <div className="w-full max-w-[420px]">
            {renderBox("26_____ makes a recommendation to the professor")}
          </div>

          {/* Downward arrow to Step 4 */}
          <ArrowDown />

          {/* Step 4: Decision Node for Step 27 & Step 28 */}
          <div className="relative w-full max-w-[480px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="w-full">
                {renderBox("27_____ approves experimental design")}
              </div>
              {/* Step 28 Box on the Right with No arrow */}
              <div className="w-full relative">
                <div className="hidden sm:block absolute -left-4 top-1/2 -translate-y-1/2 -translate-x-full text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 px-1 py-0.5 z-10">
                  No →
                </div>
                {renderBox("28_____ notified of safety concerns")}
              </div>
            </div>

            {/* Loop back arrow from Step 28 up to Step 1 */}
            <div className="hidden sm:block absolute left-[98%] top-1/2 -translate-y-1/2" aria-hidden>
              <svg className="w-20 h-48 overflow-visible" viewBox="0 0 80 180" fill="none">
                <path
                  d="M 0,90 C 70,90 70,-90 -90,-90"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                  className="text-slate-600 dark:text-slate-400"
                />
                <polygon
                  points="-90,-90 -82,-95 -82,-85"
                  fill="currentColor"
                  className="text-slate-600 dark:text-slate-400"
                />
              </svg>
            </div>
          </div>

          {/* Yes Arrow down to Step 29 */}
          <div className="relative flex flex-col items-center py-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 px-1.5 py-0.5">
              Yes
            </span>
            <ArrowDown />
          </div>

          {/* Step 5: Step 29 */}
          <div className="w-full max-w-[420px] relative" id="step-29-box">
            {renderBox("29_____ helps student write up experimental safety procedure guidelines")}
          </div>

          {/* Downward arrow to Step 6 */}
          <ArrowDown />

          {/* Step 6: Step 30 Decision & Loop */}
          <div className="relative w-full max-w-[420px]">
            {renderBox("30_____ approves safety procedure guidelines")}

            {/* No loop arrow back to step 29 */}
            <div className="hidden sm:block absolute left-[102%] top-1/2 -translate-y-1/2" aria-hidden>
              <svg className="w-24 h-24 overflow-visible" viewBox="0 0 90 90" fill="none">
                <path
                  d="M 0,45 C 50,45 50,-45 0,-45"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                  className="text-slate-600 dark:text-slate-400"
                />
                <polygon
                  points="0,-45 8,-50 8,-40"
                  fill="currentColor"
                  className="text-slate-600 dark:text-slate-400"
                />
                <text x="55" y="5" fill="currentColor" className="text-xs font-semibold fill-slate-700 dark:fill-slate-300">
                  No
                </text>
              </svg>
            </div>
          </div>

          {/* Yes Arrow down to final box */}
          <div className="relative flex flex-col items-center py-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 px-1.5 py-0.5">
              Yes
            </span>
            <ArrowDown />
          </div>

          {/* Final Box: Experiment begins */}
          <div className="w-full max-w-[420px]">
            {renderBox("Experiment begins", { isBoldTitle: true })}
          </div>
        </div>
      </div>
    );
  }

  // Special layout: staged marketing flow chart with "Features" / "Marketing
  // Strategy" columns inside each stage card (e.g. Succeed IELTS 9 Test 5
  // Section 4 — Product Life Cycle). Detected narrowly (all three markers must
  // co-occur) so other tests' flow charts are unaffected.
  const isStageMarketingChart =
    /(?:^|\n)\s*Stage\s+\d+\s*:/i.test(group.context) &&
    /\bFeatures\s*:/i.test(group.context) &&
    /\bMarketing Strategy\s*:/i.test(group.context);

  if (isStageMarketingChart) {
    const chartLines = group.context.replace(/\r\n/g, "\n").split("\n");
    type Stage = {
      heading: string;
      features: string[];
      steps: { label: string; body: string }[];
    };
    const titleLines: string[] = [];
    const stages: Stage[] = [];
    let cur: Stage | null = null;
    let section: "features" | "strategy" | null = null;
    for (const raw of chartLines) {
      const line = raw.trim();
      if (!line || /^[↓▼⬇]$/.test(line)) continue;
      const stageM = line.match(/^(Stage\s+\d+\s*:.*)$/i);
      if (stageM) {
        cur = { heading: stageM[1].trim(), features: [], steps: [] };
        stages.push(cur);
        section = null;
        continue;
      }
      if (!cur) {
        titleLines.push(line);
        continue;
      }
      if (/^Features\s*:?$/i.test(line)) {
        section = "features";
        continue;
      }
      if (/^Marketing Strategy\s*:?$/i.test(line)) {
        section = "strategy";
        continue;
      }
      if (section === "features") {
        cur.features.push(line.replace(/^[-–—•]\s*/, ""));
      } else if (section === "strategy") {
        const stepM = line.match(/^(Step\s+\d+)\s*:\s*(.*)$/i);
        if (stepM) {
          cur.steps.push({ label: stepM[1], body: stepM[2] });
        } else if (cur.steps.length > 0) {
          cur.steps[cur.steps.length - 1].body += ` ${line}`;
        }
      }
    }

    const StageArrow = () => (
      <div className="flex flex-col items-center py-2.5" aria-hidden>
        <div className="h-5 w-2.5 bg-slate-300" />
        <div className="h-0 w-0 border-l-[13px] border-l-transparent border-r-[13px] border-r-transparent border-t-[15px] border-t-slate-300" />
      </div>
    );

    return (
      <div className="my-6">
        {titleLines.length > 0 && (
          <div className="mb-4 text-center">
            {titleLines.map((t, i) => (
              <div
                key={i}
                className={
                  i === 0
                    ? "text-lg font-bold text-slate-900"
                    : "text-base font-semibold text-slate-800"
                }
              >
                {t}
              </div>
            ))}
          </div>
        )}
        {stages.map((stage, si) => (
          <React.Fragment key={si}>
            <div className="mb-2 text-base font-bold text-slate-900">
              {stage.heading}
            </div>
            <div className="border-2 border-slate-300 bg-white px-4 py-4 shadow-sm sm:px-6">
              <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                {stage.features.length > 0 && (
                  <div>
                    <div className="mb-2 font-bold text-slate-900">Features:</div>
                    <ul className="space-y-2">
                      {stage.features.map((f, fi) => (
                        <li
                          key={fi}
                          className="flex gap-2 text-sm leading-[1.9] text-slate-800"
                        >
                          <span className="shrink-0 select-none" aria-hidden>
                            –
                          </span>
                          <span className="inline-flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1">
                            {renderBlanks(f)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {stage.steps.length > 0 && (
                  <div>
                    <div className="mb-2 font-bold text-slate-900">
                      Marketing Strategy:
                    </div>
                    <div className="space-y-3">
                      {stage.steps.map((step, sti) => (
                        <div key={sti}>
                          <div className="font-semibold text-slate-900 underline underline-offset-2">
                            {step.label}
                          </div>
                          <div className="inline-flex flex-wrap items-baseline gap-x-1 text-sm leading-[1.9] text-slate-800">
                            {renderBlanks(step.body)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
            {si < stages.length - 1 && (
              <div className="flex justify-center">
                <StageArrow />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
    );
  }

  // Check if context contains multi-branch column pipes "|"
  const isMultiBranch = group.context.includes("|");

  if (isMultiBranch) {
    const rawLines = group.context.replace(/\r\n/g, "\n").split("\n");
    const parsedNodes: { type: "row" | "branch"; content: string | string[] }[] = [];

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim();
      if (!line || line === "▼" || line === "↓") continue;
      if (line.includes("|")) {
        const branches = line.split("|").map((b) => b.trim()).filter(Boolean);
        parsedNodes.push({ type: "branch", content: branches });
      } else {
        parsedNodes.push({ type: "row", content: line });
      }
    }

    // Special layout detector for Desertification flowchart structure if matching top-level nodes
    const isDesertificationChart =
      group.context.toLowerCase().includes("productive land") ||
      group.context.toLowerCase().includes("desertification");

    if (isDesertificationChart && parsedNodes.length >= 5) {
      return (
        <div className="my-6 overflow-x-auto p-2">
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-0">
            {/* Top row: [ productive land ] <===== curve arrow ===== [ multiple causes ] */}
            <div className="relative flex w-full items-center justify-between gap-4 sm:gap-8">
              <div className="flex-1 max-w-[260px]">
                {renderBox("productive land")}
              </div>

              {/* Curved SVG Arrow pointing from multiple causes to productive land */}
              <div className="relative flex-1 flex flex-col items-center justify-center min-w-[120px]">
                <svg className="w-full h-12 overflow-visible" viewBox="0 0 140 45" fill="none">
                  <path
                    d="M 125,35 Q 70,-10 15,15"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    fill="none"
                    className="text-slate-700 dark:text-slate-300"
                  />
                  <polygon
                    points="15,15 25,10 23,20"
                    fill="currentColor"
                    className="text-slate-700 dark:text-slate-300"
                  />
                </svg>
                <div className="mt-[-8px] text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-700 dark:border-slate-300 px-3 py-1 bg-white dark:bg-slate-900 shadow-xs">
                  multiple causes
                </div>
              </div>
            </div>

            <ArrowDown />

            {/* Step 2: degradation proceeds at 27... */}
            <div className="w-full max-w-[320px]">
              {renderBox(
                typeof parsedNodes[0]?.content === "string" && parsedNodes[0].content.includes("27")
                  ? parsedNodes[0].content
                  : "degradation proceeds at 27_____",
                {},
              )}
            </div>

            <ArrowDown />

            {/* Main Title Box: DESERTIFICATION */}
            <div className="w-full max-w-[420px]">
              {renderBox("DESERTIFICATION", { isBoldTitle: true })}
            </div>

            {/* Split Arrows down to 2 branches */}
            <div className="relative w-full max-w-[420px] h-8 flex justify-between px-16" aria-hidden>
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 420 32" fill="none">
                <path d="M 140,0 L 100,24" stroke="currentColor" strokeWidth="2" className="text-slate-700 dark:text-slate-300" />
                <polygon points="100,24 108,18 103,28" fill="currentColor" className="text-slate-700 dark:text-slate-300" />
                <path d="M 280,0 L 320,24" stroke="currentColor" strokeWidth="2" className="text-slate-700 dark:text-slate-300" />
                <polygon points="320,24 317,28 312,18" fill="currentColor" className="text-slate-700 dark:text-slate-300" />
              </svg>
            </div>

            {/* Branch 1: 28... a climate trend  |  29... a change in climate */}
            <div className="grid w-full grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              <div>
                {renderBox(
                  Array.isArray(parsedNodes[2]?.content)
                    ? parsedNodes[2].content[0]
                    : "28_____ a climate trend",
                  {},
                )}
              </div>
              <div>
                {renderBox(
                  Array.isArray(parsedNodes[2]?.content)
                    ? parsedNodes[2].content[1]
                    : "29_____ a change in climate",
                  {},
                )}
              </div>
            </div>

            {/* Converging arrows into center box */}
            <div className="relative w-full max-w-[420px] h-8" aria-hidden>
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 420 32" fill="none">
                <path d="M 100,0 L 160,24" stroke="currentColor" strokeWidth="2" className="text-slate-700 dark:text-slate-300" />
                <polygon points="160,24 153,18 158,28" fill="currentColor" className="text-slate-700 dark:text-slate-300" />
                <path d="M 320,0 L 260,24" stroke="currentColor" strokeWidth="2" className="text-slate-700 dark:text-slate-300" />
                <polygon points="260,24 262,28 267,18" fill="currentColor" className="text-slate-700 dark:text-slate-300" />
              </svg>
            </div>

            {/* Middle box: resulting in greater 30... */}
            <div className="w-full max-w-[360px]">
              {renderBox(
                typeof parsedNodes[3]?.content === "string"
                  ? parsedNodes[3].content
                  : "resulting in greater 30_____",
              )}
            </div>

            {/* Parallel down arrows */}
            <div className="grid w-full max-w-[360px] grid-cols-2 gap-4">
              <ArrowDown />
              <ArrowDown />
            </div>

            {/* Final row: depletion of 31... | depletion of 32... */}
            <div className="grid w-full grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              <div>
                {renderBox(
                  Array.isArray(parsedNodes[4]?.content)
                    ? parsedNodes[4].content[0]
                    : "depletion of 31_____",
                )}
              </div>
              <div>
                {renderBox(
                  Array.isArray(parsedNodes[4]?.content)
                    ? parsedNodes[4].content[1]
                    : "depletion of 32_____",
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Generic multi-branch flowchart — Y-fork into side-by-side boxes (not a flat stack)
    const BranchFork = () => (
      <div className="relative h-9 w-full max-w-xl" aria-hidden>
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 400 36"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M 200,0 L 200,12 M 200,12 L 100,34 M 200,12 L 300,34"
            stroke="currentColor"
            strokeWidth="2"
            className="text-slate-700 dark:text-slate-300"
          />
          <polygon
            points="100,34 108,28 104,38"
            fill="currentColor"
            className="text-slate-700 dark:text-slate-300"
          />
          <polygon
            points="300,34 296,38 292,28"
            fill="currentColor"
            className="text-slate-700 dark:text-slate-300"
          />
        </svg>
      </div>
    );

    return (
      <div className="my-6 overflow-x-auto p-2">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-0">
          {parsedNodes.map((node, idx) => {
            const prev = idx > 0 ? parsedNodes[idx - 1] : null;
            const intoBranch = node.type === "branch" && prev?.type === "row";
            const afterBranch = node.type === "row" && prev?.type === "branch";
            const colCount =
              node.type === "branch" && Array.isArray(node.content)
                ? node.content.length
                : 2;
            return (
              <React.Fragment key={idx}>
                {idx > 0 && intoBranch && <BranchFork />}
                {idx > 0 && afterBranch && (
                  <div className="grid w-full grid-cols-2 gap-4" aria-hidden>
                    <ArrowDown />
                    <ArrowDown />
                  </div>
                )}
                {idx > 0 && !intoBranch && !afterBranch && <ArrowDown />}
                {node.type === "row" ? (
                  <div className="w-full">{renderBox(node.content as string)}</div>
                ) : (
                  <div
                    className={`grid w-full gap-3 sm:gap-4 ${
                      colCount >= 3
                        ? "grid-cols-1 sm:grid-cols-3"
                        : "grid-cols-1 sm:grid-cols-2"
                    }`}
                  >
                    {(node.content as string[]).map((branchText, bIdx) => (
                      <div key={bIdx} className="w-full min-w-0">
                        {renderBox(branchText)}
                      </div>
                    ))}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  const chartCtx = stripEmbeddedOptionList(group.context, group.choices);

  // ─── Y-fork: a stem that splits into two parallel branches ───────────
  const fork = parseForkChart(chartCtx);
  if (fork) {
    return (
      <div className="py-2">
        {fork.title && (
          <p className="mb-4 text-center text-[12px] font-bold uppercase tracking-[0.14em] text-slate-900">
            {fork.title}
          </p>
        )}
        <div className="mx-auto flex max-w-lg flex-col items-center">
          {fork.head.map((step, idx) => (
            <React.Fragment key={idx}>
              {renderBox(step, { align: "left" })}
              {idx < fork.head.length - 1 && <ArrowDown />}
            </React.Fragment>
          ))}
          {/* Stem splitting into the two branch columns */}
          <div className="relative h-8 w-full" aria-hidden>
            <svg
              className="absolute inset-0 h-full w-full text-slate-400"
              viewBox="0 0 400 32"
              fill="none"
              preserveAspectRatio="none"
            >
              <path
                d="M 200,0 L 200,10 M 200,10 L 100,26 M 200,10 L 300,26"
                stroke="currentColor"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            {fork.branches.map((branch, bi) => (
              <div
                key={bi}
                className="w-full border border-slate-800 bg-white px-4 py-2.5 text-left text-[16px] leading-[2.1] text-slate-800"
              >
                {branch.key && (
                  <span className="block font-semibold text-slate-900">
                    {branch.key}
                  </span>
                )}
                <span className="block">{renderBlanks(branch.body)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Fallback to parsed single-column / horizontal / sectioned flow chart renderer
  const { title, steps, arrowLabels } = parseFlowChartSteps(chartCtx);
  if (steps.length === 0) return null;

  const isHorizontal =
    steps.length >= 2 &&
    steps.every((s) => !s.includes("\n")) &&
    /→|->|⇒/.test(group.context) &&
    !group.context.includes("↓");

  /** ALL-CAPS phase labels (RESEARCH / WRITE-UP) — Cambridge sectioned charts. */
  const isSectionHeaderLine = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    // Multi-line step: only the first line can be a phase header
    if (trimmed.includes("\n")) {
      return isSectionHeaderLine(trimmed.split("\n")[0] ?? "");
    }
    const t = trimmed.replace(/\s+/g, " ");
    if (t.length < 3 || t.length > 36) return false;
    if (hasAnswerBlank(t)) return false;
    if (t !== t.toUpperCase() || !/[A-Z]/.test(t)) return false;
    if (/\d/.test(t)) return false;
    return t.split(/\s+/).length <= 6;
  };

  /**
   * One alignment for the whole chart. Short single-line steps centre like a
   * printed diagram; as soon as any step is long enough to wrap, everything goes
   * left so wrapped lines don't stagger around the gaps.
   */
  const alignCls = steps.every((s) => !s.includes("\n") && s.trim().length <= 52)
    ? "text-center"
    : "text-left";

  const renderStepBody = (stepText: string) => {
    const { key, body } = splitMainKey(stepText);
    if (key) {
      return (
        <span className="block">
          <span className="block text-[16px] font-semibold text-slate-900">
            {key}
          </span>
          {body && <span className="mt-1 block">{renderInline(body)}</span>}
        </span>
      );
    }
    return renderInline(stepText);
  };

  const keyedCount = steps.filter((s) => splitMainKey(s).key).length;
  const isStaged =
    !isHorizontal &&
    steps.length >= 2 &&
    keyedCount >= 2 &&
    keyedCount * 2 >= steps.length;

  // Sectioned: ≥2 ALL-CAPS phase headers (standalone or glued above a detail line)
  const sectionHeaderIndexes = steps
    .map((s, i) => {
      const t = s.trim();
      if (isSectionHeaderLine(t) && !t.includes("\n")) return i;
      // "RESEARCH\nLocate articles…" → first line is header
      const head = t.split("\n")[0]?.trim() ?? "";
      if (
        t.includes("\n") &&
        head === head.toUpperCase() &&
        head.length >= 3 &&
        head.length <= 36 &&
        !hasAnswerBlank(head) &&
        !/\d/.test(head)
      ) {
        return i;
      }
      return -1;
    })
    .filter((i) => i >= 0);
  const isSectioned =
    !isHorizontal && !isStaged && sectionHeaderIndexes.length >= 2;

  const renderStagedStep = (stepText: string) => {
    const { key, body } = splitMainKey(stepText);
    return (
      <div className="w-full overflow-hidden border border-slate-800 bg-white">
        {key && (
          <div className="border-b border-slate-800 bg-slate-50 px-4 py-2 text-[16px] font-semibold text-slate-900">
            {key}
          </div>
        )}
        {body && (
          <div
            className={`px-4 py-2.5 text-[16px] text-slate-800 ${
              hasAnswerBlank(body) ? "leading-[2.1]" : "leading-relaxed"
            }`}
          >
            {renderInline(body)}
          </div>
        )}
      </div>
    );
  };

  const renderLinearStep = (stepText: string) => (
    <div
      className={`w-full border border-slate-800 bg-white px-4 py-2.5 text-[16px] text-slate-800 ${
        hasAnswerBlank(stepText) ? "leading-[2.1]" : "leading-relaxed"
      } ${alignCls}`}
    >
      {renderStepBody(stepText)}
    </div>
  );

  const flowTitle = title ? (
    <p className="mb-4 text-center text-[12px] font-bold uppercase tracking-[0.14em] text-slate-900">
      {title}
    </p>
  ) : null;

  if (isHorizontal) {
    return (
      <div className="py-2">
        {flowTitle}
        <div className="flex flex-wrap items-stretch justify-center gap-2">
          {steps.map((step, idx) => (
            <React.Fragment key={idx}>
              <div className="flex min-w-[130px] max-w-[220px] flex-1 items-center justify-center border border-slate-800 bg-white px-3 py-2.5 text-center text-[16px] leading-relaxed text-slate-800">
                {renderStepBody(step)}
              </div>
              {idx < steps.length - 1 && (
                <div className="flex items-center self-center text-slate-400" aria-hidden>
                  <span className="text-base leading-none">→</span>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  // Sectioned multi-phase chart (Cambridge tourism case study style)
  if (isSectioned) {
    type Phase = { heading: string; steps: string[] };
    const phases: Phase[] = [];
    let cur: Phase | null = null;
    const leadSteps: string[] = [];

    for (const step of steps) {
      const t = step.trim();
      const lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
      const head = lines[0] ?? t;
      const isHdr =
        head === head.toUpperCase() &&
        head.length >= 3 &&
        head.length <= 36 &&
        !hasAnswerBlank(head) &&
        !/\d/.test(head) &&
        head.split(/\s+/).length <= 6;

      if (isHdr) {
        const detail = lines.slice(1).join("\n").trim();
        cur = { heading: head, steps: detail ? [detail] : [] };
        phases.push(cur);
      } else if (cur) {
        cur.steps.push(t);
      } else {
        leadSteps.push(t);
      }
    }

    if (phases.length >= 2) {
      return (
        <div className="py-2">
          {flowTitle}
          <div className="mx-auto flex max-w-lg flex-col">
            {leadSteps.map((step, i) => (
              <React.Fragment key={`lead-${i}`}>
                {renderLinearStep(step)}
                <ArrowDown />
              </React.Fragment>
            ))}
            {phases.map((phase, pi) => (
              <div key={pi} className={pi > 0 ? "mt-6" : undefined}>
                {/* Phase band — a rule across the chart, not another box */}
                <div className="mb-3 border-b border-slate-900 pb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-900">
                    {phase.heading}
                  </span>
                </div>
                <div className="flex flex-col">
                  {phase.steps.length === 0 ? (
                    <p className="text-xs italic text-slate-500">…</p>
                  ) : (
                    phase.steps.map((step, si) => (
                      <React.Fragment key={si}>
                        {renderLinearStep(step)}
                        {si < phase.steps.length - 1 && <ArrowDown />}
                      </React.Fragment>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }
  }

  return (
    <div className="py-2">
      {flowTitle}
      <div className="mx-auto flex max-w-lg flex-col items-center">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          // Lone ALL-CAPS line between steps → phase label, not a step box
          const loneHeader =
            !isStaged &&
            isSectionHeaderLine(step) &&
            !step.includes("\n");
          return (
            <React.Fragment key={idx}>
              {loneHeader ? (
                <div className="mb-3 mt-5 w-full border-b border-slate-900 pb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-900">
                    {step.trim()}
                  </span>
                </div>
              ) : isStaged ? (
                renderStagedStep(step)
              ) : (
                renderLinearStep(step)
              )}
              {/* No arrow under a phase label — the next step sits directly under it */}
              {!isLast && !loneHeader && <ArrowDown label={arrowLabels?.[idx + 1]} />}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

/**
 * "Complete the form below" handouts.
 *
 * Paper forms are two columns: a label column on the left and a value column on
 * the right. Every value — including one that wraps onto its own line — hangs
 * off the same left edge, so the answer boxes stack instead of scattering. The
 * rows come from `parseFormContext`; this component only lays them out.
 */
function FormBlock({
  rows,
  group,
  answers,
  onAnswer,
  submitted,
  blankOpts,
  cd,
  groupTitle,
  groupTitleStyle,
  forceCenterTitle,
  centerFormTitles,
}: {
  rows: FormRow[];
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  blankOpts: {
    correctAnswers?: Record<number, AnswerValue>;
    registerQuestionRef?: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion?: (qNum: number) => void;
  };
  cd: boolean;
  groupTitle: string;
  groupTitleStyle: ReturnType<typeof parseStyledTitle>;
  /** Admin/style opt-in — always centers the handout title. */
  forceCenterTitle: boolean;
  /** Book profile: center ALL-CAPS / form headings the way the paper does. */
  centerFormTitles: boolean;
}) {
  const proseCounter = { value: group.range[0] };
  const rowLead = cd ? "leading-[24px]" : "leading-[2.4]";
  const rowInk = cd ? "text-black" : "text-slate-800 dark:text-slate-200";
  const blanks = (text: string) =>
    renderContextWithBlanks(
      text,
      group.range,
      answers,
      onAnswer,
      submitted,
      proseCounter,
      blankOpts,
    );
  const headingClass = cd
    ? "mt-4 mb-1 font-bold text-black first:mt-0"
    : "mt-3 mb-1 font-semibold text-slate-900 dark:text-slate-100 first:mt-0";
  // The paper centers ALL-CAPS / form headings; Inspera prints them flush left
  // unless an admin opts in. Same rule the notes renderer uses.
  const centersHandoutTitle = (text: string) =>
    forceCenterTitle ||
    (centerFormTitles &&
      !cd &&
      (group.type === "form_completion" ||
        (text === text.toUpperCase() && /[A-Z]/.test(text))));

  return (
    <div
      className={
        cd
          ? "bg-white text-[16px] text-black"
          : "border border-slate-800 bg-white text-sm text-foreground overflow-hidden"
      }
    >
      {groupTitle ? (
        cd ? (
          <h5
            className={cn(
              "mb-3 text-[17px] font-bold text-black",
              forceCenterTitle && "text-center",
              styledTitleClass(groupTitleStyle),
            )}
          >
            {groupTitle}
          </h5>
        ) : (
          <div className="border-b border-slate-800 bg-slate-50 px-5 py-2.5">
            <h5
              className={cn(
                "text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100",
                forceCenterTitle || centerFormTitles ? "text-center" : "text-left",
                styledTitleClass(groupTitleStyle),
              )}
            >
              {groupTitle}
            </h5>
          </div>
        )
      ) : null}
      <div className={cd ? undefined : "px-5 py-4"}>
        {/* One grid for the whole form so every value shares one left edge. */}
        <div className="grid grid-cols-[minmax(0,max-content)_minmax(0,1fr)] gap-x-6">
          {rows.map((row, i) => {
            if (row.kind === "gap") {
              return (
                <div key={i} className="col-span-2 h-3" aria-hidden />
              );
            }
            if (row.kind === "title" || row.kind === "header") {
              const text = row.text.replace(/\*\*/g, "");
              // group.title already prints the paper heading above the grid, so
              // a context title after it is just another section head.
              const isTitle = row.kind === "title" && !groupTitle;
              return (
                <div
                  key={i}
                  className={cn(
                    "col-span-2",
                    isTitle
                      ? cd
                        ? "mb-3 text-[17px] font-bold text-black"
                        : "mb-2 text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100"
                      : headingClass,
                    isTitle && centersHandoutTitle(text) && "text-center",
                  )}
                >
                  {text}
                </div>
              );
            }
            if (row.kind === "bullet") {
              // Bullets inside a form hang off the value column, under the
              // field that introduces them ("Interview details:" → • Time: …).
              const marker = /^[•●○▪◦]$/.test(row.marker) ? "•" : row.marker;
              return (
                <div
                  key={i}
                  className={cn("col-start-2 flex gap-2", rowLead, rowInk)}
                >
                  <span className="w-4 shrink-0 select-none" aria-hidden>
                    {marker}
                  </span>
                  <span className="min-w-0 flex-1">{blanks(row.text)}</span>
                </div>
              );
            }
            if (row.kind === "continuation") {
              return (
                <div
                  key={i}
                  className={cn(
                    // Lines under a section head run the full width; a wrapped
                    // value stays in its own column.
                    row.column === "full" ? "col-span-2" : "col-start-2",
                    rowLead,
                    rowInk,
                  )}
                >
                  {blanks(row.text)}
                </div>
              );
            }
            return (
              <React.Fragment key={i}>
                <div
                  className={cn(
                    rowLead,
                    rowInk,
                    cd ? undefined : "font-medium",
                  )}
                >
                  {row.label.replace(/\*\*/g, "")}
                </div>
                <div className={cn("min-w-0 flex gap-2", rowLead, rowInk)}>
                  {/* "Good Points: • 23_____" opens a bullet list — give the
                      first item the same marker column as the ones below it. */}
                  {row.bullet ? (
                    <span className="w-4 shrink-0 select-none" aria-hidden>
                      {/^[•●○▪◦]$/.test(row.bullet) ? "•" : row.bullet}
                    </span>
                  ) : null}
                  <span className="min-w-0 flex-1">
                    {row.value ? blanks(row.value) : null}
                  </span>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ContextBlock({
  group,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  registerQuestionRef,
  setActiveQuestion,
  layout = DEFAULT_LAYOUT_PROFILE,
  cd = false,
}: {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  setActiveQuestion: (qNum: number) => void;
  layout?: LayoutProfile;
  /**
   * Computer-delivered chrome (listening). The real player prints notes as bare
   * body copy on white — no frame, no tinted title bar, `•` bullets and 24px
   * rows — and tables as a plain 1px black grid with a white header. Parsing is
   * identical either way; only the presentation switches.
   */
  cd?: boolean;
}) {
  if (!group.context) return null;
  const ctx = group.context;
  // Threaded into every inline blank so the gaps support post-submit review,
  // focus tracking, and footer-navigator scroll — the notes ARE the answer
  // surface for these types (no duplicate items list below).
  const blankOpts = { correctAnswers, registerQuestionRef, setActiveQuestion };
  const looksLikeTable = ctx.includes("|") && ctx.includes("\n");
  // Per-group admin overrides (get9admin) win over the book/category profile.
  const groupLayout = group.layout;
  const notesMode = groupLayout?.notesMode ?? layout.notes.mode;
  const centerFormTitles =
    groupLayout?.centerTitle === true
      ? true
      : groupLayout?.centerTitle === false
        ? false
        : layout.notes.centerFormTitles;
  const asAuthored = groupLayout?.asAuthored === true;
  const showBullets = groupLayout?.showBullets !== false;
  const labelColumnBold = layout.table.labelColumnBold;
  // Paper-style group title (e.g. "The nutmeg tree and fruit") — inside the box.
  // Style tokens ([[center lg]]) + **bold** are parsed off so downstream text
  // renders clean; the resolved style is applied at the title render sites.
  const groupTitleStyle = parseStyledTitle(group.title ?? "");
  const groupTitle = groupTitleStyle.text.trim();
  const forceCenterTitle =
    groupLayout?.centerTitle === true || groupTitleStyle.align === "center";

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
    /**
     * Parse a pipe-row into cells.
     *
     * Critical: do NOT full-trim then strip a leading `|` — that turns
     * continuation lines `" | The Dutch"` into `["The Dutch"]` (left column),
     * which is why C15 nutmeg bullets spilled into the period column and made
     * the table enormous. Split on `|` first so a leading empty cell is kept.
     *
     * Markdown wrappers (`| A | B |`) still work: leading/trailing empties
     * from outer pipes are dropped when the row has ≥2 real cells.
     */
    const parsePipeRow = (raw: string): string[] => {
      const line = raw.replace(/\r$/, "").replace(/\s+$/, "");
      if (!line.trim()) return [];
      let cells = line.split("|").map((c) => c.trim());
      // Drop a single leading empty from markdown `| A | B |` only when the
      // line started with `|` (not when the first data cell is intentionally empty
      // via `" | continuation"` which also yields a leading empty — keep that).
      // Rule: if line has outer markdown pipes on BOTH ends, strip both empties.
      const trimmed = line.trimStart();
      if (
        trimmed.startsWith("|") &&
        line.trimEnd().endsWith("|") &&
        cells.length >= 3
      ) {
        if (cells[0] === "") cells = cells.slice(1);
        if (cells[cells.length - 1] === "") cells = cells.slice(0, -1);
      }
      return cells;
    };
    const rows = tableLines
      .map(parsePipeRow)
      .filter((r) => r.length > 0 && r.some((c) => c.length > 0));
    // Skip separator row (e.g. ":---")
    let filtered = rows.filter((r) => !r.every((cell) => /^[:\-| ]+$/.test(cell)));
    // Single-cell rows after multi-column rows are almost always right-column
    // continuations mis-parsed from `| bullet` markdown. Left-pad to col count.
    {
      const colGuess = Math.max(2, ...filtered.map((r) => r.length));
      filtered = filtered.map((r, idx) => {
        if (idx === 0 || r.length !== 1 || colGuess < 2) return r;
        const padded = Array.from({ length: colGuess }, () => "");
        padded[colGuess - 1] = r[0];
        // 2-col period/event: content belongs in column 1 (right), not last of 3+
        if (colGuess === 2) {
          padded[0] = "";
          padded[1] = r[0];
        }
        return padded;
      });
    }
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
      // Cambridge paper tables often encode multi-line cells as extra pipe-rows
      // with an empty first column (continuation of the period/label above):
      //   17th century | Demand for nutmeg… 9_____
      //    | The Dutch
      //    | – put 10_____ on nutmeg…
      // Merge those into one logical row so the left label spans the block
      // (matches the printed grid — not a stack of thin empty-label rows).
      const mergeContinuationRows = (rows: string[][]): string[][] => {
        if (rows.length === 0) return rows;
        const out: string[][] = [];
        for (const row of rows) {
          const first = (row[0] ?? "").trim();
          const isContinuation =
            out.length > 0 &&
            first.length === 0 &&
            row.some((c, i) => i > 0 && String(c ?? "").trim().length > 0);
          if (!isContinuation) {
            out.push([...row]);
            continue;
          }
          const prev = out[out.length - 1];
          const maxLen = Math.max(prev.length, row.length);
          while (prev.length < maxLen) prev.push("");
          const isBulletLine = (s: string) =>
            /^[—–\-•●▪◦]\s+/.test(s.trim());
          for (let i = 0; i < maxLen; i++) {
            const add = String(row[i] ?? "").trim();
            if (!add) continue;
            if (!prev[i]?.trim()) {
              prev[i] = add;
              continue;
            }
            // Paragraph break between prose blocks (demand → "The Dutch",
            // 1770 → 1778); keep tight spacing for bullet lists.
            const lastLine =
              prev[i].split("\n").filter((l) => l.trim()).pop() ?? "";
            const sep =
              !isBulletLine(add) && !isBulletLine(lastLine) ? "\n\n" : "\n";
            prev[i] = `${prev[i]}${sep}${add}`;
          }
        }
        return out;
      };
      bodyRows = mergeContinuationRows(bodyRows);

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
      const renderChunkWide = (text: string) =>
        renderContextWithBlanks(
          text,
          group.range,
          answers,
          onAnswer,
          submitted,
          sharedCounter,
          { ...blankOpts, wide: true },
        );
      /**
       * Multi-line table cells (merged continuations / embedded \n): each line
       * is its own block; leading —/–/-/• become paper-style dash bullets.
       */
      const renderTableCell = (cell: string) => {
        const raw = cell.replace(/\r\n/g, "\n");
        const lines = raw.split("\n");
        // Blank-only cell: stretch the input to fill the cell width.
        if (lines.length <= 1 && hasAnswerBlank(raw) && raw.replace(makePlaceholderRe(), "").trim().length === 0) {
          return renderChunkWide(raw);
        }
        if (lines.length <= 1 && !/^\s*[—–\-•●]/.test(raw.trim())) {
          return renderChunk(raw);
        }
        return (
          <div className="space-y-1.5">
            {lines.map((line, li) => {
              const t = line.trim();
              if (!t) {
                return <div key={li} className="h-1.5" aria-hidden />;
              }
              const bullet = t.match(/^([—–\-•●▪◦])\s+(.*)$/);
              if (bullet) {
                return (
                  <div
                    key={li}
                    className="flex gap-2 leading-[1.85] text-slate-800 dark:text-slate-200"
                  >
                    <span className="shrink-0 select-none" aria-hidden>
                      –
                    </span>
                    <span className="min-w-0 flex-1">
                      {renderChunk(bullet[2] ?? "")}
                    </span>
                  </div>
                );
              }
              // "The Dutch:" section heads inside a cell
              if (
                !hasAnswerBlank(t) &&
                t.length <= 60 &&
                !/[.!?]$/.test(t) &&
                (/:$/.test(t) || /^[A-Z][^.!?]{0,40}$/.test(t))
              ) {
                return (
                  <div
                    key={li}
                    className="pt-1 font-semibold text-slate-900 dark:text-slate-100 leading-snug first:pt-0"
                  >
                    {t.replace(/:$/, "")}
                  </div>
                );
              }
              return (
                <div key={li} className="leading-[1.85]">
                  {renderChunk(t)}
                </div>
              );
            })}
          </div>
        );
      };
      const showHeader = headerRow.some((c) => c.trim().length > 0);
      // Paper-style tables often put a single title line above the pipe rows
      // (e.g. C18 "Intensive farming versus aeroponic urban farming"). When that
      // preamble is just a short heading with no blanks, fold it into a colspan
      // header row so the border/grid matches the book — not a free-floating label.
      // Prefer explicit `group.title` when present (admin / schema field).
      // Keep raw lines so a single preamble title's [[align size]]/**bold**
      // style can be applied to the spanning header.
      const preambleRawLines = preambleLines.filter(
        (l) => parseStyledTitle(l).text.trim().length > 0,
      );
      const nonEmptyPreamble = preambleRawLines.map((l) =>
        parseStyledTitle(l).text.trim(),
      );
      const preambleSpanningTitle =
        nonEmptyPreamble.length === 1 &&
        nonEmptyPreamble[0].length > 0 &&
        nonEmptyPreamble[0].length <= 100 &&
        !hasAnswerBlank(nonEmptyPreamble[0]) &&
        !nonEmptyPreamble[0].includes("|")
          ? nonEmptyPreamble[0]
          : null;
      const spanningTitle =
        groupTitle ||
        preambleSpanningTitle ||
        null;
      // Style for the spanning header: prefer group.title's, else the preamble.
      const spanningStyle = groupTitle
        ? groupTitleStyle
        : preambleSpanningTitle
          ? parseStyledTitle(preambleRawLines[0])
          : null;
      const colCount = Math.max(
        headerRow.length,
        ...bodyRows.map((r) => r.length),
        1,
      );
      // The player draws one hairline grid in black with a white header row;
      // our default look is the softer slate grid used elsewhere in the app.
      const cellBorder = cd
        ? "border border-black"
        : "border border-slate-300 dark:border-slate-600";
      const cellPad = cd ? "px-3 py-2.5" : "px-3 py-2";
      const headBg = cd ? "bg-white" : "bg-slate-50 dark:bg-slate-800";
      const renderNoteLines = (noteLines: string[], keyPrefix: string) =>
        noteLines.map((rawLine, idx) => {
          if (rawLine.trim().length === 0) {
            return <div key={`${keyPrefix}-sp-${idx}`} className="h-2" aria-hidden />;
          }
          // Peel off leading [[align size]] style tokens (bold ** kept for the
          // existing detection below); apply the align/size to title lines.
          const tok = consumeStyleTokens(rawLine);
          const line = tok.text;
          const tokCls = styledTitleClass({ align: tok.align, size: tok.size });
          const titleMatch = /^\*\*(.*?)\*\*$/.exec(line.trim());
          if (titleMatch && !hasAnswerBlank(line)) {
            return (
              <p key={`${keyPrefix}-title-${idx}`} className={cn(cd ? "mb-2 text-[17px] font-bold text-black" : "text-sm font-bold text-center text-slate-900 dark:text-slate-100 px-4 pt-3 pb-1", tokCls)}>
                {titleMatch[1]}
              </p>
            );
          }
          if (hasAnswerBlank(line)) {
            return (
              <div key={`${keyPrefix}-${idx}`} className={cd ? "leading-[26px] text-[16px] text-black" : "px-4 pt-2 leading-[2.4] text-sm text-slate-800 dark:text-slate-200"}>
                {renderChunk(line)}
              </div>
            );
          }
          // Plain one-line table title (e.g. "Shopping", "A typical 45-minute…")
          // — only when not already rendered as a colspan header row.
          const plain = line.replace(/\*\*/g, "").trim();
          const nonEmpty = noteLines.filter((l) => l.trim().length > 0);
          const isTableTitle =
            keyPrefix === "pre" &&
            !spanningTitle &&
            plain.length > 0 &&
            plain.length <= 80 &&
            !plain.includes("|") &&
            nonEmpty.length <= 2;
          if (isTableTitle) {
            return (
              <p
                key={`${keyPrefix}-title-${idx}`}
                className={cn(cd ? "mb-2 text-[17px] font-bold text-black" : "text-sm font-bold text-center text-slate-900 dark:text-slate-100 px-4 pt-3 pb-1.5", tokCls)}
              >
                {plain}
              </p>
            );
          }
          if (
            keyPrefix === "pre" &&
            spanningTitle &&
            // When title comes from group.title, still skip a preamble line
            // that duplicates it; otherwise skip all pre if it was the source.
            (preambleSpanningTitle
              ? true
              : plain.toLowerCase() === spanningTitle.toLowerCase())
          ) {
            // Title consumed by colspan row — skip residual preamble lines.
            return null;
          }
          return (
            <p key={`${keyPrefix}-${idx}`} className={cn(cd ? "mb-1.5 text-[16px] font-bold leading-[22px] text-black whitespace-pre-line" : "text-xs leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-line px-4 pt-2 font-semibold first:pt-3", tokCls)}>
              {plain}
            </p>
          );
        });
      return (
        <div
          className={
            cd
              ? "bg-white space-y-0"
              : "border border-slate-800 bg-white space-y-0 overflow-hidden"
          }
        >
          {/* Preamble form lines still show when title is group.title only;
              skip entirely when the sole preamble line *is* the colspan title. */}
          {!preambleSpanningTitle && renderNoteLines(preambleLines, "pre")}
          {/* The player sets the handout title above the grid, flush left —
              not as a spanning first row inside it. */}
          {cd && spanningTitle && (
            <h5
              className={cn(
                "mb-3 text-[17px] font-bold text-black",
                spanningStyle && styledTitleClass(spanningStyle),
              )}
            >
              {spanningTitle}
            </h5>
          )}
          <div className="overflow-x-auto">
            <table
              className={cn(
                "border-collapse",
                cd ? "w-auto min-w-[min(100%,44rem)] text-[16px]" : "w-full text-sm",
              )}
            >
              {((spanningTitle && !cd) || showHeader) && (
                <thead>
                  {spanningTitle && !cd && (
                    <tr>
                      <th
                        colSpan={colCount}
                        className={cn(
                          cellBorder,
                          cellPad,
                          "text-center font-bold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900",
                          spanningStyle && styledTitleClass(spanningStyle),
                        )}
                      >
                        {spanningTitle}
                      </th>
                    </tr>
                  )}
                  {showHeader && (
                    <tr className={cd ? undefined : "border-b border-slate-800"}>
                      {headerRow.map((c, i) => (
                        <th
                          key={i}
                          className={cn(
                            cellBorder,
                            cellPad,
                            headBg,
                            "text-left font-bold text-slate-900 dark:text-slate-100",
                          )}
                        >
                          {c.replace(/\*\*/g, "")}
                        </th>
                      ))}
                    </tr>
                  )}
                </thead>
              )}
              <tbody>
                {/* Label-column tables (e.g. period/event, Hadza notes): first cell
                    is ALWAYS a plain row title with no blank in every row. If any
                    row has a blank in col 0 (e.g. Action/Aim geo-engineering table)
                    this is an equal-column table — no narrow first-column constraint. */}
                {(() => {
                  const isLabelTable =
                    labelColumnBold &&
                    bodyRows.every((r) => r.length >= 2 && !cellHasBlank(r[0])) &&
                    bodyRows.some(
                      (r) =>
                        r.slice(1).some(cellHasBlank) ||
                        r.slice(1).some((c) => c.includes("\n")),
                    );
                  const shadeLabelTable =
                    isLabelTable && notesMode !== "official" && !cd;
                  return bodyRows.map((row, ri) => {
                    // Always render `colCount` cells so rows under a spanning title
                    // stay aligned even when the last cell is empty (C18 Sale column).
                    const cells = [...row];
                    while (cells.length < colCount) cells.push("");
                    return (
                    <tr
                      key={ri}
                      className="bg-white dark:bg-slate-900"
                    >
                      {cells.map((cell, ci) => (
                        <td
                          key={ci}
                          className={cn(
                            cellBorder,
                            cellPad,
                            "align-top text-slate-800 dark:text-slate-200 text-[16px]",
                            cd ? "leading-[24px]" : "leading-[1.7]",
                            isLabelTable &&
                              ci === 0 &&
                              (cd
                                ? "whitespace-nowrap font-bold text-black"
                                : "w-[22%] min-w-[5.5rem] max-w-[9rem] font-normal"),
                            shadeLabelTable &&
                              isLabelTable &&
                              ci === 0 &&
                              "bg-slate-100/90 dark:bg-slate-800/70 font-semibold",
                          )}
                        >
                          {isLabelTable && ci === 0 && !cellHasBlank(cell) ? (
                            <span
                              className={
                                shadeLabelTable || cd ? "font-bold" : undefined
                              }
                            >
                              {cell.replace(/\*\*/g, "")}
                            </span>
                          ) : /^\*\*(.*?)\*\*$/.test(cell.trim()) && !cellHasBlank(cell) ? (
                            <span className="font-semibold">{cell.trim().replace(/^\*\*|\*\*$/g, "")}</span>
                          ) : cell.trim().length === 0 ? null : (
                            renderTableCell(cell)
                          )}
                        </td>
                      ))}
                    </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
          {renderNoteLines(trailingLines, "trail")}
        </div>
      );
    }
  }

  // ─── Form handouts: two-column label / value grid ────────────────────
  // "Complete the form below" prints as a label column and a value column, and
  // a value that wraps ("the Student Union / 4_____ Street / First floor…")
  // stays under the value column. Running these through the note normalizer
  // turned longer fields into section headers plus `•` bullets, which is not
  // what the paper — or the real player — shows.
  const isFormHandout =
    group.type === "form_completion" ||
    /complete the form below/i.test(group.instructions ?? "");
  if (isFormHandout) {
    const formRows = parseFormContext(ctx);
    if (formRows && formRows.some((r) => r.kind === "field")) {
      return (
        <FormBlock
          rows={formRows}
          group={group}
          answers={answers}
          onAnswer={onAnswer}
          submitted={submitted}
          blankOpts={blankOpts}
          cd={cd}
          groupTitle={groupTitle}
          groupTitleStyle={groupTitleStyle}
          forceCenterTitle={forceCenterTitle}
          centerFormTitles={centerFormTitles}
        />
      );
    }
  }

  const lineHasBlank = (l: string) => hasAnswerBlank(l);

  // Notes keep a line-by-line form (labels + gaps). Summaries are continuous
  // prose — OCR soft-wraps used to be treated as hard lines, which made short
  // fragments ("The", "by some") render as bold section headers mid-sentence.
  const isNoteType = group.type === "note_completion" || group.type === "form_completion";
  // Computer-delivered notes: restore flattened "Label: phrase 1_____ …" extracts
  // into section headers + bullets so the handout matches the paper / Inspera look.
  // Admin `layout.asAuthored` opts out when the JSON already matches the paper.
  const noteCtx =
    cd && isNoteType && !asAuthored ? normalizeFlattenedNoteContext(ctx) : ctx;
  const lines = noteCtx.split("\n");
  // Numbered sentence lists often omit the period ("9 By using…") — treat bare
  // 1–2 digit Q labels the same as "9." / "9)" so each item stays on its line.
  const hasListMarkers = lines.some(
    (l) =>
      /^\s*[•\-–—]/.test(l) ||
      /^\s*\d+[.)]\s/.test(l) ||
      /^\s*\d{1,2}\s+[A-Za-z(]/.test(l),
  );
  // Line-by-line only for real notes (or list-shaped summaries).
  const isStructured = isNoteType || hasListMarkers;

  if (isStructured) {
    const proseCounter = { value: group.range[0] };

    // ─── Shared helpers ────────────────────────────────────────────────
    const nextNonEmpty = (from: number): string | null => {
      for (let j = from + 1; j < lines.length; j++) {
        const t = lines[j]?.trim() ?? "";
        if (t.length > 0) return t;
      }
      return null;
    };

    let firstContentIdx = -1;
    for (let j = 0; j < lines.length; j++) {
      if ((lines[j]?.trim() ?? "").length > 0) {
        firstContentIdx = j;
        break;
      }
    }

    const isBulletLine = (t: string) =>
      /^[•●○▪◦\-–—]\s+/.test(t) || /^\d+[.)]\s+/.test(t) || /^[—–]\s+/.test(t);

    /**
     * Official Cambridge paper style only (gated by layout.notes.mode).
     * Markup/plain families skip this so ZIM forms are not auto-headered.
     */
    const isOfficialSectionHeader = (trimmed: string, i: number): boolean => {
      if (notesMode !== "official" && !cd) return false;
      if (!trimmed || lineHasBlank(lines[i] ?? "") || isBulletLine(trimmed)) {
        return false;
      }
      if (/^\*\*.*\*\*$/.test(trimmed)) return false;
      if (/^[^:]{1,40}:\s+\S/.test(trimmed) && !/:\s*$/.test(trimmed)) {
        return false;
      }
      if (/:\s*$/.test(trimmed) && trimmed.length < 90) return true;
      if (trimmed.length > 80 || /[.!?]$/.test(trimmed)) return false;
      const nxt = nextNonEmpty(i);
      if (nxt && isBulletLine(nxt)) return true;
      // Paper stacks often go "Regular activities" → "Beach" → bullets. The middle
      // line is a section head even though the next line is not yet a bullet.
      if (
        trimmed.length <= 48 &&
        nxt &&
        !lineHasBlank(nxt) &&
        !isBulletLine(nxt) &&
        nxt.length <= 48 &&
        !/[.!?]$/.test(nxt)
      ) {
        for (let j = i + 1; j < Math.min(lines.length, i + 5); j++) {
          const t = lines[j]?.trim() ?? "";
          if (!t) continue;
          if (isBulletLine(t)) return true;
          if (lineHasBlank(t)) break;
        }
      }
      // A sentence that runs on into the next line (which opens with a gap or a
      // lower-case word) is not a heading — bolding it split one sentence in two.
      const runsOn = !!nxt && (/^[a-z]/.test(nxt) || /^\d{0,2}\s*_{3,}/.test(nxt));
      if (i === firstContentIdx && trimmed.length <= 80 && !runsOn) return true;
      return false;
    };

    /** Markup-mode: trailing-colon section lines only (no plain auto-titles). */
    const isMarkupColonHeader = (trimmed: string, i: number): boolean => {
      if (notesMode !== "markup") return false;
      if (!trimmed || lineHasBlank(lines[i] ?? "") || isBulletLine(trimmed)) {
        return false;
      }
      return (
        /:\s*$/.test(trimmed) &&
        trimmed.length < 80 &&
        group.type === "note_completion"
      );
    };

    const useBulletLayout = notesMode === "official" || notesMode === "markup";
    // Hide glyphs only — keep bullet-row indent so blanks don't shift.
    const hideBullets = !showBullets;
    const groupTitleNorm = groupTitle.toLowerCase();
    // Paper-style centered titles need a bounded notes column. Centering a short
    // title in the full CD pane (~1100px) parks it mid-screen while bullets and
    // section heads stay left — looks "not quite center" / shifted right.
    const paperTitleColumn = forceCenterTitle;

    // Row rhythm. The player sets notes solid at 16/24 — one bullet every 24px,
    // with the 23px answer box riding inside the line. Our own look breathes.
    const rowLead = cd ? "leading-[24px]" : "leading-[2.4]";
    const bulletLead = cd ? "leading-[24px]" : "leading-[2.35]";
    // The player prints notes in pure black; our default surface is slate.
    const rowInk = cd ? "text-black" : "text-slate-800 dark:text-slate-200";

    return (
      <div
        className={cn(
          cd
            ? "bg-white text-[16px] text-black"
            : "border border-slate-800 bg-white text-sm text-foreground overflow-hidden",
          paperTitleColumn && (cd ? "w-full max-w-[42rem]" : "max-w-[42rem]"),
        )}
      >
        {/* Paper title inside the notes frame (not under the instructions). */}
        {groupTitle ? (
          cd ? (
            <h5
              className={cn(
                "mb-3 w-full text-[17px] font-bold text-black",
                // Inspera is flush-left; only center when admin opts in.
                // flex+justify-center avoids text-align inheritance quirks in the CD pane.
                forceCenterTitle && "flex justify-center text-center",
                styledTitleClass(groupTitleStyle),
              )}
            >
              {groupTitle}
            </h5>
          ) : (
            <div className="border-b border-slate-800 bg-slate-50 px-5 py-2.5">
              <h5
                className={cn(
                  "w-full text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100",
                  forceCenterTitle || centerFormTitles
                    ? "flex justify-center text-center"
                    : "text-left",
                  styledTitleClass(groupTitleStyle),
                )}
              >
                {groupTitle}
              </h5>
            </div>
          )
        ) : null}
        <div className={cd ? "space-y-0" : "px-5 py-4 space-y-0"}>
          {lines.map((line, i) => {
            if (line.trim().length === 0) {
              // Section gaps in cd come from the heading margins below; an
              // extra spacer here doubles them against the reference.
              return cd ? null : <div key={i} className="h-2.5" aria-hidden />;
            }
            const trimmed = line.trim();
            // Skip a context line that merely repeats group.title.
            if (
              groupTitleNorm &&
              trimmed.replace(/\*\*/g, "").trim().toLowerCase() === groupTitleNorm
            ) {
              return null;
            }
            const indent = line.match(/^(\s*)/)?.[1]?.length ?? 0;
            const treatAsBulletRow = useBulletLayout || hideBullets;
            const isSubBullet =
              treatAsBulletRow &&
              indent >= 2 &&
              (/^[—–\-•]/.test(trimmed) || isBulletLine(trimmed));

            // **title** (whole line) — all modes
            const titleMatch = /^\*\*(.*?)\*\*$/.exec(trimmed);
            if (titleMatch && !lineHasBlank(line) && !titleMatch[1].endsWith(":")) {
              const titleText = titleMatch[1];
              const isAllCaps =
                titleText === titleText.toUpperCase() && /[A-Z]/.test(titleText);
              const centerTitle =
                centerFormTitles &&
                (group.type === "form_completion" || isAllCaps);
              return (
                <div
                  key={i}
                  className={
                    cd
                      ? "mt-5 mb-1.5 font-bold text-black first:mt-0"
                      : centerTitle
                        ? "font-bold text-center text-slate-900 dark:text-slate-100 mt-2 mb-1"
                        : "font-bold text-slate-900 dark:text-slate-100 mt-3 mb-0.5 first:mt-0"
                  }
                >
                  {titleText}
                </div>
              );
            }

            // **label:** rest — all modes
            const boldLabelMatch = /^\*\*(.*?:)\s*\*\*(.*)$/.exec(trimmed);
            if (boldLabelMatch) {
              const label = boldLabelMatch[1];
              const rest = boldLabelMatch[2];
              if (!rest.trim() && !lineHasBlank(line)) {
                return (
                  <div
                    key={i}
                    className={cn(
                      "mt-2.5 mb-0.5 first:mt-0",
                      cd
                        ? "font-bold text-black"
                        : "font-semibold text-slate-900 dark:text-slate-100",
                    )}
                  >
                    {label}
                  </div>
                );
              }
              return (
                <div key={i} className={cn(rowLead, rowInk)}>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {label}
                  </span>
                  {renderContextWithBlanks(
                    rest,
                    group.range,
                    answers,
                    onAnswer,
                    submitted,
                    proseCounter,
                    blankOpts,
                  )}
                </div>
              );
            }

            // Official auto titles / section headers (Cambridge family only)
            if (isOfficialSectionHeader(trimmed, i)) {
              // When group.title already fills the paper main heading, the first
              // context line is a section subhead (e.g. "Description of a nutmeg tree").
              const isMainTitle = i === firstContentIdx && !groupTitle;
              // Honor [[center]] / **bold** tokens on the first context line.
              const lineStyle = isMainTitle
                ? parseStyledTitle(trimmed)
                : null;
              const text = (lineStyle?.text ?? trimmed.replace(/^\*\*|\*\*$/g, "")).trim();
              const center =
                isMainTitle &&
                (forceCenterTitle ||
                  lineStyle?.align === "center" ||
                  (centerFormTitles &&
                    (group.type === "form_completion" ||
                      (text === text.toUpperCase() && /[A-Z]/.test(text)))));
              return (
                <div
                  key={i}
                  className={cn(
                    cd
                      ? isMainTitle
                        ? cn(
                            "mb-3 w-full text-[17px] font-bold text-black",
                            // Full-width flex centering — text-center alone can look
                            // shifted in the CD scroll pane next to indented bullets.
                            center && "flex justify-center text-center",
                          )
                        : "mt-5 mb-1.5 font-bold text-black first:mt-0"
                      : center
                        ? "flex w-full justify-center font-bold text-center text-slate-900 dark:text-slate-100 mt-1 mb-2 tracking-tight"
                        : isMainTitle
                          ? "font-bold text-slate-900 dark:text-slate-100 mt-0 mb-2 text-[17px] tracking-tight"
                          : "font-semibold text-slate-900 dark:text-slate-100 mt-3 mb-1 first:mt-0",
                    lineStyle ? styledTitleClass(lineStyle) : null,
                  )}
                >
                  {text}
                </div>
              );
            }

            // Markup-mode colon headers only
            if (isMarkupColonHeader(trimmed, i)) {
              return (
                <div
                  key={i}
                  className="font-semibold text-slate-900 dark:text-slate-100 mt-3 mb-0.5 first:mt-0"
                >
                  {trimmed}
                </div>
              );
            }

            // Bullet / sub-bullet rows (official + markup; plain keeps inline • text
            // unless showBullets is off — then strip the glyph but keep indent).
            if (treatAsBulletRow && (isBulletLine(trimmed) || isSubBullet)) {
              const bulletMatch = trimmed.match(
                /^([•●○▪◦]|[-–—]|\d+[.)])\s+(.*)$/,
              );
              const marker = bulletMatch?.[1] ?? "•";
              const body = bulletMatch?.[2] ?? trimmed;
              const labelSplit = body.match(/^([^:]{1,48}:)(\s+.*)?$/);
              const displayMarker = cd
                ? /^\d+[.)]$/.test(marker)
                  ? marker
                  : isSubBullet
                    ? "–"
                    : "•"
                : marker === "-" || marker === "–" || marker === "—"
                  ? "–"
                  : marker;
              return (
                <div
                  key={i}
                  className={cn(
                    "flex gap-2",
                    bulletLead,
                    cd
                      ? isSubBullet
                        ? "pl-[54px] text-black"
                        : "pl-[34px] text-black"
                      : isSubBullet
                        ? "pl-7 text-slate-800 dark:text-slate-200"
                        : "pl-1 text-slate-800 dark:text-slate-200",
                  )}
                >
                  <span
                    className={cn(
                      "shrink-0 w-4 select-none",
                      hideBullets && "invisible",
                      cd
                        ? "text-black"
                        : "text-center text-slate-500 dark:text-slate-400",
                    )}
                    aria-hidden
                  >
                    {displayMarker}
                  </span>
                  <span className="min-w-0 flex-1">
                    {labelSplit && !lineHasBlank(labelSplit[1] ?? "") ? (
                      <>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {labelSplit[1]}
                        </span>
                        {renderContextWithBlanks(
                          labelSplit[2] ?? "",
                          group.range,
                          answers,
                          onAnswer,
                          submitted,
                          proseCounter,
                          blankOpts,
                        )}
                      </>
                    ) : (
                      renderContextWithBlanks(
                        body,
                        group.range,
                        answers,
                        onAnswer,
                        submitted,
                        proseCounter,
                        blankOpts,
                      )
                    )}
                  </span>
                </div>
              );
            }

            // table_completion non-pipe fallback headers
            if (
              group.type === "table_completion" &&
              !lineHasBlank(line) &&
              trimmed.length < 60 &&
              notesMode !== "plain"
            ) {
              return (
                <div
                  key={i}
                  className="font-semibold text-slate-900 dark:text-slate-100 mt-3 mb-0.5 first:mt-0"
                >
                  {trimmed.replace(/\*\*/g, "")}
                </div>
              );
            }

            // Form field "Label: 1_____" — mild label emphasis outside plain mode.
            // On CD, short fields get a two-column grid so the 144px boxes line up
            // instead of starting wherever each label ends.
            const fieldMatch = trimmed.match(/^([^:]{1,40}:)(\s+.*)$/);
            if (
              notesMode !== "plain" &&
              fieldMatch &&
              lineHasBlank(fieldMatch[2] ?? "")
            ) {
              const rest = fieldMatch[2] ?? "";
              const alignCd = cd && isShortFormFieldRest(rest.trim());
              return (
                <div
                  key={i}
                  className={cn(
                    rowLead,
                    rowInk,
                    alignCd &&
                      "grid grid-cols-[minmax(9rem,16rem)_1fr] items-center gap-x-3",
                  )}
                >
                  <span
                    className={cn(
                      "font-medium",
                      cd ? "text-black" : "text-slate-900 dark:text-slate-100",
                    )}
                  >
                    {fieldMatch[1]}
                  </span>
                  <span className={alignCd ? "min-w-0" : undefined}>
                    {renderContextWithBlanks(
                      rest,
                      group.range,
                      answers,
                      onAnswer,
                      submitted,
                      proseCounter,
                      blankOpts,
                    )}
                  </span>
                </div>
              );
            }

            return (
              <div key={i} className={cn(rowLead, rowInk)}>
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
            );
          })}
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
  // Explicit group.title wins (paper heading inside the summary box).
  // Tier 1: explicit \n\n separator in the data → first block with no blank is a title.
  let titleBlock: string | null = groupTitle || null;
  // Style applies only when the title came from group.title (styled source).
  const titleBlockStyle = groupTitle ? groupTitleStyle : null;
  let contentBlocks = proseBlocks;
  if (!titleBlock && proseBlocks.length > 1 && !hasAnswerBlank(proseBlocks[0])) {
    titleBlock = proseBlocks[0];
    contentBlocks = proseBlocks.slice(1);
  } else if (
    titleBlock &&
    contentBlocks.length > 0 &&
    contentBlocks[0].replace(/\*\*/g, "").trim().toLowerCase() ===
      titleBlock.toLowerCase()
  ) {
    // Drop a duplicated first line that restates the group title.
    contentBlocks = contentBlocks.slice(1);
  }

  // Tier 2: inline title without separator (legacy data). For summary_completion,
  // detect a heading phrase at the start of the single prose block that ends right
  // before a capital letter beginning the actual prose sentence.
  // Handles two patterns:
  //   question title:   "Is streaming effective? According to…"
  //   noun-phrase title: "Ancient Rome and piracy Piracy was…"
  if (
    !titleBlock &&
    group.type === "summary_completion" &&
    proseBlocks.length === 1
  ) {
    const m =
      /^([A-Z][^!\n]*?[?!])\s+(?=[A-Z])/.exec(proseBlocks[0]) ||
      /^([A-Z][^.!?\n]{10,60}?)\s+(?=[A-Z])/.exec(proseBlocks[0]);
    if (m && !hasAnswerBlank(m[1])) {
      titleBlock = m[1];
      contentBlocks = [proseBlocks[0].slice(m[0].length)];
    }
  }
  // One counter across all paragraphs so bare `_____` blanks stay sequential.
  const proseCounter = { value: group.range[0] };
  return (
    <div
      className={
        cd
          ? "bg-white text-[16px] text-black"
          : "border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-foreground"
      }
    >
      {titleBlock && (
        cd ? (
          <h5
            className={cn(
              "mb-3 text-[17px] font-bold text-black",
              titleBlockStyle && styledTitleClass(titleBlockStyle),
            )}
          >
            {titleBlock}
          </h5>
        ) : (
          <div className="border-b border-slate-200 px-5 pt-3 pb-2">
            <h5 className={cn("font-bold text-center text-slate-900", titleBlockStyle && styledTitleClass(titleBlockStyle))}>{titleBlock}</h5>
          </div>
        )
      )}
      <div className={cd ? "space-y-3" : "px-5 py-4 space-y-3"}>
        {contentBlocks.map((proseText, i) => {
          // Section subheadings (e.g. "Military Adoption") in a summary/notes
          // skeleton render bold, like real IELTS papers. A block is a heading
          // when it has no answer blank, is short, and isn't a full sentence.
          const heading = proseText.replace(/\*\*/g, "").trim();
          const isSubheading =
            !hasAnswerBlank(proseText) &&
            heading.length > 0 &&
            heading.split(/\s+/).length <= 8 &&
            !/[.!?]$/.test(heading) &&
            /^[A-Z0-9]/.test(heading);
          if (isSubheading) {
            return (
              <h6
                key={i}
                className="font-bold text-slate-900 dark:text-slate-100 pt-1 first:pt-0"
              >
                {heading}
              </h6>
            );
          }
          return (
            <p
              key={i}
              className={cn(
                cd ? "leading-[28px] text-black" : "leading-[2.6] text-slate-800 dark:text-slate-200",
              )}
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
          );
        })}
      </div>
    </div>
  );
}

/**
 * "Choose the correct group, A–E, for each item" — the test-day grid.
 *
 * Items run down the left, the option letters across the top, and every cell
 * holds a radio. The whole thing sits in a 1px box, with the option wordings
 * printed underneath in their own box (the paper's legend), exactly the way the
 * real player splits them. A per-row <select> was the older shape here and is
 * the one thing that made this question type read as a web form.
 */
function CdMatchingGrid({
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
  onToggleExplain: (qNum: number) => void;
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

function ChoicesPool({ choices, title, titleClassName }: { choices: { label: string; text: string }[]; title?: string; titleClassName?: string }) {
  // Generic bank labels stay all-caps; paper names (Dolphins, Action) keep their casing.
  const genericTitle =
    !!title && /^(list of (options|endings|headings)|options)$/i.test(title.trim());
  return (
    <div className="border border-slate-800 bg-white">
      {title && (
        <div className="border-b border-slate-800 bg-slate-50 px-4 py-2">
          <h5
            className={cn(
              genericTitle
                ? "text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900"
                : "text-center text-sm font-bold text-slate-900",
              // Author styling only overrides paper names, not generic bank labels.
              !genericTitle && titleClassName,
            )}
          >
            {title}
          </h5>
        </div>
      )}
      {/* Bare label pools (paragraph letters A–F) are a reference strip, not a
          list — a column of single letters was mostly empty space. */}
      {choices.every(
        (c) =>
          !c.text ||
          String(c.label).trim().toLowerCase() === String(c.text).trim().toLowerCase(),
      ) ? (
        <div className="flex flex-wrap gap-x-5 gap-y-1 px-4 py-3 text-[16px] font-mono font-bold text-slate-700">
          {choices.map((c) => (
            <span key={c.label}>{c.label}</span>
          ))}
        </div>
      ) : (
        <ul className="px-4 py-3 text-[16px] leading-relaxed text-slate-800">
          {choices.map((c) => (
            <li key={c.label} className="flex gap-3 py-0.5">
              <span className="w-5 shrink-0 font-mono font-bold text-slate-700">
                {c.label}
              </span>
              <span>{c.text}</span>
            </li>
          ))}
        </ul>
      )}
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
        "sticky top-0 z-20 border border-slate-800 bg-white/97 backdrop-blur-sm",
        // Desktop: sit as a sidebar column; still sticky for long charts
        "lg:top-2 lg:max-h-[min(70vh,36rem)] lg:overflow-y-auto",
      ].join(" ")}
    >
      <div className="border-b border-slate-800 bg-slate-50 px-4 py-2">
        <h5 className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900">
          {title}
        </h5>
      </div>

      <ul className="max-h-[40vh] overflow-y-auto px-4 py-3 text-[16px] leading-relaxed lg:max-h-none">
        {choices.map((c) => {
          const same =
            !c.text ||
            String(c.label).trim().toLowerCase() ===
              String(c.text).trim().toLowerCase();
          return (
            <li key={c.label} className="flex gap-3 py-0.5">
              {!same && (
                <span className="w-5 shrink-0 font-mono font-bold text-slate-700">
                  {c.label}
                </span>
              )}
              <span className="text-slate-800">{same ? c.label : c.text}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HeadingsList({ choices }: { choices: { label: string; text: string }[] }) {
  return (
    <div className="border border-slate-800 bg-white">
      <div className="border-b border-slate-800 bg-slate-50 px-4 py-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900">
          List of Headings
        </span>
      </div>
      <ul className="px-4 py-3 text-[16px] leading-relaxed text-slate-800">
        {choices.map((c) => (
          <li key={c.label} className="flex gap-3 py-0.5">
            <span className="w-6 shrink-0 font-mono font-bold text-slate-700">{c.label}</span>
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
  const isEmpty = !url || errored;
  // Only wrap with admin upload when we have a real slot (drills used to pass "").
  // Empty drop-zones always show Upload so admins don't have to hunt for hover controls.
  const wrap = (node: React.ReactNode) =>
    slotId ? (
      <AdminImageSlot
        slotId={slotId}
        alwaysShowControls={isEmpty}
        allowDelete={!isEmpty}
      >
        {node}
      </AdminImageSlot>
    ) : (
      <>{node}</>
    );

  if (isEmpty) {
    const emptyLabel =
      slotId && emptyText.includes("refer to the audio")
        ? "[Map image not available — upload or refer to the audio]"
        : emptyText;
    return wrap(
      <div className="rounded-xl border border-dashed border-border bg-secondary/20 px-4 py-10 text-center text-[11px] text-muted-foreground min-h-[120px] flex items-center justify-center">
        {emptyLabel}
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
  layout = DEFAULT_LAYOUT_PROFILE,
}: QuestionRendererProps) {
  const [openExplain, setOpenExplain] = useState<number | null>(null);

  const handleToggleExplain = useCallback((qNum: number) => {
    setOpenExplain((prev) => {
      const next = prev === qNum ? null : qNum;
      onExplainRequest?.(next);
      return next;
    });
  }, [onExplainRequest]);

  /** Per-question chrome the drag-and-drop matching UI renders on each row. */
  const matchingChrome: MatchingChrome = {
    activeQuestion,
    setActiveQuestion,
    registerQuestionRef,
    markedQuestions,
    onToggleMark,
    openExplain,
    onToggleExplain: handleToggleExplain,
  };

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

  const groupTitleStyle = parseStyledTitle(group.title ?? "");
  const groupTitle = groupTitleStyle.text.trim();
  const forceCenterTitle =
    groupTitleStyle.align === "left" || groupTitleStyle.align === "right"
      ? false
      : group.layout?.centerTitle === true ||
        groupTitleStyle.align === "center";
  // Legacy/OCR aliases that still appear in some imported JSON.
  // Keep in sync with scripts/cambridge/lib/schema.mjs TYPE_ALIASES.
  const renderType = resolveRenderType(group.type);

  // Paper titles for notes/tables/summaries live *inside* the bordered skeleton
  // (Cambridge 15 T1 Q1–4: "The nutmeg tree and fruit"), not under instructions.
  // Matching list titles (e.g. "Dolphins", "Action") live on the choices pool.
  const titleInsideContextBox =
    !!groupTitle &&
    ((!!group.context &&
      hasAnswerBlank(group.context) &&
      (renderType === "note_completion" ||
        renderType === "form_completion" ||
        renderType === "table_completion" ||
        renderType === "summary_completion" ||
        renderType === "flow_chart_completion")) ||
      renderType === "matching_features" ||
      renderType === "matching_headings" ||
      renderType === "matching_sentence_endings");

  const Heading = (
    <div className="space-y-1">
      <h4 className={CD_TITLE}>
        Questions {group.range[0]}&ndash;{group.range[1]}
      </h4>
      <p className={cn(CD_BODY, "whitespace-pre-line")}>
        {renderInstructions(group.instructions)}
      </p>
      {group.wordLimit && !hasWordLimitInInstructions && (
        <p className={cn(CD_BODY, "font-bold uppercase")}>{group.wordLimit}</p>
      )}
      {/* Only when there is no context/choices box to host the title. */}
      {groupTitle && !titleInsideContextBox && (
        <h5
          className={cn(
            "pt-2 w-full",
            CD_TITLE,
            // Center only when opted in — otherwise flush with the questions.
            forceCenterTitle && "flex justify-center text-center",
            styledTitleClass(groupTitleStyle),
          )}
        >
          {groupTitle}
        </h5>
      )}
    </div>
  );

  switch (renderType) {
    case "true_false_not_given":
    case "yes_no_not_given": {
      const options =
        renderType === "true_false_not_given"
          ? (["TRUE", "FALSE", "NOT GIVEN"] as const)
          : (["YES", "NO", "NOT GIVEN"] as const);
      return (
        <div className="space-y-4">
          {Heading}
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

    case "matching_headings": {
      const choices = group.choices ?? [];
      if (choices.length > 0) {
        return (
          <div className="space-y-4">
            {Heading}
            <MatchingDragDrop
              variant="headings"
              choices={choices}
              // Books label the rows "Paragraph A", "Paragraph B"… only in the
              // instructions, so derive the label when the item has no prompt.
              items={group.items.map((item) => ({
                ...item,
                prompt:
                  item.prompt && !hasAnswerBlank(item.prompt)
                    ? item.prompt
                    : `Paragraph ${String.fromCharCode(64 + (item.number - group.range[0] + 1))}`,
              }))}
              poolTitle={groupTitle || "List of Headings"}
              answers={answers}
              onAnswer={onAnswer}
              submitted={submitted}
              correctAnswers={correctAnswers}
              allowReuse={false}
              chrome={matchingChrome}
            />
          </div>
        );
      }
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
                      className={answerSelectCls({ submitted, ok: isAnswerCorrect(answers[item.number], correctAnswers[item.number]), width: "flex-1" })}
                    >
                      <option value="">Choose…</option>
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
        // Book wording: "paragraphs A–G" vs "sections A–F" (C18 P3).
        const unitWord = /\bsections?\b/i.test(group.instructions ?? "")
          ? "Section"
          : "Paragraph";
        // Blank-marker prompts fall through to the word-bank renderer below,
        // which has no drag-and-drop equivalent.
        const anyBlankPrompt = group.items.some((item) => hasAnswerBlank(item.prompt));
        // Blank-marker prompts have no grid equivalent — they stay a word bank.
        if (anyBlankPrompt) {
          return (
            <div className="space-y-4">
              {Heading}
              <div className="space-y-2.5">
                {group.items.map((item) => (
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
                ))}
              </div>
            </div>
          );
        }
        return (
          <div className="space-y-4">
            {Heading}
            {/* Same grid as matching_features — the paragraph letters are the
                column heads, so there is no legend to print underneath. */}
            <CdMatchingGrid
              items={group.items}
              choices={paraLabels.map((label) => ({ label, text: "" }))}
              answers={answers}
              onAnswer={onAnswer}
              submitted={submitted}
              correctAnswers={correctAnswers}
              activeQuestion={activeQuestion}
              setActiveQuestion={setActiveQuestion}
              registerQuestionRef={registerQuestionRef}
              markedQuestions={markedQuestions}
              onToggleMark={onToggleMark}
              openExplain={openExplain}
              onToggleExplain={handleToggleExplain}
              legendTitle={`${unitWord}s`}
            />
          </div>
        );
      }
      // Listening Matching with choices — share matching_features table UI.
    }
    // falls through

    case "matching_features": {
      const choices = group.choices ?? [];
      // No pool at all (bad seed data) — nothing to build a grid from.
      if (choices.length === 0) {
        return (
          <div className="space-y-4">
            {Heading}
            <div className="space-y-2.5">
              {group.items.map((item) => (
                <QuestionShell {...shellProps(item.number)} key={item.number}>
                  <p className={CD_BODY}>{item.prompt}</p>
                </QuestionShell>
              ))}
            </div>
          </div>
        );
      }
      return (
        <div className="space-y-4">
          {Heading}
          <CdMatchingGrid
            items={group.items}
            choices={choices}
            answers={answers}
            onAnswer={onAnswer}
            submitted={submitted}
            correctAnswers={correctAnswers}
            activeQuestion={activeQuestion}
            setActiveQuestion={setActiveQuestion}
            registerQuestionRef={registerQuestionRef}
            markedQuestions={markedQuestions}
            onToggleMark={onToggleMark}
            openExplain={openExplain}
            onToggleExplain={handleToggleExplain}
            legendTitle={groupTitle || undefined}
            legendTitleClassName={styledTitleClass(groupTitleStyle)}
          />
        </div>
      );
    }

    case "matching_sentence_endings": {
      const choices = group.choices ?? [];
      if (choices.length === 0) {
        return (
          <div className="space-y-4">
            {Heading}
            <div className="space-y-2.5">
              {group.items.map((item) => (
                <QuestionShell {...shellProps(item.number)} key={item.number}>
                  <p className={CD_BODY}>{item.prompt}</p>
                </QuestionShell>
              ))}
            </div>
          </div>
        );
      }
      // "Choose the correct answer and move it into the gap" — the paper says
      // move, and so does the player: a dashed gap per sentence, endings as
      // chips underneath.
      return (
        <div className="space-y-4">
          {Heading}
          <MatchingDragDrop
            variant="features"
            choices={choices}
            items={group.items}
            poolTitle="List of Endings"
            answers={answers}
            onAnswer={onAnswer}
            submitted={submitted}
            correctAnswers={correctAnswers}
            allowReuse={false}
            chrome={matchingChrome}
          />
        </div>
      );
    }

    case "multiple_choice": {
      return (
        <div
          className={cn(
            "space-y-4",
            // Same paper column as CD — centered titles sit over the questions.
            forceCenterTitle && "max-w-[42rem]",
          )}
        >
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
                    <p className={CD_BODY}>{extractStem(item.prompt, opts)}</p>
                    <div className="mt-1">
                      {opts.length > 0 ? (
                        opts.map((opt) => {
                          const selected = val === opt.label;
                          const isRight =
                            submitted &&
                            isAnswerCorrect(opt.label, correctAnswers[item.number]);
                          return (
                            <CdOptionRow
                              key={opt.label}
                              type="radio"
                              name={`q-${item.number}`}
                              checked={selected}
                              onChange={() => onAnswer(item.number, opt.label)}
                              disabled={submitted}
                              optionLabel={opt.label}
                              showLabel={submitted}
                              text={opt.text}
                              state={
                                submitted && isRight
                                  ? "right"
                                  : submitted && selected
                                    ? "wrong"
                                    : undefined
                              }
                            />
                          );
                        })
                      ) : (
                        <div className="mt-2">
                          <TextInput
                            qNum={item.number}
                            value={val}
                            onChangeValue={(v) => onAnswer(item.number, v)}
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
      // The key mirrors one array across every number in the range, so any
      // question in the group carries the full set of accepted labels.
      const correctLabels = new Set(
        Array.from({ length: expectedCount }, (_, i) => correctAnswers[group.range[0] + i])
          .flatMap((v) => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []))
          .map((s) => s.trim().toUpperCase()),
      );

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
            className="group/q flex gap-2 px-2 py-1 -mx-2 transition-colors"
          >
            <CdQuestionNumber
              label={
                <>
                  {group.range[0]}&ndash;{group.range[1]}
                </>
              }
              active={
                activeQuestion >= group.range[0] && activeQuestion <= group.range[1]
              }
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  {first?.prompt && <p className={CD_BODY}>{first.prompt}</p>}
                  <div className="mt-1">
                    {opts.map((opt) => {
                      const checked = selected.includes(opt.label);
                      const isRight = submitted && correctLabels.has(opt.label.trim().toUpperCase());
                      return (
                        <CdOptionRow
                          key={opt.label}
                          type="checkbox"
                          name={`q-${canonical}`}
                          checked={checked}
                          onChange={() => toggle(opt.label)}
                          disabled={submitted}
                          optionLabel={opt.label}
                          showLabel={submitted}
                          text={opt.text}
                          state={
                            submitted && isRight
                              ? "right"
                              : submitted && checked
                                ? "wrong"
                                : undefined
                          }
                        />
                      );
                    })}
                  </div>
                  {/* The real player shows no counter; ours appears only once
                      you start picking, because silently dropping the oldest
                      choice on an over-select is otherwise invisible. */}
                  {!submitted && selected.length > 0 && (
                    <p className="mt-1 text-[13px] text-[#767676]">
                      {selected.length} of {expectedCount} chosen
                    </p>
                  )}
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
            layout={layout}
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
    case "form_completion":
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
          {group.choices && group.choices.length > 0 && (
            <ChoicesPool choices={group.choices} title="Options" />
          )}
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
                layout={layout}
              />
            ) : (
              <h5 className="font-semibold text-slate-800">{group.context}</h5>
            )
          )}
          {/* Show items only when no context, context has no blanks, or items aren't covered in context */}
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
      // Some books put a short section title above the sentence list
      // (e.g. C18 "Urban farming in Paris") in `context` with no blanks.
      // Others embed the full gap text in `context` (blanks present) — then
      // ContextBlock is the answer surface and items only fill gaps not covered.
      const hasContext = !!group.context;
      const contextHasBlanks = hasContext && hasAnswerBlank(group.context!);
      const sectionTitle =
        (group.title ?? (hasContext && !contextHasBlanks ? group.context : null))
          ?.trim()
          ?.replace(/\*\*/g, "") ?? null;
      const contextCovered = contextHasBlanks
        ? contextCoveredNumbers(group.context!, group.range)
        : new Set<number>();
      const listItems = contextHasBlanks
        ? group.items.filter((it) => !contextCovered.has(it.number))
        : group.items;
      return (
        <div className="space-y-4">
          {Heading}
          {sectionTitle && !contextHasBlanks ? (
            <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 space-y-3">
              <h5 className="text-base font-bold text-center text-slate-900 dark:text-slate-100 tracking-tight">
                {sectionTitle}
              </h5>
              {listItems.length > 0 && (
                <div className="space-y-2.5">
                  {listItems.map((item) => (
                    <QuestionShell {...shellProps(item.number)} key={item.number}>
                      <p className="text-sm text-foreground leading-relaxed">
                        {renderItemPrompt(item.prompt, item.number, answers, onAnswer, submitted, correctAnswers)}
                      </p>
                    </QuestionShell>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {contextHasBlanks && (
                <ContextBlock
                  group={group}
                  answers={answers}
                  onAnswer={onAnswer}
                  submitted={submitted}
                  correctAnswers={correctAnswers}
                  registerQuestionRef={registerQuestionRef}
                  setActiveQuestion={setActiveQuestion}
                  layout={layout}
                />
              )}
              {listItems.length > 0 && (
                <div className="space-y-2.5">
                  {listItems.map((item) => (
                    <QuestionShell {...shellProps(item.number)} key={item.number}>
                      <p className="text-sm text-foreground leading-relaxed">
                        {renderItemPrompt(item.prompt, item.number, answers, onAnswer, submitted, correctAnswers)}
                      </p>
                    </QuestionShell>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      );
    }

    case "diagram_labeling": {
      // Prefer caller-resolved mapImageUrl (R2 / absolute). Raw group.imageUrl is
      // a fallback for exam pages that pass neither pre-resolved.
      const diagramUrl = mapImageUrl || group.imageUrl;
      const choices = group.choices ?? [];
      const hasChoices = choices.length > 0;
      const letterOptions = hasChoices
        ? choices.map((c) => c.label)
        : Array.from(
            new Set(
              group.items
                .map((it) => String(correctAnswers[it.number] ?? "").trim().toUpperCase())
                .filter((L) => /^[A-I]$/.test(L)),
            ),
          ).sort();

      return (
        <div className="space-y-5 w-full max-w-3xl mx-auto">
          <div className="text-left">{Heading}</div>
          <MapLabelingBlock
            url={diagramUrl}
            label="Diagram"
            emptyText="[Diagram image not available — hover to upload]"
            slotId={adminSlotId}
          />
          {hasChoices && (
            <ChoicesPool choices={choices} title="Options" />
          )}
          <div className="space-y-2.5 min-w-0 w-full">
            {group.items.map((item) => {
              const val = getAnswerString(answers, item.number);
              return (
                <QuestionShell {...shellProps(item.number)} key={item.number}>
                  {hasChoices ? (
                    <div className="space-y-2">
                      <p className="text-sm text-foreground leading-relaxed">
                        {item.prompt}
                      </p>
                      <select
                        value={val}
                        disabled={submitted}
                        onChange={(e) => onAnswer(item.number, e.target.value)}
                        className={answerSelectCls({ submitted, ok: isAnswerCorrect(answers[item.number], correctAnswers[item.number]), width: "w-full max-w-[11rem]" })}
                      >
                        <option value="">Choose…</option>
                        {letterOptions.map((L) => (
                          <option key={L} value={L}>
                            {L}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <p className="text-sm text-foreground leading-relaxed">
                      {renderItemPrompt(item.prompt, item.number, answers, onAnswer, submitted, correctAnswers)}
                    </p>
                  )}
                </QuestionShell>
              );
            })}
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
                      className={answerSelectCls({ submitted, ok: isAnswerCorrect(answers[item.number], correctAnswers[item.number]), width: "w-full max-w-[11rem]" })}
                    >
                      <option value="">Choose…</option>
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
  }
}
