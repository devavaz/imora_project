"use client";

/**
 * Computer-delivered IELTS question surface — Reading and Listening both.
 *
 * A pixel reconstruction of the Inspera player's question pane, the counterpart
 * to `CdExamShell`'s frame. Measured off 2x screenshots of the real player at a
 * 1512 x 982 CSS page, so the next person can re-check the work rather than
 * re-guess it:
 *
 *   group heading   "Questions 1–7" bold 19/26, instruction 16/24 under it at
 *                   +12px split into paragraphs 14px apart (the TRUE / FALSE /
 *                   NOT GIVEN key as a two-column legend), handout title bold
 *                   17px at +20px, content at +28px
 *   answer box      144 x 23, square, 1px #535353, bold black, 2px #568cc3 ring
 *   note rows       16/24 solid — one `•` bullet every 24px at a 34px indent
 *   table           1px black grid, WHITE header row, bold first column
 *   flow chart      484px boxes, 1px black, solid black arrows between them,
 *                   word bank to the right, gaps are dashed drop targets
 *                   (only when `choices` exist — passage-fill charts fall
 *                   through to typed blanks)
 *   map / plan      image left, radio MATRIX right (rows x letter columns) —
 *                   not a dropdown, which is the single biggest tell
 *   choice rows     46px tall, 18px native radio/checkbox, visible A/B/C labels,
 *                   #e9e9e9 band on hover, #e3edf8 band on the row you chose
 *   question number bold in a 30px rounded box, #d4d4d4 at rest, #568cc3 on
 *                   the question you are on; questions 36px apart
 *
 * Types the player renders no differently from our default surface (matching,
 * TFNG, …) fall through to the shared `QuestionRenderer`.
 */

import React, { memo, useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Keyboard } from "@phosphor-icons/react";

import type { QuestionGroup, QuestionItem } from "@/data/cambridge/types";
import { cn } from "@/lib/utils";
import { canOptimizeExamImage } from "@/lib/exam-image";
import { parseStyledTitle, styledTitleClass } from "@/lib/title-style";
import { AdminImageSlot } from "@/components/AdminImageSlot";
// Import helpers from leaf modules — not the `reading-questions` barrel — so
// tree-shaking never pulls `QuestionRenderer` (and its view graph) into the
// initial CD chunk. ContextBlock is the common handout path; QuestionRenderer
// is fallthrough-only and loaded via `next/dynamic` below.
import { resolveRenderType } from "./reading/question-type";
import { GroupFigure, GroupFigureContext } from "./group-figure";
import { InstructionBlocks, renderInstructions } from "./reading/instructions";
import {
  contextCoveredNumbers,
  hasAnswerBlank,
  resolveBlankNumbers,
} from "./reading/blank-resolve";
import {
  extractStem,
  isAnswerCorrect,
  renderContextWithBlanks,
  type AnswerValue,
} from "./reading/blank-inputs";
import { parseFlowChartSteps } from "./reading/flow-chart-parse";
import { ContextBlock } from "./reading/context-block";
import { EvidenceToggle } from "./reading/question-chrome";
import {
  DEFAULT_LAYOUT_PROFILE,
  type LayoutProfile,
} from "@/data/cambridge/layout-profiles";

// Fallthrough for types this file renders no differently from the shared
// surface (matching, TFNG, …). Dynamic so flow-chart / matching-dnd / map
// view chunks stay out of the initial CD bundle.
const QuestionRenderer = dynamic(() =>
  import("./reading/question-renderer").then((m) => m.QuestionRenderer),
);

/* ------------------------------------------------------------------ */
/* Measured tokens                                                     */
/* ------------------------------------------------------------------ */

const CD = {
  ink: "#000000",
  rule: "#c1c1c1", // matrix grid
  grid: "#000000", // table + flow-chart boxes
  box: "#535353", // answer box border
  focus: "#568cc3", // focus ring / current-question outline
  chip: "#767676", // word-bank chip border
  band: "#e9e9e9", // hovered choice row
  bandOn: "#dcdcdc", // pressed choice row
  picked: "#e3edf8", // the row you chose, before marking
  numberRule: "#d4d4d4", // resting question-number box
  ok: "#1a7f45",
  bad: "#c0392b",
} as const;

/** Widest the player lets body content run before it stops growing. */
const CD_COL = "max-w-[1154px]";

type CdQuestionsProps = {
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
  mapImageUrl?: string;
  adminSlotId?: string;
  layout?: LayoutProfile;
  /** Reading only: the passage's paragraph letters, for matching_information. */
  paragraphLabels?: string[];
  /**
   * Which paper this is. Listening prints a matching group's option list above
   * the answer matrix; the Reading paper prints the grid first and the option
   * legend under it, as a ruled table — so Reading hands those groups to the
   * shared surface instead.
   */
  module?: "reading" | "listening";
  /** Drills only: highlight passage evidence when a wrong-answer icon is tapped. */
  onExplainRequest?: (qNum: number | null) => void;
};

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

/**
 * The question number, boxed so it reads as an anchor next to a long statement.
 * The question you are on turns the box blue — how a candidate keeps their place.
 */
function CdNumber({
  children,
  active,
}: {
  children: React.ReactNode;
  active: boolean;
}) {
  return (
    <span
      className="inline-flex h-[30px] min-w-[30px] shrink-0 items-center justify-center rounded-[4px] border bg-white px-[7px] text-[16px] font-bold leading-none text-black"
      style={{
        borderColor: active ? CD.focus : CD.numberRule,
        boxShadow: active ? `0 0 0 1px ${CD.focus}` : undefined,
      }}
    >
      {children}
    </span>
  );
}

/** Shared: whether the handout title should be centered in the exam view. */
function groupCentersTitle(group: QuestionGroup, titleShown: boolean): boolean {
  if (!titleShown) return false;
  const titleStyle = parseStyledTitle(group.title ?? "");
  const title = titleStyle.text.trim();
  if (!title) return false;
  if (titleStyle.align === "left" || titleStyle.align === "right") return false;
  return group.layout?.centerTitle === true || titleStyle.align === "center";
}

/** "Questions 1–7" + instruction + handout title, at the player's rhythm. */
function CdHeading({
  group,
  showTitle,
  instructions = group.instructions,
}: {
  group: QuestionGroup;
  showTitle: boolean;
  /** The instruction text to print, when a branch has moved part of it. */
  instructions?: string;
}) {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const limitInInstructions =
    !!group.wordLimit &&
    !!group.instructions &&
    clean(group.instructions).includes(clean(group.wordLimit));
  const titleStyle = parseStyledTitle(group.title ?? "");
  const title = titleStyle.text.trim();
  const centerTitle = groupCentersTitle(group, showTitle);

  return (
    <div className="text-[16px] leading-[24px] text-black">
      <h4 className="text-[19px] font-bold leading-[26px]">
        {group.range[0] === group.range[1] ? (
          <>Question {group.range[0]}</>
        ) : (
          <>
            Questions {group.range[0]}&ndash;{group.range[1]}
          </>
        )}
      </h4>
      {instructions && (
        <InstructionBlocks text={instructions} className="mt-[12px]" />
      )}
      {group.wordLimit && !limitInInstructions && (
        <p className="mt-[14px] font-bold uppercase">{group.wordLimit}</p>
      )}
      <GroupFigure className="mt-[20px]" />
      {showTitle && title && (
        <h5
          className={cn(
            "mt-[20px] w-full text-[17px] font-bold",
            centerTitle && "flex justify-center text-center",
            styledTitleClass(titleStyle),
          )}
        >
          {title}
        </h5>
      )}
    </div>
  );
}

/**
 * A "choose TWO" group states its question once.
 *
 * The source carries it twice — in the instructions ("Choose TWO letters, A–E.
 * Which TWO facilities at the leisure club have recently been improved?") and
 * again on each item, usually shortened and tagged "(first answer)" /
 * "(second answer)" by the extraction. Printed as-is the candidate read the
 * same question twice, the second time with a tag that means nothing on
 * screen. The fuller sentence is kept, beside the question numbers, and taken
 * out of the instruction block; the tag is dropped either way.
 */
/** Every tag the extraction hung on a multi-select prompt, as found in the books. */
const MULTI_SELECT_TAG =
  /\s*\((?:(?:first|second|third|fourth|fifth|\d+(?:st|nd|rd|th)?)(?:\s+(?:answer|choice))?|answer\s+\d+(?:\s+of\s+\d+)?|\d+\s+of\s+\d+|(?:in\s+)?(?:any|either)\s+order|(?:choose|select)\s+\w+)\)\s*$/i;

export function multiSelectQuestion(
  instructions: string | undefined,
  prompt: string | undefined,
): { instructions: string | undefined; prompt: string } {
  const cleaned = (prompt ?? "")
    .replace(MULTI_SELECT_TAG, "")
    .trim();
  if (!cleaned || !instructions) return { instructions, prompt: cleaned };

  const words = (t: string) => t.toLowerCase().match(/[a-z0-9']+/g) ?? [];
  const want = words(cleaned);
  const isTwin = (sentence: string) => {
    if (!sentence.endsWith("?")) return false;
    // Every word of the item's question, in order, inside this sentence.
    let at = 0;
    for (const w of words(sentence)) if (w === want[at]) at += 1;
    return want.length >= 3 && at === want.length;
  };
  // Per line, never flattened: the twin sentence is removed from its own line
  // and the other lines keep their breaks — a legend or a paragraph in the
  // instructions must not collapse into one run-on block.
  let twin: string | null = null;
  const restLines = instructions
    .split(/\n/)
    .map((line) => {
      if (twin !== null) return line.trim();
      const sentences = line.split(/(?<=[.?!])\s+/).map((t) => t.trim()).filter(Boolean);
      const hit = sentences.findIndex(isTwin);
      if (hit === -1) return line.trim();
      twin = sentences[hit];
      return sentences.filter((_, i) => i !== hit).join(" ");
    })
    .filter(Boolean);
  if (twin === null) return { instructions, prompt: cleaned };
  const rest = restLines.join("\n");
  return { instructions: rest || undefined, prompt: twin };
}

/**
 * Wrapper that gives every group the same 16px gap under its heading.
 * When the handout title is centered, pin the whole group to a paper-width
 * column so the title sits over the questions — not mid-viewport on a wide CD pane.
 */
function CdGroup({
  group,
  showTitle,
  instructions,
  children,
}: {
  group: QuestionGroup;
  showTitle: boolean;
  instructions?: string;
  children: React.ReactNode;
}) {
  const paperColumn = groupCentersTitle(group, showTitle);
  return (
    <div
      className={cn(
        "w-full",
        // Paper column beats the wide CD max so centered titles align with Qs.
        paperColumn ? "max-w-[42rem]" : CD_COL,
      )}
    >
      <CdHeading group={group} showTitle={showTitle} instructions={instructions} />
      <div className="mt-[28px]">{children}</div>
    </div>
  );
}

/**
 * What a row means once the paper is marked. Test day has no review screen, so
 * unlike the live exam surface this is ours to make legible — and it has to
 * answer both questions a candidate asks, not just one: *what was right* and
 * *what did I put*. Marking only the right answer leaves a wrong pick with no
 * marker at all, so you can't see what you did.
 */
type CdRowReview = "correct" | "missed" | "wrong" | null;

const ROW_REVIEW_LABEL: Record<
  Exclude<CdRowReview, null>,
  { text: string; color: string; band: string }
> = {
  correct: { text: "Correct", color: CD.ok, band: "#eaf5ee" },
  missed: { text: "Correct answer", color: CD.ok, band: "#eaf5ee" },
  wrong: { text: "Your answer", color: CD.bad, band: "#fbeceb" },
};

/**
 * A choice row: native control, an optional author-supplied A/B/C label, and a
 * full-bleed grey band under the pointer. 44px apart, per the reference.
 */
function CdChoiceRow({
  kind,
  name,
  checked,
  onSelect,
  disabled,
  optionLabel,
  children,
  review,
  dimmed = false,
}: {
  /** Out of reach for now (the set is full) — greyed so the refusal has a cue. */
  dimmed?: boolean;
  kind: "radio" | "checkbox";
  name: string;
  checked: boolean;
  onSelect: () => void;
  disabled?: boolean;
  optionLabel?: string;
  children: React.ReactNode;
  review?: CdRowReview;
}) {
  const mark = review ? ROW_REVIEW_LABEL[review] : null;
  // Before marking, the chosen row keeps a tint so a candidate scanning back
  // up the pane sees their answers at a glance, not only a 13px dot.
  const picked = !mark && checked;
  return (
    <label
      className={cn(
        "flex select-none items-start gap-[14px] rounded-[4px] px-[14px] py-[12px] text-[16px] leading-[22px] transition-colors",
        dimmed ? "text-[#8a8a8a]" : "text-black",
        disabled ? "cursor-default" : "cursor-pointer",
        !disabled && !picked && "hover:bg-[var(--cd-band)] active:bg-[var(--cd-band-on)]",
      )}
      style={
        {
          "--cd-band": CD.band,
          "--cd-band-on": CD.bandOn,
          backgroundColor: mark?.band ?? (picked ? CD.picked : undefined),
        } as React.CSSProperties
      }
    >
      <input
        type={kind}
        name={name}
        checked={checked}
        onChange={onSelect}
        disabled={disabled}
        className="mt-[2px] h-[18px] w-[18px] shrink-0"
        style={{ accentColor: CD.focus }}
      />
      {optionLabel && (
        <span data-option-label className="shrink-0 font-bold">
          {optionLabel}
        </span>
      )}
      <span className="min-w-0 flex-1">
        {children}
        {mark && (
          <span
            className="ml-[10px] text-[13px] font-bold"
            style={{ color: mark.color }}
          >
            {mark.text}
          </span>
        )}
      </span>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Flow chart with a drag-and-drop word bank                           */
/* ------------------------------------------------------------------ */

type Choice = { label: string; text: string };

const chipText = (c: Choice) => (c.text && c.text !== c.label ? c.text : c.label);

/** A gap in the chart: dashed until filled, and a live drop target. */
function CdGap({
  qNum,
  choice,
  active,
  armed,
  disabled,
  review,
  onDropChoice,
  onClear,
  onFocusQ,
  registerRef,
}: {
  qNum: number;
  choice: Choice | null;
  active: boolean;
  /** A chip is selected in the bank — clicking any gap will place it. */
  armed: boolean;
  disabled: boolean;
  review?: { ok: boolean; correct: string } | null;
  onDropChoice: (label: string) => void;
  onClear: () => void;
  onFocusQ: () => void;
  registerRef: (el: HTMLElement | null) => void;
}) {
  const [over, setOver] = useState(false);

  const border = review
    ? review.ok
      ? CD.ok
      : CD.bad
    : over || active
      ? CD.focus
      : CD.box;

  return (
    <span className="mx-[3px] inline-flex items-center align-middle">
      <button
        type="button"
        ref={registerRef as (el: HTMLButtonElement | null) => void}
        disabled={disabled}
        onClick={() => {
          onFocusQ();
          if (disabled) return;
          if (armed) onDropChoice("");
          else if (choice) onClear();
        }}
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (disabled) return;
          const label = e.dataTransfer.getData("text/plain");
          if (label) onDropChoice(label);
        }}
        aria-label={`Gap ${qNum}${choice ? ` — ${chipText(choice)}` : ""}`}
        className={cn(
          "inline-flex h-[23px] min-w-[104px] items-center justify-center px-[6px] text-[15px] font-bold leading-none text-black transition-colors max-md:h-11 max-md:min-w-[10rem] max-md:text-base",
          choice ? "border" : "border border-dashed",
          !disabled && "cursor-pointer",
          over && "bg-[#eaf2fa]",
        )}
        style={{
          borderColor: border,
          borderWidth: over || active ? 2 : 1,
        }}
      >
        {choice ? chipText(choice) : qNum}
      </button>
      {review && !review.ok && (
        // A bare green word floating beside a red box is ambiguous — it reads
        // as easily as "what you put" as "what it should have been". Say which.
        <span className="ml-[6px] text-[12px] font-bold" style={{ color: CD.ok }}>
          Correct: {review.correct}
        </span>
      )}
    </span>
  );
}

function CdFlowChart({
  group,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  activeQuestion,
  setActiveQuestion,
  registerQuestionRef,
}: {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  activeQuestion: number;
  setActiveQuestion: (qNum: number) => void;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
}) {
  const choices: Choice[] = useMemo(() => group.choices ?? [], [group.choices]);
  const [armed, setArmed] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const parsed = useMemo(
    () => parseFlowChartSteps(group.context ?? ""),
    [group.context],
  );

  const byLabel = useMemo(() => {
    const m = new Map<string, Choice>();
    for (const c of choices) m.set(c.label.toLowerCase(), c);
    return m;
  }, [choices]);

  const choiceFor = useCallback(
    (qNum: number): Choice | null => {
      const v = answers[qNum];
      const s = typeof v === "string" ? v.trim() : "";
      if (!s) return null;
      return byLabel.get(s.toLowerCase()) ?? { label: s, text: s };
    },
    [answers, byLabel],
  );

  /** Labels already dropped somewhere — the bank dims them, like the player. */
  const used = useMemo(() => {
    const s = new Set<string>();
    for (let n = group.range[0]; n <= group.range[1]; n += 1) {
      const v = answers[n];
      if (typeof v === "string" && v.trim()) s.add(v.trim().toLowerCase());
    }
    return s;
  }, [answers, group.range]);

  const place = (qNum: number, label: string) => {
    const next = label || armed || "";
    if (!next) return;
    // One word can only sit in one gap; lift it out of wherever it was.
    for (let n = group.range[0]; n <= group.range[1]; n += 1) {
      const v = answers[n];
      if (n !== qNum && typeof v === "string" && v.trim().toLowerCase() === next.toLowerCase()) {
        onAnswer(n, "");
      }
    }
    onAnswer(qNum, next);
    setArmed(null);
    setActiveQuestion(qNum);
  };

  // Steps carry the gaps; number them exactly as the shared renderer would.
  const counter = { value: group.range[0] };
  const renderStep = (text: string, key: string) => {
    const { blanks, nextCounter } = resolveBlankNumbers(
      text,
      group.range,
      counter.value,
    );
    counter.value = nextCounter;
    const nodes: React.ReactNode[] = [];
    let last = 0;
    blanks.forEach((b, i) => {
      if (b.index > last) nodes.push(text.slice(last, b.index));
      const inRange = b.qNum >= group.range[0] && b.qNum <= group.range[1];
      if (inRange) {
        const correct = correctAnswers[b.qNum];
        const ok = submitted ? isAnswerCorrect(answers[b.qNum], correct) : false;
        const correctChoice =
          typeof correct === "string"
            ? (byLabel.get(correct.trim().toLowerCase())
                ? chipText(byLabel.get(correct.trim().toLowerCase())!)
                : correct)
            : Array.isArray(correct)
              ? correct.join(" / ")
              : "—";
        nodes.push(
          <CdGap
            key={`${key}-gap-${i}`}
            qNum={b.qNum}
            choice={choiceFor(b.qNum)}
            active={activeQuestion === b.qNum}
            armed={!!armed}
            disabled={submitted}
            review={submitted ? { ok, correct: correctChoice } : null}
            onDropChoice={(label) => place(b.qNum, label)}
            onClear={() => onAnswer(b.qNum, "")}
            onFocusQ={() => setActiveQuestion(b.qNum)}
            registerRef={(el) => registerQuestionRef(b.qNum, el)}
          />,
        );
      } else {
        nodes.push(text.slice(b.index, b.index + b.length));
      }
      last = b.index + b.length;
    });
    if (last < text.length) nodes.push(text.slice(last));
    return nodes.map((n, i) => <React.Fragment key={i}>{n}</React.Fragment>);
  };

  const Arrow = () => (
    <div className="flex flex-col items-center" aria-hidden>
      <div className="h-[14px] w-[3px] bg-black" />
      <div className="h-0 w-0 border-l-[7px] border-l-transparent border-r-[7px] border-r-transparent border-t-[9px] border-t-black" />
    </div>
  );

  const isExperimentalDesignChart =
    /experimental design procedure/i.test(group.context ?? "") &&
    /safety assessment form/i.test(group.context ?? "");

  if (isExperimentalDesignChart) {
    const chartBox = (text: string, className: string) => (
      <div
        className={cn(
          "absolute z-10 flex items-center border border-black bg-white px-[12px] py-[8px] text-[16px] leading-[22px] text-black",
          className,
        )}
      >
        <span className="w-full">{renderStep(text, text.slice(0, 4))}</span>
      </div>
    );

    return (
      <div className="max-w-full overflow-x-auto pb-[8px]">
        <div className="relative h-[858px] w-[940px] min-w-[940px] text-black">
          <h6 className="absolute left-[250px] top-0 w-[650px] text-center text-[20px] font-bold leading-[26px]">
            Experimental Design Procedure For Final Year Projects in Chemistry
          </h6>

          {/* The printed answer bank is part of the figure, at its left. */}
          <div className="absolute left-0 top-[272px] z-20 w-[222px] bg-[#777] px-[18px] py-[14px] text-[16px] leading-[29px] text-white">
            {choices.map((c) => {
              const isUsed = used.has(c.label.toLowerCase());
              const isArmed = armed === c.label;
              return (
                <div key={c.label} className="flex gap-[13px]">
                  <span className="w-[16px] shrink-0 font-bold">{c.label}</span>
                  <span
                    role="button"
                    tabIndex={submitted || isUsed ? -1 : 0}
                    draggable={!submitted && !isUsed}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", c.label);
                      e.dataTransfer.effectAllowed = "move";
                      setArmed(c.label);
                    }}
                    onDragEnd={() => setArmed(null)}
                    onClick={() => {
                      if (!submitted && !isUsed) {
                        setArmed((prev) => (prev === c.label ? null : c.label));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (!submitted && !isUsed && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        setArmed((prev) => (prev === c.label ? null : c.label));
                      }
                    }}
                    aria-pressed={isArmed}
                    aria-disabled={submitted || isUsed}
                    className={cn(
                      "select-none",
                      !submitted && !isUsed && "cursor-grab underline-offset-2 hover:underline",
                      isUsed && !submitted && "opacity-40",
                      isArmed && "font-bold underline",
                    )}
                  >
                    {c.text}
                  </span>
                </div>
              );
            })}
          </div>

          <svg
            className="absolute inset-0 z-0 h-full w-full overflow-visible"
            viewBox="0 0 940 858"
            fill="none"
            aria-hidden
          >
            <defs>
              <marker id="chem-flow-arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                <path d="M0 0 L10 5 L0 10 Z" fill="black" />
              </marker>
            </defs>
            <path d="M575 116 V151" stroke="black" strokeWidth="3" markerEnd="url(#chem-flow-arrow)" />
            <path d="M575 213 V248" stroke="black" strokeWidth="3" markerEnd="url(#chem-flow-arrow)" />
            <path d="M575 310 V345" stroke="black" strokeWidth="3" markerEnd="url(#chem-flow-arrow)" />
            <path d="M575 407 V495" stroke="black" strokeWidth="3" markerEnd="url(#chem-flow-arrow)" />
            <path d="M575 572 V627" stroke="black" strokeWidth="3" markerEnd="url(#chem-flow-arrow)" />
            <path d="M575 689 V754" stroke="black" strokeWidth="3" markerEnd="url(#chem-flow-arrow)" />

            <path d="M735 376 H777" stroke="black" strokeWidth="2" markerEnd="url(#chem-flow-arrow)" />
            <path d="M923 408 H934 V84 H875" stroke="black" strokeWidth="2" markerEnd="url(#chem-flow-arrow)" />
            <path d="M735 658 H760 V534 H735" stroke="black" strokeWidth="2" markerEnd="url(#chem-flow-arrow)" />

            <path d="M875 116 V279 H737" stroke="#555" strokeWidth="1.5" strokeDasharray="3 3" markerEnd="url(#chem-flow-arrow)" />
          </svg>

          <span className="absolute left-[745px] top-[353px] z-10 bg-white px-[5px] text-[15px]">No</span>
          <span className="absolute left-[592px] top-[446px] z-10 bg-white px-[5px] text-[15px]">Yes</span>
          <span className="absolute left-[738px] top-[634px] z-10 bg-white px-[5px] text-[15px]">No</span>
          <span className="absolute left-[592px] top-[715px] z-10 bg-white px-[5px] text-[15px]">Yes</span>
          {/* Keep the annotation inside the figure: the source print places it
              beside the dotted connector, but flush-right text gets clipped
              by the chart's horizontal scroll boundary. */}
          <span className="absolute left-[842px] top-[210px] z-10 w-[76px] bg-white text-[15px] leading-[20px]">copy to<br />Professor</span>

          {chartBox("Student submits experiment safety assessment form to laboratory supervisor", "left-[275px] top-[54px] h-[63px] w-[600px]")}
          {chartBox("Laboratory supervisor reviews the application", "left-[415px] top-[151px] h-[63px] w-[320px] justify-center text-center")}
          {chartBox("26_____ makes a recommendation to the professor", "left-[415px] top-[248px] h-[63px] w-[320px]")}
          {chartBox("27_____ approves experimental design", "left-[415px] top-[345px] h-[63px] w-[320px]")}
          {chartBox("28_____ notified of safety concerns", "left-[780px] top-[345px] h-[82px] w-[143px]")}
          {chartBox("29_____ helps student write up experimental safety procedure guidelines", "left-[415px] top-[495px] h-[78px] w-[320px]")}
          {chartBox("30_____ approves safety procedure guidelines", "left-[415px] top-[627px] h-[63px] w-[320px]")}
          <div className="absolute left-[485px] top-[754px] z-10 flex h-[62px] w-[180px] items-center justify-center border border-black bg-white text-[17px]">
            Experiment begins
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Nothing is draggable once the paper is marked, so the drag help goes. */}
      {choices.length > 0 && !submitted && (
        <div className="mb-[10px] flex items-center justify-center gap-[8px] pl-[520px] text-[16px]">
          <button
            type="button"
            onClick={() => setHelp((v) => !v)}
            className="inline-flex items-center gap-[8px] text-[#1f6fb2] hover:underline"
          >
            <Keyboard className="h-[16px] w-[19px]" />
            Help
          </button>
        </div>
      )}
      {help && (
        <p className="mb-[10px] text-[13px] leading-[18px] text-[#333]">
          Drag a word from the list into a gap — or tap the word, then tap the
          gap. Tap a filled gap to empty it.
        </p>
      )}

      <div className="flex flex-wrap items-start gap-x-[44px] gap-y-[24px]">
        {/* Chart column */}
        <div className="w-full max-w-[484px] shrink-0">
          {parsed.title && (
            <h6 className="mb-[12px] text-center text-[17px] font-bold text-black">
              {parsed.title}
            </h6>
          )}
          {parsed.steps.map((step, i) => (
            <React.Fragment key={i}>
              {i > 0 && (
                <div className="flex items-center gap-[10px] py-[6px] pl-[110px]">
                  <Arrow />
                  {parsed.arrowLabels?.[i] && (
                    <span className="text-[13px] italic text-[#333]">
                      {parsed.arrowLabels[i]}
                    </span>
                  )}
                </div>
              )}
              <div className="whitespace-pre-line border border-black px-[16px] py-[13px] text-[16px] leading-[26px] text-black">
                {renderStep(step, `s${i}`)}
              </div>
            </React.Fragment>
          ))}
        </div>

        {/* Word bank */}
        {choices.length > 0 && (
          <ul className="flex shrink-0 flex-col items-start gap-[10px]">
            {choices.map((c) => {
              const isUsed = used.has(c.label.toLowerCase());
              const isArmed = armed === c.label;
              return (
                <li key={c.label}>
                  {/*
                    A span, not a <button>: a draggable <button> does not
                    reliably start a native drag (the browser's own button
                    behaviour wins), which silently breaks the whole
                    drag-and-drop affordance this question type is built on.
                  */}
                  <span
                    role="button"
                    tabIndex={submitted || isUsed ? -1 : 0}
                    draggable={!submitted && !isUsed}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", c.label);
                      e.dataTransfer.effectAllowed = "move";
                      setArmed(c.label);
                    }}
                    onDragEnd={() => setArmed(null)}
                    onClick={() => {
                      if (submitted || isUsed) return;
                      setArmed((prev) => (prev === c.label ? null : c.label));
                    }}
                    onKeyDown={(e) => {
                      if (submitted || isUsed) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setArmed((prev) => (prev === c.label ? null : c.label));
                      }
                    }}
                    aria-pressed={isArmed}
                    aria-disabled={submitted || isUsed}
                    className={cn(
                      "inline-block select-none border bg-white px-[8px] py-[3px] text-[15px] leading-[18px] text-black transition-colors",
                      // Dim means "already placed". After submit nothing is
                      // draggable anyway, and dimming the whole bank then reads
                      // as broken rather than finished.
                      isUsed && !submitted && "opacity-35",
                      isUsed || submitted
                        ? "cursor-default"
                        : "cursor-grab active:cursor-grabbing hover:bg-[#f4f4f4]",
                    )}
                    style={{
                      borderColor: isArmed ? CD.focus : CD.chip,
                      borderWidth: isArmed ? 2 : 1,
                      padding: isArmed ? "2px 7px" : undefined,
                    }}
                  >
                    {chipText(c)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Map / plan / diagram labelling — the radio matrix                   */
/* ------------------------------------------------------------------ */

function CdLabelMatrix({
  items,
  title,
  letters,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  activeQuestion,
  setActiveQuestion,
  registerQuestionRef,
}: {
  items: QuestionItem[];
  title?: string;
  letters: string[];
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  activeQuestion: number;
  setActiveQuestion: (qNum: number) => void;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
}) {
  return (
    // Hugs its content rather than filling the column. Stretched full width
    // (matching groups have no map beside them) the label column ran to
    // ~1100px and threw the letters so far from their row that tracking one
    // across became the hard part of the question.
    <div
      className="inline-block max-w-full overflow-x-auto border p-[18px] align-top"
      style={{ borderColor: CD.rule }}
    >
      <table className="w-auto border-collapse text-[16px] text-black">
        <thead>
          <tr>
            <th scope="col" className={title?.trim() ? "pb-[10px] pr-[44px] text-left font-bold" : "p-0"}>
              {title?.trim()}
            </th>
            {letters.map((L, i) => (
              <th
                key={L}
                className={cn(
                  "border-b px-[10px] pb-[10px] text-center font-bold",
                  i === 0 && "border-l",
                )}
                style={{ borderColor: CD.rule }}
              >
                {L}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item, ri) => {
            const val =
              typeof answers[item.number] === "string"
                ? (answers[item.number] as string)
                : "";
            const correct = correctAnswers[item.number];
            const last = ri === items.length - 1;
            return (
              <tr key={item.number}>
                <th
                  ref={(el) => registerQuestionRef(item.number, el)}
                  scope="row"
                  onClick={() => setActiveQuestion(item.number)}
                  className={cn(
                    "whitespace-nowrap py-[14px] pr-[28px] text-left font-normal",
                    !last && "border-b",
                  )}
                  style={{ borderColor: CD.rule }}
                >
                  <span className="inline-flex items-center gap-[10px]">
                    <CdNumber active={activeQuestion === item.number}>
                      {item.number}
                    </CdNumber>
                    <span>{item.prompt}</span>
                  </span>
                </th>
                {letters.map((L) => {
                  const isRight =
                    submitted && isAnswerCorrect(L, correct);
                  return (
                    <td
                      key={L}
                      className={cn(
                        "px-[10px] text-center align-middle",
                        !last && "border-b",
                        "border-l",
                      )}
                      style={{ borderColor: CD.rule }}
                    >
                      <input
                        type="radio"
                        name={`cd-q-${item.number}`}
                        checked={val === L}
                        disabled={submitted}
                        onChange={() => {
                          onAnswer(item.number, L);
                          setActiveQuestion(item.number);
                        }}
                        aria-label={`Question ${item.number}, option ${L}`}
                        className="h-[13px] w-[13px]"
                        style={{
                          accentColor:
                            submitted && val === L
                              ? isRight
                                ? CD.ok
                                : CD.bad
                              : "#333333",
                          outline:
                            submitted && isRight ? `2px solid ${CD.ok}` : undefined,
                          outlineOffset: 2,
                          borderRadius: 999,
                        }}
                      />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The boxed answer pool a matching group picks from. Same 1px rule and 16/24
 * body as everything else on the page — the old surface gave this a tinted
 * "LIST OF OPTIONS" header bar, which reads as a different application.
 */
function CdOptionsList({ choices, title }: { choices: Choice[]; title?: string }) {
  return (
    <div
      className="mb-[18px] block w-fit min-w-[min(100%,26rem)] max-w-full border px-[16px] py-[12px]"
      style={{ borderColor: CD.grid }}
    >
      {title?.trim() && (
        <div className="mb-[8px] text-center text-[16px] font-bold leading-[24px] text-black">
          {title}
        </div>
      )}
      {choices.map((c) => (
        <div
          key={c.label}
          className="flex gap-[14px] text-[16px] leading-[24px] text-black"
        >
          <span className="w-[14px] shrink-0 font-bold">{c.label}</span>
          <span className="min-w-0 flex-1">{c.text}</span>
        </div>
      ))}
    </div>
  );
}

export function CdImage({
  url,
  slotId,
  alt,
}: {
  url?: string;
  slotId?: string;
  alt: string;
}) {
  if (!url) {
    return (
      <div
        className="flex h-[220px] w-full items-center justify-center border text-[13px] text-[#767676]"
        style={{ borderColor: CD.rule }}
      >
        [{alt} not available — refer to the audio]
      </div>
    );
  }
  // Through the optimizer at the column's width (the exam column tops out
  // near 800px; a phone gets its own width) instead of the scan-sized
  // original. Quality 90: these are labels and axis figures, and 75 softens
  // small type. The width/height are only the placeholder's aspect ratio —
  // `h-auto w-full` lets the real picture set its own.
  const img = (
    <Image
      src={url}
      alt={alt}
      width={1600}
      height={1200}
      sizes="(max-width: 832px) 100vw, 800px"
      quality={90}
      unoptimized={!canOptimizeExamImage(url)}
      className="block h-auto w-full"
    />
  );
  return slotId ? (
    <AdminImageSlot slotId={slotId}>{img}</AdminImageSlot>
  ) : (
    img
  );
}

/* ------------------------------------------------------------------ */
/* Renderer                                                            */
/* ------------------------------------------------------------------ */

/**
 * A reading group's own picture, when its renderer does not draw one. Map and
 * diagram groups always do (the letter matrix, or `MapDiagramView` for typed
 * labels); every other type dropped `group.imageUrl`, so a flow chart, a set
 * of notes or a multiple-choice question about a figure was asked without the
 * figure. Reading only: a listening section's picture is drawn by its shell.
 */
function CdQuestionsImpl(props: CdQuestionsProps) {
  const { group } = props;
  const type = resolveRenderType(group.type);
  const drawsOwnImage = type === "map_labeling" || type === "diagram_labeling";
  // Reading groups have always been able to carry a figure. Listening ones can
  // too now, for the few questions that are about a picture — "which pie chart
  // shows…" printed three charts the candidate could not see.
  if (!group.imageUrl || drawsOwnImage) {
    return <CdQuestionsBody {...props} />;
  }
  return (
    <GroupFigureContext.Provider
      value={
        // Capped, not stretched: a 150px figure must not be blown up to the
        // 1,100px column. Width stays full so a lazy image has a box to load into.
        <div className="max-w-[560px] [&_img]:max-h-[420px] [&_img]:object-contain [&_img]:object-left">
          {/* No admin slot: `enumerateSlots` has no slot for a free-standing
              figure, and the section's map slot (what `adminSlotId` names
              here) would apply an upload to the map, not this picture. */}
          <CdImage url={group.imageUrl} alt="Figure" />
        </div>
      }
    >
      <CdQuestionsBody {...props} />
    </GroupFigureContext.Provider>
  );
}

function CdQuestionsBody(props: CdQuestionsProps) {
  const {
    group,
    answers,
    onAnswer,
    activeQuestion,
    setActiveQuestion,
    registerQuestionRef,
    submitted,
    correctAnswers,
    mapImageUrl,
    adminSlotId,
    layout = DEFAULT_LAYOUT_PROFILE,
    module = "listening",
    onExplainRequest,
  } = props;

  const renderType = resolveRenderType(group.type);

  const [openExplain, setOpenExplain] = useState<number | null>(null);
  /** The evidence toggle for question `qNum`, or nothing when it was right. */
  const evidenceToggle = (qNum: number) => {
    if (!submitted || !onExplainRequest) return null;
    if (isAnswerCorrect(answers[qNum], correctAnswers[qNum])) return null;
    return (
      <EvidenceToggle
        className="ml-[14px] mt-[4px]"
        open={openExplain === qNum}
        onToggle={() => {
          const next = openExplain === qNum ? null : qNum;
          setOpenExplain(next);
          onExplainRequest(next);
        }}
      />
    );
  };

  /** Gap-in-prompt renderer shared by sentence/short-answer lists. */
  const promptWithBox = (item: QuestionItem) => {
    if (hasAnswerBlank(item.prompt)) {
      return renderContextWithBlanks(
        item.prompt,
        [item.number, item.number],
        answers,
        onAnswer,
        submitted,
        undefined,
        { correctAnswers, registerQuestionRef, setActiveQuestion },
      );
    }
    return (
      <>
        {item.prompt}{" "}
        {renderContextWithBlanks(
          "_____",
          [item.number, item.number],
          answers,
          onAnswer,
          submitted,
          { value: item.number },
          { correctAnswers, registerQuestionRef, setActiveQuestion },
        )}
      </>
    );
  };

  switch (renderType) {
    /* ---------------- Notes / form / table / summary ---------------- */
    case "note_completion":
    case "form_completion":
    case "summary_completion":
    case "table_completion": {
      const hasContext = !!group.context;
      const contextHasBlanks = hasContext && hasAnswerBlank(group.context!);
      const covered = contextHasBlanks
        ? contextCoveredNumbers(group.context!, group.range)
        : new Set<number>();
      const leftovers = group.items.filter((it) => !covered.has(it.number));
      // With blanks in the skeleton, the skeleton *is* the answer surface and
      // owns the handout title (the player prints it above the notes, flush left).
      const titleInContext = contextHasBlanks;

      return (
        <CdGroup group={group} showTitle={!titleInContext}>
          {/*
            The box the instructions promise. "Choose your answers from the box
            below and write the correct letter, A–K" is printed above the notes
            on the paper, and the CD player prints it there too. Left out, the
            candidate is asked for a letter from a list that is not on screen —
            292 questions across 58 exam groups were unanswerable that way, and
            the legacy `CompletionView` had been drawing it all along.
          */}
          {(group.choices?.length ?? 0) > 0 && (
            <CdOptionsList choices={group.choices!} />
          )}
          {contextHasBlanks ? (
            <ContextBlock
              group={group}
              answers={answers}
              onAnswer={onAnswer}
              submitted={submitted}
              correctAnswers={correctAnswers}
              registerQuestionRef={registerQuestionRef}
              setActiveQuestion={setActiveQuestion}
              layout={layout}
              cd
            />
          ) : hasContext ? (
            <p className="text-[16px] font-bold leading-[22px] text-black">
              {group.context}
            </p>
          ) : null}
          {leftovers.length > 0 && (
            <ul className="mt-[14px]">
              {leftovers.map((item) => (
                <li
                  key={item.number}
                  className="flex gap-2 pl-[34px] text-[16px] leading-[24px] text-black"
                >
                  <span
                    className={cn(
                      "w-4 shrink-0",
                      group.layout?.showBullets === false && "invisible",
                    )}
                    aria-hidden
                  >
                    •
                  </span>
                  <span className="min-w-0 flex-1">{promptWithBox(item)}</span>
                </li>
              ))}
            </ul>
          )}
        </CdGroup>
      );
    }

    /* ---------------------- Sentence completion --------------------- */
    case "sentence_completion": {
      const hasContext = !!group.context;
      const contextHasBlanks = hasContext && hasAnswerBlank(group.context!);
      const covered = contextHasBlanks
        ? contextCoveredNumbers(group.context!, group.range)
        : new Set<number>();
      const items = contextHasBlanks
        ? group.items.filter((it) => !covered.has(it.number))
        : group.items;

      return (
        <CdGroup group={group} showTitle={!contextHasBlanks}>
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
              cd
            />
          )}
          {items.length > 0 && (
            // Sentences sit on their own 40px rows — no bullets, no numbers;
            // the number lives inside the answer box.
            <div className={cn("space-y-[18px]", contextHasBlanks && "mt-[18px]")}>
              {items.map((item) => (
                <p
                  key={item.number}
                  className="text-[16px] leading-[26px] text-black"
                >
                  {promptWithBox(item)}
                </p>
              ))}
            </div>
          )}
        </CdGroup>
      );
    }

    /* ------------------------- Short answer ------------------------- */
    case "short_answer": {
      // "List THREE types of staff…" is one stem over a bulleted run of boxes.
      // Only fold it out when every item repeats it (or carries no prompt).
      const prompts = group.items.map((it) => (it.prompt ?? "").trim());
      const sharedStem =
        prompts.length > 1 && prompts.every((p) => p === prompts[0])
          ? prompts[0]
          : "";
      const contextStem =
        group.context && !hasAnswerBlank(group.context) ? group.context : "";
      const stem = contextStem || sharedStem;

      return (
        <CdGroup group={group} showTitle>
          {stem && (
            <p className="mb-[16px] text-[16px] leading-[22px] text-black">
              {renderInstructions(stem)}
            </p>
          )}
          <ul>
            {group.items.map((item) => (
              <li
                key={item.number}
                className={cn(
                  "flex gap-2 py-[10px] text-[16px] leading-[28px] text-black",
                  stem && "pl-[34px]",
                )}
              >
                {/* Bullets belong to a list under one stem ("List THREE…").
                    Separate questions are not a list: bulleted and indented,
                    each read as a sub-point of something that was not there. */}
                {stem && (
                  <span className="w-4 shrink-0" aria-hidden>
                    •
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  {stem && (item.prompt ?? "").trim() === stem
                    ? renderContextWithBlanks(
                        "_____",
                        [item.number, item.number],
                        answers,
                        onAnswer,
                        submitted,
                        { value: item.number },
                        { correctAnswers, registerQuestionRef, setActiveQuestion },
                      )
                    : promptWithBox(item)}
                </span>
              </li>
            ))}
          </ul>
        </CdGroup>
      );
    }

    /* -------------------------- Flow chart -------------------------- */
    case "flow_chart_completion": {
      const parsed = parseFlowChartSteps(group.context ?? "");
      const drawable = !!group.context && parsed.steps.length >= 2;
      // CdFlowChart gaps are drag/drop targets for a word bank. Passage-fill
      // charts ("NO MORE THAN TWO WORDS", no choices) have nothing to drag —
      // fall through so blanks are typed inputs (shared FlowChartBlock).
      const hasBank = !!(group.choices && group.choices.length > 0);
      if (!drawable || !hasBank) break;

      const covered = hasAnswerBlank(group.context!)
        ? contextCoveredNumbers(group.context!, group.range)
        : new Set<number>();
      const leftovers = group.items.filter((it) => !covered.has(it.number));

      return (
        <CdGroup group={group} showTitle={!parsed.title}>
          <CdFlowChart
            group={group}
            answers={answers}
            onAnswer={onAnswer}
            submitted={submitted}
            correctAnswers={correctAnswers}
            activeQuestion={activeQuestion}
            setActiveQuestion={setActiveQuestion}
            registerQuestionRef={registerQuestionRef}
          />
          {leftovers.length > 0 && (
            <div className="mt-[18px] space-y-[18px]">
              {leftovers.map((item) => (
                <p
                  key={item.number}
                  className="text-[16px] leading-[26px] text-black"
                >
                  {promptWithBox(item)}
                </p>
              ))}
            </div>
          )}
        </CdGroup>
      );
    }

    /* ------------------- TRUE / FALSE / NOT GIVEN ------------------- */
    // Reading only, and the same interaction as multiple choice: a statement,
    // then the three verdicts as choice rows. The inline segmented control this
    // replaced was the loudest tell that the pane was not the real player.
    case "true_false_not_given":
    case "yes_no_not_given": {
      const verdicts =
        renderType === "true_false_not_given"
          ? (["TRUE", "FALSE", "NOT GIVEN"] as const)
          : (["YES", "NO", "NOT GIVEN"] as const);
      return (
        <CdGroup group={group} showTitle>
          <div className="space-y-[36px]">
            {group.items.map((item) => {
              const val =
                typeof answers[item.number] === "string"
                  ? (answers[item.number] as string)
                  : "";
              const correct = correctAnswers[item.number];
              return (
                <div
                  key={item.number}
                  ref={(el) => registerQuestionRef(item.number, el)}
                  onClick={() => setActiveQuestion(item.number)}
                >
                  <div className="flex items-start gap-[14px] text-[16px] leading-[26px] text-black">
                    <CdNumber active={activeQuestion === item.number}>
                      {item.number}
                    </CdNumber>
                    <p className="min-w-0 flex-1 pt-[2px]">{item.prompt}</p>
                  </div>
                  <div className="mt-[14px] -ml-[14px] space-y-[4px]">
                    {verdicts.map((verdict) => {
                      const isRight = submitted && isAnswerCorrect(verdict, correct);
                      const chosen = val === verdict;
                      return (
                        <CdChoiceRow
                          key={verdict}
                          kind="radio"
                          name={`cd-q-${item.number}`}
                          checked={chosen}
                          disabled={submitted}
                          onSelect={() => {
                            onAnswer(item.number, verdict);
                            setActiveQuestion(item.number);
                          }}
                          review={
                            !submitted
                              ? null
                              : isRight
                                ? chosen
                                  ? "correct"
                                  : "missed"
                                : chosen
                                  ? "wrong"
                                  : null
                          }
                        >
                          {verdict}
                        </CdChoiceRow>
                      );
                    })}
                  </div>
                  {evidenceToggle(item.number)}
                </div>
              );
            })}
          </div>
        </CdGroup>
      );
    }

    /* ---------------------- Multiple choice (1) --------------------- */
    case "multiple_choice": {
      return (
        <CdGroup group={group} showTitle>
          <div className="space-y-[36px]">
            {group.items.map((item) => {
              const isExample = !!item.example;
              const val = isExample
                ? (item.exampleAnswer ?? "")
                : typeof answers[item.number] === "string"
                  ? (answers[item.number] as string)
                  : "";
              const opts = (item.options?.length ? item.options : group.choices) ?? [];
              const correct = correctAnswers[item.number];
              return (
                <div
                  key={isExample ? "example" : item.number}
                  ref={isExample ? undefined : (el) => registerQuestionRef(item.number, el)}
                  onClick={isExample ? undefined : () => setActiveQuestion(item.number)}
                >
                  <div className="flex items-start gap-[14px] text-[16px] leading-[26px] text-black">
                    {isExample ? (
                      <span className="inline-flex shrink-0 items-center text-[16px] font-bold leading-none text-black">
                        Example:
                      </span>
                    ) : (
                      <CdNumber active={activeQuestion === item.number}>
                        {item.number}
                      </CdNumber>
                    )}
                    <p className="min-w-0 flex-1 pt-[2px]">
                      {extractStem(item.prompt, opts)}
                    </p>
                  </div>
                  <div className="mt-[14px] -ml-[14px] space-y-[4px]">
                    {opts.map((opt) => {
                      const isRight =
                        !isExample && submitted && isAnswerCorrect(opt.label, correct);
                      const chosen = val === opt.label;
                      return (
                        <CdChoiceRow
                          key={opt.label}
                          kind="radio"
                          name={`cd-q-${isExample ? "example" : item.number}`}
                          checked={chosen}
                          disabled={isExample || submitted}
                          optionLabel={opt.label}
                          onSelect={() => {
                            if (!isExample) {
                              onAnswer(item.number, opt.label);
                              setActiveQuestion(item.number);
                            }
                          }}
                          review={
                            isExample
                              ? null
                              : !submitted
                                ? null
                                : isRight
                                  ? chosen
                                    ? "correct"
                                    : "missed"
                                  : chosen
                                    ? "wrong"
                                    : null
                          }
                        >
                          {opt.text}
                        </CdChoiceRow>
                      );
                    })}
                  </div>
                  {!isExample && evidenceToggle(item.number)}
                </div>
              );
            })}
          </div>
        </CdGroup>
      );
    }

    /* --------------- Multiple choice (more than one) ---------------- */
    case "multiple_choice_multi": {
      const first = group.items[0];
      const opts = (first?.options?.length ? first.options : group.choices) ?? [];
      const want = group.range[1] - group.range[0] + 1;
      const canonical = group.range[0];
      const selected = Array.isArray(answers[canonical])
        ? (answers[canonical] as string[])
        : [];
      const inRange =
        activeQuestion >= group.range[0] && activeQuestion <= group.range[1];

      const atCap = selected.length >= want;

      const toggle = (label: string) => {
        if (submitted) return;
        if (selected.includes(label)) {
          const next = selected.filter((l) => l !== label);
          for (let n = group.range[0]; n <= group.range[1]; n += 1) onAnswer(n, next);
          return;
        }
        // At the cap, refuse the extra tick. The old behaviour rotated the
        // oldest pick out — silently deleting an answer the candidate believed
        // they had given, with nothing on screen to say so.
        if (atCap) return;
        const next = [...selected, label];
        for (let n = group.range[0]; n <= group.range[1]; n += 1) onAnswer(n, next);
      };

      const correctSet = new Set(
        Array.from({ length: want }, (_, i) => correctAnswers[group.range[0] + i])
          .flatMap((v) => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []))
          .map((s) => s.trim().toUpperCase()),
      );

      const multi = multiSelectQuestion(group.instructions, first?.prompt);

      return (
        <CdGroup group={group} showTitle instructions={multi.instructions}>
          <div
            ref={(el) => {
              for (let n = group.range[0]; n <= group.range[1]; n += 1) {
                registerQuestionRef(n, el);
              }
            }}
            onClick={() => setActiveQuestion(group.range[0])}
          >
            {multi.prompt && (
              <div className="flex items-start gap-[14px] text-[16px] leading-[26px] text-black">
                <CdNumber active={inRange}>
                  {group.range[0]}&ndash;{group.range[1]}
                </CdNumber>
                <p className="min-w-0 flex-1 pt-[2px]">
                  {renderInstructions(multi.prompt)}
                </p>
              </div>
            )}
            {/* How many of the set are ticked. Without it the only sign that
                "choose TWO" is satisfied was a third box refusing the click. */}
            {!submitted && (
              <p
                className="mt-[10px] text-[13px] leading-[18px]"
                style={{ color: atCap ? CD.ok : "#6b6b6b" }}
                aria-live="polite"
              >
                {selected.length} of {want} selected
                {atCap ? " — untick one to change your answer" : ""}
              </p>
            )}
            <div className="mt-[14px] -ml-[14px] space-y-[4px]">
              {opts.map((opt) => {
                const checked = selected.includes(opt.label);
                const isRight = correctSet.has(opt.label.trim().toUpperCase());
                return (
                  <CdChoiceRow
                    key={opt.label}
                    kind="checkbox"
                    name={`cd-g-${group.range[0]}`}
                    checked={checked}
                    // Once you have your full set, the remaining boxes go
                    // visibly inert. A click that does nothing with no cue is
                    // just as confusing as one that silently eats an answer;
                    // the greyed control says "untick one first" without prose.
                    disabled={submitted || (atCap && !checked)}
                    dimmed={!submitted && atCap && !checked}
                    optionLabel={opt.label}
                    onSelect={() => toggle(opt.label)}
                    review={
                      !submitted
                        ? null
                        : isRight
                          ? checked
                            ? "correct"
                            : "missed"
                          : checked
                            ? "wrong"
                            : null
                    }
                  >
                    {opt.text}
                  </CdChoiceRow>
                );
              })}
            </div>
            {evidenceToggle(group.range[0])}
          </div>
        </CdGroup>
      );
    }

    /* -------------------------- Matching ---------------------------- */
    // "Which way of reducing staff turnover was used in each hotel?" is the
    // same interaction as labelling a map — pick one letter per row — and the
    // player renders it with the same matrix. Left to fall through, it was
    // 862 questions across 132 tests (11.6% of the listening corpus) drawn in
    // a different visual language partway through a test.
    case "matching_features":
    case "matching_information": {
      if (module === "reading") break; // grid-then-legend, on the shared surface
      const choices = group.choices ?? [];
      if (choices.length === 0) break; // nothing to build columns from
      // Same guard as the map: column headers have to be letters.
      if (!choices.every((c) => /^[A-Z]$/.test(String(c.label).trim()))) break;
      return (
        <CdGroup group={group} showTitle>
          <CdOptionsList choices={choices} title={group.optionsTitle} />
          <CdLabelMatrix
            items={group.items}
            title={group.itemsTitle}
            letters={choices.map((c) => c.label)}
            answers={answers}
            onAnswer={onAnswer}
            submitted={submitted}
            correctAnswers={correctAnswers}
            activeQuestion={activeQuestion}
            setActiveQuestion={setActiveQuestion}
            registerQuestionRef={registerQuestionRef}
          />
        </CdGroup>
      );
    }

    /* ------------------ Map / plan / diagram labelling -------------- */
    case "map_labeling":
    case "diagram_labeling": {
      const choices = group.choices ?? [];
      // Word-from-passage diagrams (no A–H bank) need typed boxes. Without
      // choices the old path defaulted to A–H during the exam (keys are
      // stripped), so candidates could not fill "sail" / "narrow" etc.
      if (renderType === "diagram_labeling" && choices.length === 0) break;

      const fromKey = Array.from(
        new Set(
          group.items
            .map((it) => String(correctAnswers[it.number] ?? "").trim().toUpperCase())
            .filter((L) => /^[A-J]$/.test(L)),
        ),
      ).sort();
      const letters =
        choices.length > 0
          ? choices.map((c) => c.label)
          : fromKey.length > 0
            ? fromKey
            : ["A", "B", "C", "D", "E", "F", "G", "H"];
      // A couple of groups carry place names where letters belong
      // (cambridge-3 test-3: "Arts Studio", "Football Pitch", …). Those would
      // head the columns with prose; hand them to the shared surface instead.
      if (!letters.every((L) => /^[A-Z]$/.test(String(L).trim()))) break;

      // The letters are drawn on the picture, so a box beneath the
      // instructions has nothing to add: bare "A A / B B" rows are noise that
      // shove the map below the fold, and a list of place names is the answer
      // key sitting in the payload. A diagram's word bank is real content and
      // stays.
      const bareLetters = choices.every(
        (c) => !c.text?.trim() || c.text.trim() === c.label,
      );
      const showOptions =
        choices.length > 0 &&
        !bareLetters &&
        !(renderType === "map_labeling" && (mapImageUrl || group.imageUrl));

      return (
        <CdGroup group={group} showTitle>
          {showOptions && (
            <CdOptionsList choices={choices} title={group.optionsTitle} />
          )}
          {/* Container query, not viewport: the same group renders in the wide exam
              column and in narrow cards (Challenge), where side by side clips the matrix. */}
          <div className="@container">
          <div className="flex flex-col gap-y-[24px] @[52rem]:flex-row @[52rem]:items-start @[52rem]:gap-x-[40px]">
            <div className="min-w-0 @[52rem]:flex-[1_1_0%]">
              <CdImage
                url={mapImageUrl || group.imageUrl}
                slotId={adminSlotId}
                alt={renderType === "map_labeling" ? "Map" : "Diagram"}
              />
            </div>
            {/* Sized to the grid, not a fixed share: eight letter columns need
                the room, and the map takes whatever is left. */}
            <div className="min-w-0 max-w-full overflow-x-auto @[52rem]:flex-none">
              <CdLabelMatrix
                items={group.items}
                letters={letters}
                answers={answers}
                onAnswer={onAnswer}
                submitted={submitted}
                correctAnswers={correctAnswers}
                activeQuestion={activeQuestion}
                setActiveQuestion={setActiveQuestion}
                registerQuestionRef={registerQuestionRef}
              />
            </div>
          </div>
          </div>
        </CdGroup>
      );
    }

    default:
      break;
  }

  // Everything else (matching, TFNG, …) looks the same in the player as it does
  // in our shared surface.
  return <QuestionRenderer {...props} />;
}

/**
 * Everything this component reads out of `answers`, `markedQuestions`,
 * `correctAnswers` and `activeQuestion` is addressed by question number inside
 * `group.range` (multiple_choice_multi stores under `group.range[0]`). So two
 * renders are equivalent whenever nothing in *this group's* range moved — even
 * though `answers` itself is a fresh object after every keystroke.
 *
 * A plain memo would be useless here for exactly that reason: typing one
 * character replaces the whole answers map, so reference equality fails for
 * every group on the page. This comparator is what keeps a keystroke in
 * question 14 from re-rendering questions 1-13 and 15-40.
 */
function sameVisibleState(prev: CdQuestionsProps, next: CdQuestionsProps): boolean {
  if (
    prev.group !== next.group ||
    prev.onAnswer !== next.onAnswer ||
    prev.onToggleMark !== next.onToggleMark ||
    prev.setActiveQuestion !== next.setActiveQuestion ||
    prev.registerQuestionRef !== next.registerQuestionRef ||
    prev.onExplainRequest !== next.onExplainRequest ||
    prev.submitted !== next.submitted ||
    prev.mapImageUrl !== next.mapImageUrl ||
    prev.adminSlotId !== next.adminSlotId ||
    prev.layout !== next.layout ||
    prev.module !== next.module ||
    prev.paragraphLabels !== next.paragraphLabels
  ) {
    return false;
  }

  const [start, end] = next.group.range;
  const covers = (q: number) => q >= start && q <= end;
  // The active-question ring only shows inside the owning group, so a move
  // between two other groups changes nothing here.
  if (
    prev.activeQuestion !== next.activeQuestion &&
    (covers(prev.activeQuestion) || covers(next.activeQuestion))
  ) {
    return false;
  }

  for (let q = start; q <= end; q += 1) {
    if (prev.answers[q] !== next.answers[q]) return false;
    if (prev.markedQuestions[q] !== next.markedQuestions[q]) return false;
    if (prev.correctAnswers[q] !== next.correctAnswers[q]) return false;
  }
  return true;
}

export const CdQuestions = memo(CdQuestionsImpl, sameVisibleState);
