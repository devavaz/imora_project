"use client";

import React from "react";
import { contextCoveredNumbers, hasAnswerBlank } from "../blank-resolve";
import { renderItemPrompt } from "../blank-inputs";
import { QuestionShell } from "../question-shell";
import { ChoicesPool } from "../choices-bank";
import { ContextBlock } from "../context-block";
import type { TypeViewProps } from "../question-renderer-types";

/** summary_completion / note_completion / form_completion / table_completion / sentence_completion */
export function CompletionView(props: TypeViewProps) {
  const {
    renderType,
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
  } = props;

  switch (renderType) {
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
          {heading}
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
          {heading}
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

    default:
      return null;
  }
}
