"use client";

import React from "react";
import { contextCoveredNumbers, hasAnswerBlank } from "../blank-resolve";
import { renderItemPrompt } from "../blank-inputs";
import { parseFlowChartSteps } from "../flow-chart-parse";
import { FlowChartBlock } from "../flow-chart-block";
import { ContextBlock } from "../context-block";
import { StickyChoicesBank } from "../choices-bank";
import { QuestionShell } from "../question-shell";
import type { TypeViewProps } from "../question-renderer-types";

/** flow_chart_completion */
export function FlowChartView({
  heading,
  group,
  answers,
  onAnswer,
  registerQuestionRef,
  setActiveQuestion,
  submitted,
  correctAnswers,
  layout,
  shellProps,
}: TypeViewProps) {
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
      {heading}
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
