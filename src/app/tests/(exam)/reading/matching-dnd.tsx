"use client";

/**
 * Drag-and-drop answering for the three matching drill types
 * (`matching_headings`, `matching_information`, `matching_features`).
 *
 * Drills only — the full exam keeps its <select> rows so the timed test stays
 * identical to the real computer-delivered IELTS interface.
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
import { GripVertical, RotateCcw, X } from "lucide-react";
import type { Choice, QuestionItem } from "@/data/cambridge/types";
import { isAnswerCorrect, type AnswerValue } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { ExplainPanel, FlagButton, ReviewIcon } from "./question-chrome";
import { useChipDrag, type ChipSource, type ChipTarget } from "./use-chip-drag";

/**
 * How the palette and rows are shaped:
 * - `headings`  — long roman-numeral headings, short row labels ("Paragraph B").
 * - `features`  — lettered options, long statements as row labels.
 * - `letters`   — bare paragraph/section letters, long statements as row labels.
 */
export type MatchingVariant = "headings" | "features" | "letters";

export interface MatchingChrome {
  activeQuestion: number;
  setActiveQuestion: (qNum: number) => void;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  markedQuestions: Record<number, boolean>;
  onToggleMark: (qNum: number) => void;
  openExplain: number | null;
  onToggleExplain: (qNum: number) => void;
}

export interface MatchingDragDropProps {
  variant: MatchingVariant;
  choices: Choice[];
  items: QuestionItem[];
  poolTitle: string;
  poolTitleClassName?: string;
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
  poolTitleClassName,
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
  const compactPool = variant === "letters";

  return (
    <div className="space-y-4">
      {/* ── Palette ─────────────────────────────────────────────────────── */}
      <div
        data-chip-pool=""
        onClick={handlePoolActivate}
        className={cn(
          "border border-slate-800 bg-white transition-shadow",
          // Long heading banks stay in reach while the rows scroll past.
          !compactPool && "lg:sticky lg:top-0 lg:z-20",
          drag?.over?.kind === "pool" && drag.source.kind === "slot"
            ? "ring-2 ring-brand-glow"
            : "",
        )}
      >
        <div className="flex items-center gap-2 border-b border-slate-800 bg-slate-50 px-4 py-2">
          <h5
            className={cn(
              "flex-1 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900",
              poolTitleClassName,
            )}
          >
            {poolTitle}
          </h5>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
            {placedCount}/{items.length}
          </span>
          {!submitted && placedCount > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                clearAll();
              }}
              className="shrink-0 inline-flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800"
              title="Clear every answer in this group"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        <div
          className={cn(
            "px-3 py-3",
            compactPool ? "flex flex-wrap gap-2" : "space-y-1.5",
            !compactPool && "max-h-[36vh] overflow-y-auto lg:max-h-[40vh]",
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
                compact={compactPool}
                consumed={consumed}
                placedAt={at}
                picked={isPicked}
                dragging={isDragging}
                disabled={submitted}
                onPointerDown={(e) => startDrag(e, choice.label, { kind: "pool" })}
                onActivate={() => handleChipActivate(choice.label)}
              />
            );
          })}
        </div>

        {!submitted && (
          <p className="border-t border-slate-200 px-4 py-1.5 text-[11px] leading-relaxed text-slate-500">
            {picked
              ? "Now choose a question below."
              : "Drag an option onto a question — or tap it, then tap the question."}
          </p>
        )}
      </div>

      {/* ── Question rows ───────────────────────────────────────────────── */}
      <div className={variant === "headings" ? "space-y-1" : "space-y-2.5"}>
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
                "-mx-2 rounded-md px-2 py-2 transition-colors",
                wrong
                  ? "bg-rose-50/50"
                  : submitted
                    ? "bg-emerald-50/40"
                    : chrome.activeQuestion === item.number
                      ? "bg-slate-50"
                      : "",
              )}
            >
              <div
                className={cn(
                  "flex gap-3",
                  variant === "headings" ? "items-center" : "items-start",
                )}
              >
                <span className="shrink-0 inline-flex h-6 w-6 items-center justify-center border border-rose-500 font-mono text-xs leading-none text-slate-900">
                  {item.number}
                </span>

                <div
                  className={cn(
                    "min-w-0 flex-1",
                    variant === "headings" ? "flex items-center gap-3" : "space-y-2",
                  )}
                >
                  <p
                    className={cn(
                      "text-sm leading-relaxed text-slate-900",
                      variant === "headings" && "w-24 shrink-0 font-medium",
                    )}
                  >
                    {label}
                  </p>
                  <AnswerSlot
                    qNum={item.number}
                    value={value}
                    choice={value ? choiceByLabel.get(value) : undefined}
                    variant={variant}
                    badgeCls={badgeCls}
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

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {drag && <DragGhost drag={drag} choice={choiceByLabel.get(drag.label)} variant={variant} />}
    </div>
  );
}

/** One option in the palette. Root is a button so Tab + Enter picks it up. */
function PaletteChip({
  choice,
  variant,
  badgeCls,
  compact,
  consumed,
  placedAt,
  picked,
  dragging,
  disabled,
  onPointerDown,
  onActivate,
}: {
  choice: Choice;
  variant: MatchingVariant;
  badgeCls: string;
  compact: boolean;
  consumed: boolean;
  placedAt: number[];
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
      disabled={disabled}
      aria-pressed={picked}
      onPointerDown={onPointerDown}
      onClick={onActivate}
      className={cn(
        "group relative flex w-full items-start gap-1.5 rounded-md border px-1.5 py-1.5 text-left text-[13px] leading-snug transition-all",
        compact && "w-auto min-w-[3.25rem] items-center justify-center px-2",
        dragging
          ? "border-dashed border-slate-300 bg-slate-50 text-slate-400 opacity-50"
          : picked
            ? "border-brand-primary bg-brand-surface text-slate-900 shadow-[0_2px_10px_var(--brand-glow)]"
            : // Already placed and this type forbids reuse: dimmed, but still
              // draggable so the answer can be moved without clearing it first.
              consumed
              ? "border-dashed border-slate-200 bg-slate-50/70 text-slate-400 hover:border-slate-400 hover:text-slate-600"
              : "border-slate-300 bg-white text-slate-800 hover:border-slate-500 hover:bg-slate-50 active:scale-[0.99]",
        !disabled && "cursor-grab",
      )}
    >
      {!compact && (
        <span
          data-chip-grip
          aria-hidden
          className="mt-[1px] shrink-0 touch-none text-slate-300 transition-colors group-hover:text-slate-500"
        >
          <GripVertical className="h-4 w-4" />
        </span>
      )}
      <span
        data-chip-grip={compact ? "" : undefined}
        className={cn(
          "shrink-0 font-mono text-[13px] font-bold",
          compact && "touch-none",
          badgeCls,
          picked ? "text-brand-wine" : consumed ? "text-slate-400" : "text-slate-700",
        )}
      >
        {choice.label}
      </span>
      {showText && <span className="min-w-0 flex-1">{choice.text}</span>}
      {placedAt.length > 0 && (
        <span
          className="ml-auto shrink-0 self-center rounded-full bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] leading-none text-slate-600"
          title={`Used in question ${placedAt.join(", ")}`}
        >
          {variant === "letters" || placedAt.length > 1
            ? `×${placedAt.length}`
            : `Q${placedAt[0]}`}
        </span>
      )}
    </button>
  );
}

/** The drop target on a question row: empty well, or the chip that landed in it. */
function AnswerSlot({
  qNum,
  value,
  choice,
  variant,
  badgeCls,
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
  const width = variant === "letters" ? "w-full sm:max-w-[13rem]" : "w-full";

  return (
    <div className={cn("relative", width)}>
      <button
        type="button"
        data-chip-slot={qNum}
        disabled={submitted}
        onPointerDown={value ? onPointerDown : undefined}
        onClick={onActivate}
        aria-label={
          value
            ? `Question ${qNum}, answer ${value}. Activate to move it.`
            : `Question ${qNum}, no answer yet. Activate to place the selected option.`
        }
        className={cn(
          "flex min-h-[2.25rem] w-full items-start gap-1.5 rounded-[3px] border px-2 py-1.5 text-left text-[13px] leading-snug transition-all",
          value ? "pr-7" : "",
          submitted
            ? ok
              ? "border-emerald-500 bg-emerald-50 text-emerald-900"
              : "border-rose-500 bg-rose-50 text-rose-900"
            : dragging
              ? "border-dashed border-slate-300 bg-slate-50 text-slate-400"
              : isTarget
                ? "scale-[1.01] border-brand-primary bg-brand-surface text-slate-900 shadow-[0_2px_12px_var(--brand-glow)]"
                : lifted
                  ? "border-dashed border-brand-primary bg-brand-surface/60 text-slate-500"
                  : value
                    ? "cursor-grab border-slate-400 bg-white text-slate-900 hover:border-slate-600"
                    : armed
                      ? "border-dashed border-brand-primary bg-brand-surface/50 text-slate-500 hover:bg-brand-surface"
                      : "border-dashed border-slate-300 bg-slate-50/70 text-slate-400 hover:border-slate-400 hover:bg-slate-100/70",
        )}
      >
        {value ? (
          <>
            {variant !== "letters" && !submitted && (
              <span data-chip-grip aria-hidden className="mt-[1px] shrink-0 touch-none opacity-40">
                <GripVertical className="h-4 w-4" />
              </span>
            )}
            <span
              data-chip-grip={variant === "letters" ? "" : undefined}
              className={cn(
                "shrink-0 font-mono text-[13px] font-bold",
                variant === "letters" && "touch-none",
                badgeCls,
              )}
            >
              {value}
            </span>
            {showText && <span className="min-w-0 flex-1">{choice!.text}</span>}
          </>
        ) : (
          <span className="self-center italic">
            {armed ? "Place here" : isTarget ? "Drop here" : "Drop an option here"}
          </span>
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
          className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700"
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
      className="flex items-start gap-1.5 rounded-md border border-brand-primary bg-white px-2 py-1.5 text-[13px] leading-snug text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,0.22)] rotate-[-1.5deg]"
    >
      <span className={cn("shrink-0 font-mono text-[13px] font-bold text-brand-wine", badgeWidth(variant))}>
        {drag.label}
      </span>
      {showText && <span className="min-w-0 flex-1">{choice!.text}</span>}
    </div>,
    document.body,
  );
}
