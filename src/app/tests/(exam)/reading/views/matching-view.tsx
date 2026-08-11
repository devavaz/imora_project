"use client";

import React from "react";
import { isAnswerCorrect } from "@/lib/scoring";
import { styledTitleClass } from "@/lib/title-style";
import { CD_BODY, ExplainPanel, FlagButton, ReviewIcon } from "../question-chrome";
import { MatchingDragDrop } from "../matching-dnd";
import { hasAnswerBlank } from "../blank-resolve";
import { renderContextWithBlanks } from "../blank-inputs";
import { answerSelectCls, getAnswerString, QuestionShell } from "../question-shell";
import { CdMatchingGrid } from "../matching-grid";
import { HeadingsList } from "../choices-bank";
import type { TypeViewProps } from "../question-renderer-types";

/** matching_headings / matching_information / matching_features / matching_sentence_endings */
export function MatchingView(props: TypeViewProps) {
  const {
    renderType,
    heading,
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
    paragraphLabels,
    groupTitle,
    groupTitleStyle,
    matchingChrome,
    openExplain,
    onToggleExplain,
    shellProps,
  } = props;

  switch (renderType) {
    case "matching_headings": {
      const choices = group.choices ?? [];
      if (choices.length > 0) {
        return (
          <div className="space-y-4">
            {heading}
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
          {heading}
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
                      onToggleExplain={onToggleExplain}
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
              {heading}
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
            {heading}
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
              onToggleExplain={onToggleExplain}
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
            {heading}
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
          {heading}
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
            onToggleExplain={onToggleExplain}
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
            {heading}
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
          {heading}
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

    default:
      return null;
  }
}
