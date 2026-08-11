"use client";

import React from "react";
import { isAnswerCorrect } from "@/lib/scoring";
import { renderItemPrompt } from "../blank-inputs";
import { answerSelectCls, getAnswerString, QuestionShell } from "../question-shell";
import { ChoicesPool } from "../choices-bank";
import { MapLabelingBlock } from "../map-labeling-block";
import type { TypeViewProps } from "../question-renderer-types";

/** diagram_labeling / map_labeling */
export function MapDiagramView({
  renderType,
  heading,
  group,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  mapImageUrl,
  adminSlotId,
  shellProps,
}: TypeViewProps) {
  if (renderType === "diagram_labeling") {
    // Prefer caller-resolved mapImageUrl (R2 / absolute). Raw group.imageUrl is
    // a fallback for exam pages that pass neither pre-resolved.
    const diagramUrl = mapImageUrl || group.imageUrl;
    const choices = group.choices ?? [];
    const hasChoices = choices.length > 0;
    const letterOptions = hasChoices
      ? choices.map((c) => c.label)
      : Array.from(
          new Set(
            group.items
              .map((it) => String(correctAnswers[it.number] ?? "").trim().toUpperCase())
              .filter((L) => /^[A-I]$/.test(L)),
          ),
        ).sort();

    return (
      <div className="space-y-5 w-full max-w-3xl mx-auto">
        <div className="text-left">{heading}</div>
        <MapLabelingBlock
          url={diagramUrl}
          label="Diagram"
          emptyText="[Diagram image not available — hover to upload]"
          slotId={adminSlotId}
        />
        {hasChoices && (
          <ChoicesPool choices={choices} title="Options" />
        )}
        <div className="space-y-2.5 min-w-0 w-full">
          {group.items.map((item) => {
            const val = getAnswerString(answers, item.number);
            return (
              <QuestionShell {...shellProps(item.number)} key={item.number}>
                {hasChoices ? (
                  <div className="space-y-2">
                    <p className="text-sm text-foreground leading-relaxed">
                      {item.prompt}
                    </p>
                    <select
                      value={val}
                      disabled={submitted}
                      onChange={(e) => onAnswer(item.number, e.target.value)}
                      className={answerSelectCls({ submitted, ok: isAnswerCorrect(answers[item.number], correctAnswers[item.number]), width: "w-full max-w-[11rem]" })}
                    >
                      <option value="">Choose…</option>
                      {letterOptions.map((L) => (
                        <option key={L} value={L}>
                          {L}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="text-sm text-foreground leading-relaxed">
                    {renderItemPrompt(item.prompt, item.number, answers, onAnswer, submitted, correctAnswers)}
                  </p>
                )}
              </QuestionShell>
            );
          })}
        </div>
      </div>
    );
  }

  // map_labeling
  // Listening-only. Map has letter labels A–F; questions are place names.
  // Do NOT show "A beehives / B pond" word bank — that lets students answer
  // without listening (question text = choice text). Dropdown is letters only.
  const choices = group.choices ?? [];
  const letterOptions =
    choices.length > 0
      ? choices.map((c) => c.label)
      : Array.from(
          new Set(
            group.items
              .map((it) => String(correctAnswers[it.number] ?? "").trim().toUpperCase())
              .filter((L) => /^[A-I]$/.test(L)),
          ),
        ).sort();
  // Prefer A–F from choices; if no choices and no review key yet, fall back A–I
  const letters =
    letterOptions.length > 0
      ? letterOptions
      : ["A", "B", "C", "D", "E", "F", "G", "H", "I"];
  const questionsCol = (
    <div className="min-w-0 space-y-3 w-full max-w-sm">
      <p className="text-[11px] text-muted-foreground leading-snug">
        Use the map. Letters A–{letters[letters.length - 1] ?? "F"} mark places on the plan —
        listen and match each place to a letter.
      </p>
      <div className="space-y-2.5">
        {group.items.map((item) => {
          const val = getAnswerString(answers, item.number);
          return (
            <QuestionShell {...shellProps(item.number)} key={item.number}>
              <>
                <p className="text-sm text-foreground leading-relaxed mb-2">
                  {item.prompt}
                </p>
                <select
                  value={val}
                  disabled={submitted}
                  onChange={(e) => onAnswer(item.number, e.target.value)}
                  className={answerSelectCls({ submitted, ok: isAnswerCorrect(answers[item.number], correctAnswers[item.number]), width: "w-full max-w-[11rem]" })}
                >
                  <option value="">Choose…</option>
                  {letters.map((L) => (
                    <option key={L} value={L}>
                      {L}
                    </option>
                  ))}
                </select>
              </>
            </QuestionShell>
          );
        })}
      </div>
    </div>
  );
  return (
    <div className="space-y-5 max-w-5xl mx-auto w-full">
      <div className="text-center sm:text-left">{heading}</div>
      {/*
        Map column stretches to the questions column height so sticky has room
        to keep the map visible while scrolling to the last question.
      */}
      <div className="flex flex-col md:flex-row gap-6 md:gap-8 md:items-stretch md:justify-center">
        <div className="w-full md:w-[min(100%,560px)] shrink-0 flex justify-center md:self-stretch">
          <div className="w-full md:sticky md:top-2 md:self-start z-[1]">
            <MapLabelingBlock url={mapImageUrl} slotId={adminSlotId} />
          </div>
        </div>
        <div className="w-full md:w-[min(100%,360px)] shrink-0 flex justify-center md:justify-start">
          {questionsCol}
        </div>
      </div>
    </div>
  );
}
