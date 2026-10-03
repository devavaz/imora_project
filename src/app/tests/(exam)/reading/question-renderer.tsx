"use client";

import React, { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { isAnswerCorrect } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { CD_BODY, CD_TITLE } from "./question-chrome";
import type { MatchingChrome } from "./matching-dnd";
import { parseStyledTitle, styledTitleClass } from "@/lib/title-style";
import { DEFAULT_LAYOUT_PROFILE } from "@/data/cambridge/layout-profiles";
import { resolveRenderType } from "./question-type";
import { GroupFigure } from "../group-figure";
import { InstructionBlocks } from "./instructions";
import { hasAnswerBlank } from "./blank-resolve";
import type { QuestionRendererProps, TypeViewProps } from "./question-renderer-types";

// Each question-type view is a separate chunk — a candidate only ever renders
// a handful of types per test, so there is no reason to ship every type's UI
// (flow charts, matching drag-and-drop, map zoom controls, …) up front.
const VerdictView = dynamic(() => import("./views/verdict-view").then((m) => m.VerdictView));
const MatchingView = dynamic(() => import("./views/matching-view").then((m) => m.MatchingView));
const McqView = dynamic(() => import("./views/mcq-view").then((m) => m.McqView));
const FlowChartView = dynamic(() => import("./views/flow-chart-view").then((m) => m.FlowChartView));
const CompletionView = dynamic(() => import("./views/completion-view").then((m) => m.CompletionView));
const MapDiagramView = dynamic(() => import("./views/map-diagram-view").then((m) => m.MapDiagramView));
const ShortFallbackView = dynamic(() => import("./views/short-fallback-view").then((m) => m.ShortFallbackView));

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
  // Only drills highlight evidence; on a mock test a clickable mark that does
  // nothing is worse than a plain one, so the toggle is withheld there.
  const explainable = onExplainRequest ? handleToggleExplain : undefined;

  /** Per-question chrome the drag-and-drop matching UI renders on each row. */
  const matchingChrome: MatchingChrome = {
    activeQuestion,
    setActiveQuestion,
    registerQuestionRef,
    markedQuestions,
    onToggleMark,
    openExplain,
    onToggleExplain: explainable,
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
    onToggleExplain: explainable,
  });

  const cleanStr = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const hasWordLimitInInstructions =
    group.wordLimit &&
    group.instructions &&
    cleanStr(group.instructions).includes(cleanStr(group.wordLimit));

  const groupTitleStyle = parseStyledTitle(group.title ?? "");
  const groupTitle = groupTitleStyle.text.trim();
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

  const forceCenterTitle =
    groupTitleStyle.align === "left" || groupTitleStyle.align === "right"
      ? false
      : group.layout?.centerTitle === true ||
        groupTitleStyle.align === "center";

  const Heading = (
    <div className="space-y-2">
      <h4 className={cn(CD_TITLE, "text-[19px] leading-[26px]")}>
        Questions {group.range[0]}&ndash;{group.range[1]}
      </h4>
      {group.instructions && (
        <InstructionBlocks text={group.instructions} className={cn(CD_BODY, "pt-2")} />
      )}
      {group.wordLimit && !hasWordLimitInInstructions && (
        <p className={cn(CD_BODY, "font-bold uppercase")}>{group.wordLimit}</p>
      )}
      <GroupFigure className="pt-3" />
      {/* Only when there is no context/choices box to host the title. */}
      {groupTitle && !titleInsideContextBox && (
        <h5
          className={cn(
            "pt-2 w-full",
            CD_TITLE,
            "flex justify-center text-center",
            styledTitleClass({ ...groupTitleStyle, align: "center" }),
          )}
        >
          {groupTitle}
        </h5>
      )}
    </div>
  );

  const typeViewProps: TypeViewProps = {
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
    layout,
    renderType,
    heading: Heading,
    groupTitle,
    groupTitleStyle,
    forceCenterTitle,
    matchingChrome,
    openExplain,
    onToggleExplain: explainable,
    shellProps,
  };

  switch (renderType) {
    case "true_false_not_given":
    case "yes_no_not_given":
      return <VerdictView {...typeViewProps} />;

    case "matching_headings":
    case "matching_information":
    case "matching_features":
    case "matching_sentence_endings":
      return <MatchingView {...typeViewProps} />;

    case "multiple_choice":
    case "multiple_choice_multi":
      return <McqView {...typeViewProps} />;

    case "flow_chart_completion":
      return <FlowChartView {...typeViewProps} />;

    case "summary_completion":
    case "note_completion":
    case "form_completion":
    case "table_completion":
    case "sentence_completion":
      return <CompletionView {...typeViewProps} />;

    case "diagram_labeling":
    case "map_labeling":
      return <MapDiagramView {...typeViewProps} />;

    case "short_answer":
    default:
      return <ShortFallbackView {...typeViewProps} />;
  }
}
