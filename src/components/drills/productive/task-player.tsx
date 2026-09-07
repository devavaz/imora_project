"use client";

import { useState } from "react";

import { cohesionForType, examinerForType, setsForType } from "@/data/drills/productive/task-content";
import { sprintPromptsForType } from "@/data/drills/productive/content";
import { sessionFor } from "@/data/drills/productive/session";
import type { TaskType } from "@/data/drills/productive/task-types";
import { VisualView } from "@/lib/writing/visuals";
import DeckDrill, { type DeckSet } from "./deck-drill";
import ExaminerDrill from "./examiner-drill";
import ReorderDrill from "./reorder-drill";
import { ProductiveBoard } from "./shell";
import SprintDrill from "./sprint-drill";

type Phase = "deck" | "cohesion" | "examiner" | "sprint";

/**
 * A Task 1 or Task 2 question type: the deck, with the dealt visual above it.
 *
 * The reel deals one of the type's topics and the whole run is about that
 * one — its four questions, then the type's language round. **The dealt
 * chart stays pinned for both**, including the language round, which has no
 * visual of its own: a drill that blanks the chart halfway through reads as
 * a new drill starting, which is the thing the run must never look like.
 *
 * **Task 2's run doesn't end at the deck's own questions — it keeps going.**
 * Every topic set on the paper is choice, verdict, gap, tiles — recognition
 * and, at best, assembly from parts a reader was handed — and that is a
 * complete answer to what Task 1 asks: a report has no argument to weigh, no
 * paragraph plan to defend, so there is nothing to escalate to. Task 2 is
 * graded on exactly those three things, so its run walks straight through
 * them as one continuous session rather than stopping to offer them as
 * separate, skippable extras: the deck's questions, then rebuilding *this
 * type's own* paragraph shape (`cohesionForType`), then judging a weak
 * answer against a strong one on the same exact question
 * (`examinerForType`), then writing the real introduction to it, timed and
 * AI-graded (`sprintPromptsForType`). One activity hands straight to the
 * next with no receipt and no decision in between — `sequence` below is the
 * order, and each phase's `onSessionComplete` is what moves it along.
 *
 * The one deliberate pause is sprint's own "Start" — a three-minute
 * countdown beginning the instant a reader lands on the screen would be
 * worse than the merge is trying to fix, so it keeps its brief.
 */
export default function TaskTypePlayer({ type }: { type: TaskType }) {
  const [phase, setPhase] = useState<Phase>("deck");
  const label = type.task === 1 ? "The visual" : "The question";
  const topics: DeckSet[] = setsForType(type.task, type.slug).map((s) => ({
    id: s.id,
    title: s.title,
    exercises: s.exercises,
    contextLabel: label,
    context: <VisualView visual={s.visual} />,
  }));

  // The steps a Task 2 run walks after the deck, in order — only the ones
  // this type has content for, always ending on sprint. Task 1 never builds
  // this list, so its deck keeps showing its own receipt exactly as before.
  const sequence: Phase[] =
    type.task === 2
      ? (["deck", cohesionForType(type.slug) ? "cohesion" : null, examinerForType(type.slug) ? "examiner" : null, "sprint"].filter(
          Boolean,
        ) as Phase[])
      : ["deck"];
  const advance = () => {
    const next = sequence[sequence.indexOf(phase) + 1];
    if (next) setPhase(next);
  };

  if (phase === "cohesion") {
    const set = cohesionForType(type.slug)!;
    return (
      <ProductiveBoard kind={type}>
        <ReorderDrill kind={type} sets={[set]} autoStart onSessionComplete={advance} />
      </ProductiveBoard>
    );
  }

  if (phase === "examiner") {
    const pair = examinerForType(type.slug)!;
    return (
      <ProductiveBoard kind={type}>
        <ExaminerDrill kind={type} pairs={[pair]} autoStart onSessionComplete={advance} />
      </ProductiveBoard>
    );
  }

  if (phase === "sprint") {
    return (
      <ProductiveBoard kind={type}>
        <SprintDrill kind={type} prompts={sprintPromptsForType(type.slug)} />
      </ProductiveBoard>
    );
  }

  return (
    <ProductiveBoard kind={type}>
      <DeckDrill
        kind={type}
        sets={topics}
        session={(openingId) => {
          const rounds = sessionFor(type.task, type.slug, openingId);
          const dealt = rounds[0];
          return rounds.map((r) => ({
            id: r.id,
            // Every round wears the dealt topic's name, because every round
            // is about it. The strip must not start naming something else.
            title: dealt?.title ?? r.title,
            exercises: r.exercises,
            contextLabel: label,
            context: <VisualView visual={r.visual ?? dealt?.visual ?? { kind: "prompt", text: "" }} />,
          }));
        }}
        onSessionComplete={type.task === 2 ? advance : undefined}
      />
    </ProductiveBoard>
  );
}
