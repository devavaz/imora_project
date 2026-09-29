"use client";

import { useRef, useState } from "react";

import { dealOpening } from "@/data/drills/productive/deal";
import type { TaskTypeContent } from "@/data/drills/productive/session";
import type { TaskType } from "@/data/drills/productive/task-types";
import type { ExerciseResult } from "@/lib/exercises/types";
import { VisualView } from "@/lib/writing/visuals";
import DeckDrill, { type DeckSet } from "./deck-drill";
import OverviewSprint from "./overview-sprint";
import PlanDrill, { type PlanSummary } from "./plan-drill";
import ExaminerDrill, { type ExaminerSummary } from "./examiner-drill";
import ReorderDrill, { type CohesionSummary } from "./reorder-drill";
import { ProductiveBoard } from "./shell";
import SprintDrill from "./sprint-drill";
import { freeWritingTopicIds } from "@/lib/pro/writing";

type Phase = "deck" | "overview" | "plan" | "cohesion" | "examiner" | "sprint";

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
 *
 * **`content` arrives as a prop, resolved by the page.** It used to call
 * `setsForType` / `cohesionForType` / `examinerForType` / `sessionFor`
 * directly, and each of those reaches into `task-content.ts` — the barrel
 * over every Task 1 and Task 2 set on the paper. This is a client
 * component, so that shipped 768KB of corpus to the browser to run one
 * type. The two `[type]/page.tsx` files are statically generated server
 * components; they call `taskTypeContent()` and hand down the one type's
 * slice. `./deal` is the only data module left here and it reads no
 * content at all.
 */
export default function TaskTypePlayer({
  type,
  content,
  isPro = true,
  short = false,
}: {
  type: TaskType;
  content: TaskTypeContent;
  /** Decided on the server, which also empties the locked topics (`freeWritingContent`). */
  isPro?: boolean;
  /**
   * The daily Challenge's cut of a Task 2 run: the deck, judging a weak answer
   * against a strong one, and the introduction sprint — about seven minutes
   * instead of fifteen. Planning and paragraph order are the rounds that
   * dropped: both are still one page away, on the type's own drill page.
   */
  short?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("deck");
  /**
   * What the run has proved so far, and when it opened.
   *
   * A Task 2 run shows one receipt, at the very end, so three of its four
   * activities are over and off the screen before anything is written down.
   * Each phase hands its numbers here on the way past and the sprint files
   * the lot as one session — one run, one attempt in the feed, one XP award,
   * rather than four sessions for what the reader experienced as one sitting.
   */
  const [log, setLog] = useState<Record<string, unknown>>({});
  const [startedAt, setStartedAt] = useState(0);
  /** The topic the reel dealt, named on the session the sprint writes. */
  const dealt = useRef<string | null>(null);
  /**
   * The dealt topic's id, in state rather than in the ref beside it.
   *
   * Task 1's run only continues past the deck when the topic the reel dealt
   * has an overview sprint, and 18% of the corpus has none (`overview-item.ts`
   * derives them and takes what it can get). So whether the deck hands on or
   * shows its own receipt is decided by *which chart came up* — which the deck
   * reports on start, one render before it could possibly finish. A ref would
   * not re-render the deck with the right `onSessionComplete`.
   */
  const [dealtId, setDealtId] = useState<string | null>(null);
  /** Bumped by "Another set", to remount the deck and deal again. */
  const [run, setRun] = useState(0);
  const label = type.task === 1 ? "The visual" : "The question";
  // The type's own topics, in authoring order — `rounds` is those plus the
  // language round, which the reel must never offer as a topic to deal.
  const topics: DeckSet[] = content.rounds
    .filter((r) => !r.skill)
    .map((r) => ({
      id: r.id,
      title: r.title,
      exercises: r.exercises,
      contextLabel: label,
      context: <VisualView visual={r.visual!} />,
    }));

  // The steps a Task 2 run walks after the deck, in order — only the ones
  // this type has content for, always ending on sprint. Task 1 never builds
  // this list, so its deck keeps showing its own receipt exactly as before.
  const overview = type.task === 1 && dealtId ? (content.overviews[dealtId] ?? null) : null;
  const sequence: Phase[] =
    type.task === 2
      ? ([
          "deck",
          // Planning comes before every activity that produces prose, because
          // that is where it comes on test day — and after the deck, because
          // the deck is the warm-up that puts the type's moves in mind.
          !short && content.plan ? "plan" : null,
          !short && content.cohesion ? "cohesion" : null,
          content.examiner ? "examiner" : null,
          "sprint",
        ].filter(Boolean) as Phase[])
      : overview
        ? ["deck", "overview"]
        : ["deck"];
  const advance = () => {
    const next = sequence[sequence.indexOf(phase) + 1];
    if (next) setPhase(next);
  };

  const deckDone = (results: ExerciseResult[], seconds: number) => {
    // The run opened when the deck did, which is `seconds` ago — the deck owns
    // that clock and this is where it is handed over.
    setStartedAt(Date.now() - seconds * 1000);
    setLog({
      topic: dealt.current,
      deckQuestions: results.length,
      deckFirstTry: results.filter((r) => r.firstTry).length,
      deckRevealed: results.filter((r) => r.revealed).length,
      deckAttempts: results.reduce((a, r) => a + r.attempts, 0),
    });
    advance();
  };

  const roundDone = (summary: CohesionSummary | ExaminerSummary | PlanSummary) => {
    setLog((l) => ({ ...l, ...summary }));
    advance();
  };

  if (phase === "overview" && overview) {
    return (
      <ProductiveBoard kind={type}>
        <OverviewSprint
          kind={type}
          sprint={overview}
          autoStart
          run={startedAt ? { startedAt, details: log } : undefined}
          onAgain={() => {
            setPhase("deck");
            setDealtId(null);
            setRun((n) => n + 1);
          }}
        />
      </ProductiveBoard>
    );
  }

  if (phase === "plan" && content.plan) {
    return (
      <ProductiveBoard kind={type}>
        <PlanDrill kind={type} set={content.plan} autoStart onSessionComplete={roundDone} />
      </ProductiveBoard>
    );
  }

  if (phase === "cohesion") {
    const set = content.cohesion!;
    return (
      <ProductiveBoard kind={type}>
        <ReorderDrill kind={type} sets={[set]} autoStart onSessionComplete={roundDone} />
      </ProductiveBoard>
    );
  }

  if (phase === "examiner") {
    const pair = content.examiner!;
    return (
      <ProductiveBoard kind={type}>
        <ExaminerDrill kind={type} pairs={[pair]} autoStart onSessionComplete={roundDone} />
      </ProductiveBoard>
    );
  }

  if (phase === "sprint") {
    return (
      <ProductiveBoard kind={type}>
        <SprintDrill
          kind={type}
          prompts={content.sprint}
          run={startedAt ? { startedAt, details: log } : undefined}
        />
      </ProductiveBoard>
    );
  }

  return (
    <ProductiveBoard kind={type}>
      <DeckDrill
        key={run}
        kind={type}
        sets={topics}
        access={{ isPro, freeIds: freeWritingTopicIds(content.rounds) }}
        session={(openingId) => {
          const rounds = dealOpening(content.rounds, openingId);
          const opener = rounds[0];
          dealt.current = opener?.title ?? null;
          setDealtId(opener?.id ?? null);
          return rounds.map((r) => ({
            id: r.id,
            // Every round wears the dealt topic's name, because every round
            // is about it. The strip must not start naming something else.
            title: opener?.title ?? r.title,
            exercises: r.exercises,
            contextLabel: label,
            context: <VisualView visual={r.visual ?? opener?.visual ?? { kind: "prompt", text: "" }} />,
          }));
        }}
        // Task 1 hands on only when the dealt chart has an overview to write;
        // otherwise the deck keeps its own receipt, as it always did.
        onSessionComplete={type.task === 2 || overview ? deckDone : undefined}
      />
    </ProductiveBoard>
  );
}
