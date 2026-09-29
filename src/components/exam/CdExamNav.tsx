"use client";

import React, { useCallback, useEffect, useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import type { AnswerValue } from "@/lib/scoring";
import { C, CD_FONT, hasAnswer } from "./cd-exam-shared";

export type CdPart = {
  number: number;
  /** Defaults to "Part {number}". */
  label?: string;
  range: [number, number];
  /** Replaces the "x of n" tally (Writing counts words, not blanks). */
  meta?: React.ReactNode;
};

export type CdExamNavProps = {
  parts: CdPart[];
  activePart: number;
  activeQuestion: number;
  answers: Record<number, AnswerValue>;
  marked?: Record<number, boolean>;
  submitted?: boolean;
  isCorrect?: (qNum: number) => boolean;
  onJumpToPart: (partNumber: number) => void;
  onJumpToQuestion: (qNum: number) => void;
  onPrev: () => void;
  onNext: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  /** Collapse parts to labelled chips (Writing's two long-form tasks). */
  hideNumbers?: boolean;
  /** Enables the Alt+F flag shortcut. Omit where there is nothing to flag. */
  onToggleMark?: (qNum: number) => void;
  /**
   * Far-right action block — submit before marking, results after.
   *
   * The player puts a bare tick here, and a bare tick is what we shipped: a
   * black square that read as decoration, not as the one control that ends the
   * paper. It carries its label and a live answered tally now, because guessing
   * wrong about this button costs a test taker their attempt.
   */
  review: {
    label: string;
    onClick: () => void;
    loading?: boolean;
    done?: boolean;
    /** When true the block stays inert (drills: wait until every question is answered). */
    disabled?: boolean;
    /** Second line under the label. Defaults to the answered tally; pass
     *  `null` to drop it (parts that are not question ranges). */
    hint?: React.ReactNode;
    /** Glyph in the badge. Defaults to a tick. */
    icon?: React.ReactNode;
  };
};

/* Measured column metrics. */
const CELL = 21; // per-question column (single-digit)
const CELL_WIDE = 26; // two-digit numbers widen the column to 26
const DASH_H = 3;
const LABEL_W = 101; // "Part N" cell inside an expanded part
const LABEL_PAD = 22;
const NUM_H = 27;

/**
 * The navigator. Parts spread edge to edge; only the active one expands into
 * numbered cells, with the answered-tick row above them.
 */
export function CdExamNav({
  parts,
  activePart,
  activeQuestion,
  answers,
  marked = {},
  submitted = false,
  isCorrect,
  onJumpToPart,
  onJumpToQuestion,
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
  hideNumbers = false,
  onToggleMark,
  review,
}: CdExamNavProps) {
  /**
   * Keyboard navigation.
   *
   * An hour of moving between forty questions with nothing but the mouse is a
   * poor deal for anyone practising daily. Alt is the modifier because the exam
   * body is full of text inputs and the reading divider already answers to bare
   * arrow keys.
   *
   * Held back while a gate or confirmation is up: those overlays cover the
   * paper, and moving underneath one is never what was meant.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (e.key === "ArrowLeft") {
        if (prevDisabled) return;
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight") {
        if (nextDisabled) return;
        e.preventDefault();
        onNext();
      } else if (e.key === "f" || e.key === "F") {
        if (!onToggleMark) return;
        e.preventDefault();
        onToggleMark(activeQuestion);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPrev, onNext, prevDisabled, nextDisabled, onToggleMark, activeQuestion]);

  const answeredIn = useCallback(
    ([lo, hi]: [number, number]) => {
      let n = 0;
      for (let q = lo; q <= hi; q += 1) if (hasAnswer(answers[q])) n += 1;
      return n;
    },
    [answers],
  );

  // Progress phrase for the action block's tooltip and accessible name. A
  // paper-wide tally is meaningless when the parts are not question ranges
  // (Writing counts words), so those callers pass their own hint — or `null`.
  const hint = useMemo(() => {
    if (review.hint !== undefined) return review.hint;
    if (hideNumbers) return null;
    if (review.done) return "View your score";
    let answered = 0;
    let total = 0;
    for (const part of parts) {
      answered += answeredIn(part.range);
      total += part.range[1] - part.range[0] + 1;
    }
    return `${answered} of ${total} answered`;
  }, [review.hint, review.done, hideNumbers, parts, answeredIn]);

  return (
    <footer
      className="relative z-20 flex h-[53.5px] shrink-0 bg-white max-md:h-auto max-md:flex-col max-md:pb-[env(safe-area-inset-bottom)]"
      style={{ fontFamily: CD_FONT }}
    >
      {/* Prev / next — parked above the rail on desktop; sit in the footer on phones.
          Writing's answer box fills the pane down to the rail, so there the
          floating pair would cover the word count; it sits in the rail instead. */}
      {!hideNumbers && (
        <div
          className="absolute flex max-md:static max-md:order-2 max-md:justify-end max-md:px-3 max-md:py-2"
          style={{ right: 32, bottom: 91, gap: 4 }}
        >
          <NavArrow
            label="Previous question"
            onClick={onPrev}
            disabled={prevDisabled}
            tone="secondary"
          >
            <ArrowLeft size={26} />
          </NavArrow>
          <NavArrow
            label="Next question"
            onClick={onNext}
            disabled={nextDisabled}
            tone="primary"
          >
            <ArrowRight size={26} />
          </NavArrow>
        </div>
      )}

      <div
        className="flex min-w-0 flex-1 items-end justify-between overflow-x-auto"
        style={{ paddingRight: 16 }}
      >
        {parts.map((part) => {
          const isActive = part.number === activePart;
          const label = part.label ?? `Part ${part.number}`;
          const [lo, hi] = part.range;
          const total = hi - lo + 1;

          if (!isActive || hideNumbers) {
            return (
              <button
                key={part.number}
                type="button"
                onClick={() => onJumpToPart(part.number)}
                aria-current={isActive ? "true" : undefined}
                className="flex shrink-0 items-center rounded px-1.5 transition-colors hover:bg-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1]"
                style={{ height: NUM_H, marginBottom: 12, gap: 10 }}
                title={`${label} — questions ${lo}–${hi}`}
              >
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: isActive ? 700 : 400,
                    color: C.ink,
                  }}
                >
                  {label}
                </span>
                <span style={{ fontSize: 15, color: C.inkMuted }}>
                  {part.meta ?? `${answeredIn(part.range)} of ${total}`}
                </span>
              </button>
            );
          }

          const nums = Array.from({ length: total }, (_, i) => lo + i);
          const cell = hi >= 10 ? CELL_WIDE : CELL;

          return (
            <div key={part.number} className="flex shrink-0 flex-col">
              {/* Tick row: one long segment over the label, one per question. */}
              <div className="flex" aria-hidden style={{ paddingTop: 1 }}>
                <span style={{ width: LABEL_W, padding: "0 2px" }}>
                  <span
                    className="block"
                    style={{ height: DASH_H, background: C.dash }}
                  />
                </span>
                {nums.map((q) => (
                  <span key={q} style={{ width: cell, padding: "0 1.75px" }}>
                    <span
                      className="block transition-colors"
                      style={{
                        height: DASH_H,
                        background: hasAnswer(answers[q]) ? C.dashOn : C.dash,
                      }}
                    />
                  </span>
                ))}
              </div>

              <div className="flex" style={{ marginTop: 11, marginBottom: 12 }}>
                <span
                  className="flex items-center font-bold"
                  style={{
                    width: LABEL_W,
                    height: NUM_H,
                    paddingLeft: LABEL_PAD,
                    fontSize: 15,
                  }}
                >
                  {label}
                </span>
                {nums.map((q) => {
                  const current = q === activeQuestion;
                  const wrong = submitted && isCorrect && !isCorrect(q);
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onJumpToQuestion(q)}
                      aria-current={current ? "true" : undefined}
                      className="relative inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1] max-md:!h-10 max-md:!min-w-9 max-md:!w-9"
                      style={{
                        width: cell,
                        height: NUM_H,
                        fontSize: 15,
                        fontWeight: current ? 700 : 400,
                        borderRadius: 2,
                        border: current
                          ? `2px solid ${C.current}`
                          : "2px solid transparent",
                        color: submitted
                          ? wrong
                            ? "#c1121f"
                            : "#177245"
                          : C.ink,
                      }}
                      title={`Question ${q}${marked[q] ? " — flagged for review" : ""}`}
                    >
                      {q}
                      {marked[q] && (
                        <span
                          className="absolute rounded-full"
                          style={{
                            top: 1,
                            right: 0,
                            width: 6,
                            height: 6,
                            background: "#e8a33d",
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {hideNumbers && (
        <div className="flex shrink-0 items-center gap-1 pr-3 max-md:justify-end max-md:px-3 max-md:py-2">
          <NavArrow
            label="Previous part"
            onClick={onPrev}
            disabled={prevDisabled}
            tone="secondary"
            size={40}
          >
            <ArrowLeft size={20} />
          </NavArrow>
          <NavArrow
            label="Next part"
            onClick={onNext}
            disabled={nextDisabled}
            tone="primary"
            size={40}
          >
            <ArrowRight size={20} />
          </NavArrow>
        </div>
      )}

      {/* The action block, flush to the right and bottom edges. Icon only, as in
          the player — the ring around the glyph is the one addition, so it
          reads as a control rather than as a black corner of the chrome. The
          label and the answered tally live in its tooltip and its `aria-label`. */}
      <button
        type="button"
        onClick={review.onClick}
        disabled={review.loading || review.disabled}
        className={cn(
          "flex shrink-0 items-center justify-center transition-colors",
          "disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#568dc1]",
          "max-md:min-h-12 max-md:w-full",
          !review.done && !review.disabled && "hover:bg-[#2f2f2f]",
          review.done && "hover:bg-[#d6d6d6]",
        )}
        style={{
          width: 68,
          background: review.done
            ? "#e3e3e3"
            : review.disabled
              ? C.tickBg
              : C.next,
          color: review.done || review.disabled ? C.tickIcon : "#ffffff",
        }}
        title={
          review.disabled
            ? "Answer every question to submit"
            : hint
              ? `${review.label} — ${hint}`
              : review.label
        }
        aria-label={hint ? `${review.label}, ${hint}` : review.label}
      >
        <span
          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full"
          style={{
            background:
              review.done || review.disabled ? "#ffffff" : "rgba(255,255,255,0.16)",
          }}
          aria-hidden
        >
          {review.loading ? (
            <span
              className="animate-spin rounded-full border-2 border-current border-t-transparent"
              style={{ width: 16, height: 16 }}
            />
          ) : (
            review.icon ?? <Check size={18} />
          )}
        </span>
      </button>
    </footer>
  );
}

function NavArrow({
  label,
  onClick,
  disabled,
  tone,
  size = 55,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone: "primary" | "secondary";
  size?: number;
  children: React.ReactNode;
}) {
  const bg =
    tone === "primary"
      ? disabled
        ? "#9a9a9a"
        : C.next
      : disabled
        ? C.prevDisabled
        : C.prev;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="inline-flex items-center justify-center text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#568dc1] focus-visible:ring-offset-2 disabled:cursor-not-allowed"
      style={{ width: size, height: size, borderRadius: 6, background: bg }}
    >
      {children}
    </button>
  );
}

