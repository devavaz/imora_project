"use client";

import React from "react";
import { isAnswerCorrect } from "@/lib/scoring";
import { renderItemPrompt, TextInput } from "../blank-inputs";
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
    // Prefer the group's own image (diagram_labeling often has a dedicated
    // diagram distinct from the section-level map). Fall back to the caller-
    // resolved mapImageUrl only when the group carries no image of its own.
    const diagramUrl = group.imageUrl || mapImageUrl;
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
      <div className="w-full">
        <div className="text-left mb-4">{heading}</div>
        {hasChoices && (
          <ChoicesPool choices={choices} title="Options" />
        )}
        <div className="flex flex-wrap items-start gap-x-10 gap-y-6">
          <div className="min-w-0 max-w-[640px] flex-[1_1_400px]">
            <MapLabelingBlock
              url={diagramUrl}
              label="Diagram"
              emptyText="[Diagram image not available — hover to upload]"
              slotId={adminSlotId}
            />
          </div>
          <div className="space-y-2.5 min-w-0 flex-[1_1_260px] max-w-sm">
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
                    <TextInput
                      qNum={item.number}
                      value={typeof val === "string" ? val : ""}
                      onChangeValue={(v) => onAnswer(item.number, v)}
                      disabled={submitted}
                      review={submitted ? { correct: correctAnswers[item.number] } : undefined}
                    />
                  )}
                </QuestionShell>
              );
            })}
          </div>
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
    <div className="w-full">
      <div className="text-left mb-4">{heading}</div>
      <div className="flex flex-wrap items-start gap-x-10 gap-y-6">
        <div className="min-w-0 max-w-[640px] flex-[1_1_400px]">
          <MapLabelingBlock url={mapImageUrl} slotId={adminSlotId} />
        </div>
        <div className="flex-[1_1_260px] max-w-sm">
          {questionsCol}
        </div>
      </div>
    </div>
  );
}
