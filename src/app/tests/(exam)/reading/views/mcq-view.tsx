"use client";

import React from "react";
import type { QuestionItem } from "@/data/cambridge/types";
import { isAnswerCorrect } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import {
  CD_BODY,
  CdOptionRow,
  CdQuestionNumber,
  ExplainPanel,
  FlagButton,
  ReviewIcon,
} from "../question-chrome";
import { hasAnswerBlank, makePlaceholderRe } from "../blank-resolve";
import { extractStem, renderContextWithBlanks, TextInput } from "../blank-inputs";
import { getAnswerArray, getAnswerString, QuestionShell } from "../question-shell";
import type { TypeViewProps } from "../question-renderer-types";

/** multiple_choice / multiple_choice_multi */
export function McqView(props: TypeViewProps) {
  const {
    renderType,
    heading,
    group,
    answers,
    onAnswer,
    onToggleMark,
    activeQuestion,
    setActiveQuestion,
    registerQuestionRef,
    markedQuestions,
    submitted,
    correctAnswers,
    forceCenterTitle,
    openExplain,
    onToggleExplain,
    shellProps,
  } = props;

  if (renderType === "multiple_choice") {
    return (
      <div
        className={cn(
          "space-y-4",
          // Same paper column as CD — centered titles sit over the questions.
          forceCenterTitle && "max-w-[42rem]",
        )}
      >
        {heading}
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

  // multiple_choice_multi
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
      {heading}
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
                      onToggleExplain={onToggleExplain}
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
