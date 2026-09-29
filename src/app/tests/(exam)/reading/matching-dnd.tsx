"use client";

/**
 * Drag-and-drop answering for the question types the real player answers by
 * dragging: `matching_headings`, `matching_sentence_endings`, and summary
 * completion from a list of words.
 *
 * Shaped after the test-day player: the questions come first, each with a
 * dashed drop box (blue while it is the current question), and the options sit
 * underneath as a wrapped row of plain bordered chips. No panel, no titles, no
 * counters — the paper has none of those.
 *
 * Three equivalent ways to answer, so nothing depends on being able to drag:
 *   1. Drag a chip from the palette onto a question slot (mouse anywhere on the
 *      chip, touch from the grip handle).
 *   2. Tap/click a chip to pick it up, then tap the slot. Picking up a filled
 *      slot works the same way, which is how you move or swap answers.
 *   3. Keyboard — every chip and slot is a real button, so Tab + Enter does the
 *      same thing as a tap, narrated through an aria-live region.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowCounterClockwise,
  X,
} from "@phosphor-icons/react";
import type { Choice, QuestionItem } from "@/data/cambridge/types";
import { isAnswerCorrect, type AnswerValue } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { CD_BODY, ExplainPanel, FlagButton, ReviewIcon } from "./question-chrome";
import { useChipDrag, type ChipSource, type ChipTarget } from "./use-chip-drag";

/**
 * How the palette and rows are shaped:
 * - `headings`  — long roman-numeral headings, short row labels ("Paragraph B").
 * - `features`  — text options, long statements as row labels.
 * - `endings`   — lettered sentence endings, long statements as row labels.
 * - `letters`   — bare paragraph/section letters, long statements as row labels.
 */
export type MatchingVariant = "headings" | "features" | "endings" | "letters";

export interface MatchingChrome {
  activeQuestion: number;
  setActiveQuestion: (qNum: number) => void;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  markedQuestions: Record<number, boolean>;
  onToggleMark: (qNum: number) => void;
  openExplain: number | null;
  onToggleExplain?: (qNum: number) => void;
}

export interface MatchingDragDropProps {
  variant: MatchingVariant;
  choices: Choice[];
  items: QuestionItem[];
  poolTitle: string;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  /** Whether one option may fill several slots (IELTS "NB you may use any letter more than once"). */
  allowReuse: boolean;
  chrome: MatchingChrome;
}

function answerOf(answers: Record<number, AnswerValue>, qNum: number): string {
  const v = answers[qNum];
  return typeof v === "string" ? v : "";
}

/** Roman numerals need more room than "A"; bare letters need almost none. */
function badgeWidth(variant: MatchingVariant): string {
  return variant === "headings" ? "min-w-[1.75rem]" : "min-w-[1.1rem]";
}

export function MatchingDragDrop({
  variant,
  choices,
  items,
  poolTitle,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  allowReuse,
  chrome,
}: MatchingDragDropProps) {
  const [picked, setPicked] = useState<{ label: string; source: ChipSource } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const choiceByLabel = useMemo(() => {
    const map = new Map<string, Choice>();
    for (const c of choices) map.set(c.label, c);
    return map;
  }, [choices]);

  /** Question numbers currently holding each option label, in row order. */
  const placements = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const item of items) {
      const val = answerOf(answers, item.number);
      if (!val) continue;
      const list = map.get(val);
      if (list) list.push(item.number);
      else map.set(val, [item.number]);
    }
    return map;
  }, [answers, items]);

  const placedCount = useMemo(
    () => items.filter((i) => answerOf(answers, i.number)).length,
    [answers, items],
  );

  const describe = useCallback(
    (label: string) => {
      const text = choiceByLabel.get(label)?.text;
      return text && text.trim().toLowerCase() !== label.trim().toLowerCase()
        ? `${label} — ${text}`
        : label;
    },
    [choiceByLabel],
  );

  /**
   * The single place answers change, shared by drag-drop, tap-to-place and
   * keyboard. Slot → slot swaps; palette → slot moves the chip when the type
   * forbids reuse; anything → palette clears the slot it came from.
   */
  const applyDrop = useCallback(
    (label: string, source: ChipSource, target: ChipTarget) => {
      if (submitted || !target) return;

      if (target.kind === "pool") {
        if (source.kind === "slot") {
          onAnswer(source.qNum, "");
          setAnnouncement(`${describe(label)} returned to the list.`);
        }
        return;
      }

      const qNum = target.qNum;
      if (source.kind === "slot" && source.qNum === qNum) return;
      const displaced = answerOf(answers, qNum);

      if (source.kind === "slot") {
        // Swap: whatever was sitting in the target moves to the vacated slot
        // (an empty string when it was blank, i.e. a plain move).
        onAnswer(source.qNum, displaced);
        onAnswer(qNum, label);
        setAnnouncement(
          displaced
            ? `Swapped question ${source.qNum} and question ${qNum}.`
            : `${describe(label)} moved to question ${qNum}.`,
        );
        return;
      }

      if (!allowReuse) {
        const previous = placements.get(label)?.find((n) => n !== qNum);
        if (previous !== undefined) onAnswer(previous, "");
      }
      onAnswer(qNum, label);
      setAnnouncement(`${describe(label)} placed in question ${qNum}.`);
    },
    [allowReuse, answers, describe, onAnswer, placements, submitted],
  );

  const { drag, startDrag, suppressClickRef } = useChipDrag({
    onDrop: applyDrop,
    // Dragging supersedes a pending tap-to-place selection.
    onDragStart: () => setPicked(null),
    disabled: submitted,
  });

  // Escape puts a picked-up chip back down — the way out for anyone who armed
  // a chip and then changed their mind without clicking a slot.
  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setPicked(null);
      setAnnouncement("Selection cancelled.");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked]);

  const handleChipActivate = useCallback(
    (label: string) => {
      if (submitted) return;
      if (suppressClickRef.current) return;
      setPicked((prev) => {
        if (prev && prev.source.kind === "pool" && prev.label === label) {
          setAnnouncement(`${describe(label)} put down.`);
          return null;
        }
        setAnnouncement(`${describe(label)} picked up. Choose a question to place it in.`);
        return { label, source: { kind: "pool" } };
      });
    },
    [describe, submitted, suppressClickRef],
  );

  const handleSlotActivate = useCallback(
    (qNum: number) => {
      if (submitted) return;
      if (suppressClickRef.current) return;
      chrome.setActiveQuestion(qNum);
      if (picked) {
        applyDrop(picked.label, picked.source, { kind: "slot", qNum });
        setPicked(null);
        return;
      }
      // Nothing in hand: lift whatever is in this slot so it can be moved.
      const current = answerOf(answers, qNum);
      if (!current) {
        setAnnouncement("Pick an option from the list first.");
        return;
      }
      setPicked({ label: current, source: { kind: "slot", qNum } });
      setAnnouncement(`${describe(current)} lifted from question ${qNum}.`);
    },
    [answers, applyDrop, chrome, describe, picked, submitted, suppressClickRef],
  );

  // Clicks from the chips bubble up here too, so only a lifted slot answer
  // reacts — otherwise tapping a chip would immediately put it back down.
  const handlePoolActivate = useCallback(() => {
    if (submitted || picked?.source.kind !== "slot") return;
    applyDrop(picked.label, picked.source, { kind: "pool" });
    setPicked(null);
  }, [applyDrop, picked, submitted]);

  const clearAll = useCallback(() => {
    for (const item of items) if (answerOf(answers, item.number)) onAnswer(item.number, "");
    setPicked(null);
    setAnnouncement("All answers cleared.");
  }, [answers, items, onAnswer]);

  const badgeCls = badgeWidth(variant);
  // Bare-letter rows keep a 144px box; wordy endings/headings take the width.
  const slotWidth = variant === "letters" ? "w-[144px]" : "w-full";

  return (
    <div className="space-y-4">
      {/* ── Question rows ───────────────────────────────────────────────── */}
      <div className="space-y-3">
        {items.map((item) => {
          const value = answerOf(answers, item.number);
          const ok = isAnswerCorrect(answers[item.number], correctAnswers[item.number]);
          const wrong = submitted && !ok;
          const label = item.prompt?.trim() || `Question ${item.number}`;
          const isTarget =
            drag?.over?.kind === "slot" && drag.over.qNum === item.number;
          const lifted = picked?.source.kind === "slot" && picked.source.qNum === item.number;

          return (
            <div
              key={item.number}
              ref={(el) => chrome.registerQuestionRef(item.number, el)}
              onContextMenu={(e) => {
                e.preventDefault();
                chrome.onToggleMark(item.number);
              }}
              className={cn(
                "group/q -mx-2 px-2 py-1 transition-colors",
                wrong ? "bg-rose-50/50" : submitted ? "bg-emerald-50/40" : "",
              )}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className={CD_BODY}>{label}</p>
                  <AnswerSlot
                    qNum={item.number}
                    value={value}
                    choice={value ? choiceByLabel.get(value) : undefined}
                    variant={variant}
                    badgeCls={badgeCls}
                    width={slotWidth}
                    current={chrome.activeQuestion === item.number}
                    submitted={submitted}
                    ok={ok}
                    isTarget={isTarget}
                    lifted={lifted}
                    armed={!!picked && !lifted}
                    dragging={
                      drag?.source.kind === "slot" && drag.source.qNum === item.number
                    }
                    onPointerDown={(e) => {
                      if (!value) return;
                      startDrag(e, value, { kind: "slot", qNum: item.number });
                    }}
                    onActivate={() => handleSlotActivate(item.number)}
                    onClear={() => {
                      onAnswer(item.number, "");
                      setPicked(null);
                      setAnnouncement(`Question ${item.number} cleared.`);
                    }}
                  />
                </div>

                <ReviewIcon
                  qNum={item.number}
                  submitted={submitted}
                  correctAnswers={correctAnswers}
                  userAnswer={answers[item.number]}
                  explainOpen={chrome.openExplain === item.number}
                  onToggleExplain={chrome.onToggleExplain}
                />
                <FlagButton
                  qNum={item.number}
                  marked={!!chrome.markedQuestions[item.number]}
                  onToggleMark={chrome.onToggleMark}
                />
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

      {/* ── Option chips ────────────────────────────────────────────────── */}
      <div
        data-chip-pool=""
        onClick={handlePoolActivate}
        aria-label={poolTitle}
        className={cn(
          "group/pool flex flex-wrap items-start gap-2 pt-2",
          drag?.over?.kind === "pool" && drag.source.kind === "slot"
            ? "bg-[#f3f7fb]"
            : "",
        )}
      >
        {choices.map((choice) => {
          const at = placements.get(choice.label) ?? [];
          const consumed = !allowReuse && at.length > 0;
          const isPicked =
            picked?.source.kind === "pool" && picked.label === choice.label;
          const isDragging =
            drag?.source.kind === "pool" && drag.label === choice.label;
          return (
            <PaletteChip
              key={choice.label}
              choice={choice}
              variant={variant}
              badgeCls={badgeCls}
              consumed={consumed}
              picked={isPicked}
              dragging={isDragging}
              disabled={submitted}
              onPointerDown={(e) => startDrag(e, choice.label, { kind: "pool" })}
              onActivate={() => handleChipActivate(choice.label)}
            />
          );
        })}

        {/* Ours, not the paper's: a way out of a half-filled group. Stays
            invisible until the chip row is hovered. */}
        {!submitted && placedCount > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              clearAll();
            }}
            className="ml-1 inline-flex items-center gap-1 self-center px-1.5 py-0.5 text-[13px] text-[#767676] opacity-0 transition-opacity hover:text-black focus-visible:opacity-100 group-hover/pool:opacity-100"
            title="Clear every answer in this group"
          >
            <ArrowCounterClockwise className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      {!submitted && picked && (
        <p className="text-[13px] text-[#767676]">Now choose a question above.</p>
      )}

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {drag && <DragGhost drag={drag} choice={choiceByLabel.get(drag.label)} variant={variant} />}
    </div>
  );
}

/**
 * One option chip.
 *
 * On test day these are plain white rectangles with a hairline border and the
 * wording alone — square corners, no grip, no badge, no usage counter. The
 * whole chip is the drag handle for touch (`data-chip-grip`), because there is
 * no grip icon to aim at.
 */
function PaletteChip({
  choice,
  variant,
  badgeCls,
  consumed,
  picked,
  dragging,
  disabled,
  onPointerDown,
  onActivate,
}: {
  choice: Choice;
  variant: MatchingVariant;
  badgeCls: string;
  consumed: boolean;
  picked: boolean;
  dragging: boolean;
  disabled: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  onActivate: () => void;
}) {
  const showText =
    !!choice.text &&
    choice.text.trim().toLowerCase() !== choice.label.trim().toLowerCase();

  return (
    <button
      type="button"
      data-chip-grip=""
      disabled={disabled}
      aria-pressed={picked}
      onPointerDown={onPointerDown}
      onClick={onActivate}
      className={cn(
        "inline-flex touch-none items-center gap-1.5 border px-2 py-[3px] text-left text-[16px] leading-[22px] transition-colors",
        dragging
          ? "border-dashed border-[#c1c1c1] bg-white text-[#c1c1c1]"
          : picked
            ? "border-[#568cc3] bg-[#e9f1f8] text-black shadow-[0_0_0_1px_#568cc3]"
            : // Already placed and this type forbids reuse: greyed, but still
              // draggable so the answer can be moved without clearing it first.
              consumed
              ? "border-[#dcdcdc] bg-[#f6f6f6] text-[#a0a0a0] hover:text-[#767676]"
              : "border-[#767676] bg-white text-black hover:bg-[#e9e9e9]",
        !disabled && "cursor-grab",
      )}
    >
      {/* Keep the paper's labels for headings and sentence endings so the
          options match the instruction and answer key. */}
      {(!showText || (variant === "headings" || variant === "endings")) && (
        <span className={cn("shrink-0 text-center font-bold", badgeCls)}>
          {choice.label}
        </span>
      )}
      {showText && <span className="min-w-0">{choice.text}</span>}
    </button>
  );
}

/**
 * The drop target on a question row.
 *
 * Empty, it is a dashed box carrying the question number in bold — dashed blue
 * while it is the current question, dashed grey otherwise, which is exactly how
 * the player marks where you are. Filled, it becomes a solid box holding the
 * option, still draggable so answers can be moved or swapped.
 */
function AnswerSlot({
  qNum,
  value,
  choice,
  variant,
  badgeCls,
  width,
  current,
  submitted,
  ok,
  isTarget,
  lifted,
  armed,
  dragging,
  onPointerDown,
  onActivate,
  onClear,
}: {
  qNum: number;
  value: string;
  choice?: Choice;
  variant: MatchingVariant;
  badgeCls: string;
  width: string;
  current: boolean;
  submitted: boolean;
  ok: boolean;
  isTarget: boolean;
  lifted: boolean;
  armed: boolean;
  dragging: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  onActivate: () => void;
  onClear: () => void;
}) {
  const showText =
    !!choice?.text &&
    choice.text.trim().toLowerCase() !== choice.label.trim().toLowerCase();

  return (
    <div className={cn("relative", width)}>
      <button
        type="button"
        data-chip-slot={qNum}
        data-chip-grip=""
        disabled={submitted}
        onPointerDown={value ? onPointerDown : undefined}
        onClick={onActivate}
        aria-label={
          value
            ? `Question ${qNum}, answer ${value}. Activate to move it.`
            : `Question ${qNum}, no answer yet. Activate to place the selected option.`
        }
        className={cn(
          "flex min-h-[26px] w-full touch-none items-center gap-1.5 border px-2 py-[2px] text-left text-[16px] leading-[22px] transition-colors",
          value ? "pr-7" : "justify-center",
          submitted
            ? ok
              ? "border-emerald-600 bg-emerald-50 text-emerald-900"
              : "border-rose-600 bg-rose-50 text-rose-900"
            : dragging
              ? "border-dashed border-[#c1c1c1] bg-white text-[#c1c1c1]"
              : isTarget || armed
                ? "border-dashed border-[#568cc3] bg-[#e9f1f8] text-black"
                : lifted
                  ? "border-dashed border-[#568cc3] bg-white text-[#767676]"
                  : value
                    ? "cursor-grab border-[#535353] bg-white text-black hover:bg-[#e9e9e9]"
                    : current
                      ? "border-dashed border-[#568cc3] bg-white text-black"
                      : "border-dashed border-[#767676] bg-white text-black hover:bg-[#e9e9e9]",
        )}
      >
        {value ? (
          <>
            {(variant === "headings" || variant === "endings" || !showText) && (
              <span className={cn("shrink-0 text-center font-bold", badgeCls)}>
                {value}
              </span>
            )}
            {showText && <span className="min-w-0 flex-1">{choice!.text}</span>}
          </>
        ) : (
          // An empty box shows the question number, the way every other blank
          // in the player does.
          <span className="font-bold">{qNum}</span>
        )}
      </button>

      {value && !submitted && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClear();
          }}
          title={`Clear question ${qNum}`}
          aria-label={`Clear question ${qNum}`}
          className="absolute right-0.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center text-[#767676] opacity-0 transition-opacity hover:text-black focus-visible:opacity-100 group-hover/q:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

/** The chip that follows the pointer. Portalled so no scroll pane can clip it. */
function DragGhost({
  drag,
  choice,
  variant,
}: {
  drag: { label: string; x: number; y: number; offsetX: number; offsetY: number; width: number };
  choice?: Choice;
  variant: MatchingVariant;
}) {
  if (typeof document === "undefined") return null;
  const showText =
    !!choice?.text &&
    choice.text.trim().toLowerCase() !== choice.label.trim().toLowerCase();

  return createPortal(
    <div
      aria-hidden
      style={{
        position: "fixed",
        left: drag.x - drag.offsetX,
        top: drag.y - drag.offsetY,
        width: Math.min(drag.width, 380),
        pointerEvents: "none",
        zIndex: 9999,
      }}
      className="flex items-center gap-1.5 border border-[#568cc3] bg-white px-2 py-[3px] text-[16px] leading-[22px] text-black shadow-[0_6px_18px_rgba(15,23,42,0.18)]"
    >
      {(!showText || (variant === "headings" || variant === "endings")) && (
        <span className={cn("shrink-0 text-center font-bold", badgeWidth(variant))}>
          {drag.label}
        </span>
      )}
      {showText && <span className="min-w-0 flex-1">{choice!.text}</span>}
    </div>,
    document.body,
  );
}
