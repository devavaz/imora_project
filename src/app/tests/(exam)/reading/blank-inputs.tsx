"use client";

import React from "react";
import { isAnswerCorrect, type AnswerValue } from "@/lib/scoring";
import {
  hasAnswerBlank,
  resolveBlankNumbers,
  stripRedundantBlankNumberLabel,
} from "./blank-resolve";

// Scoring logic lives in @/lib/scoring (pure + unit-tested); re-exported here
// so existing imports from this module keep working.
export { isAnswerCorrect } from "@/lib/scoring";
export type { AnswerValue } from "@/lib/scoring";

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
  const boxCls =
    "h-[23px] max-md:h-11 px-1.5 text-[15px] max-md:text-base font-bold leading-none";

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

  // Whether the node just pushed was an answer box — the text after one is
  // tightened against it (see `hugBox`).
  let afterBox = false;

  for (const blank of blanks) {
    const { qNum, explicit, index, length, partIndex, totalParts } = blank;
    if (index > lastIndex) {
      let preText = context.slice(lastIndex, index);
      // Strip redundant list labels that match the blank number (e.g. "4. 4_____",
      // "9 Sentence… 9_____") — the input placeholder already shows the number.
      if (explicit !== null) {
        preText = stripRedundantBlankNumberLabel(preText, explicit);
      }
      push(hugBox(preText, { afterBox, beforeBox: true }));
    }
    afterBox = qNum >= range[0] && qNum <= range[1];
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
    push(hugBox(context.slice(lastIndex), { afterBox, beforeBox: false }));
  }
  return nodes;
}

/**
 * Close the gap between an answer box and the punctuation that belongs to it.
 *
 * The source writes a gap as a word — "is made of 5_____ ." or "( 3_____ )" —
 * and the space that reads fine beside an underline leaves the full stop, the
 * closing bracket or the currency sign floating a word-space away from the box
 * (which already carries its own side margin). Only the whitespace touching
 * the box is dropped, and only when the neighbour is punctuation.
 */
function hugBox(
  text: string,
  { afterBox, beforeBox }: { afterBox: boolean; beforeBox: boolean },
): string {
  let out = text;
  if (afterBox) out = out.replace(/^[ \t]+(?=[.,;:!?)\]%’”])/, "");
  if (beforeBox) out = out.replace(/([(\[£$€‘“])[ \t]+$/, "$1");
  return out;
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

export function renderItemPrompt(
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
