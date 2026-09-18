"use client";

import { useState } from "react";
import { ArrowRight, Check, Path, X } from "@phosphor-icons/react";

import type { PlanSet } from "@/data/drills/productive/plan-sets";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { seedFrom, seededShuffle } from "@/lib/exercises/check";
import { playCorrect, playWrong } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { ACTION, Band, Brief, Receipt, Stat } from "./shell";
import { TaskCard } from "./deck-drill";

/**
 * The plan board: take a position, then choose the two paragraphs.
 *
 * Ninety seconds, no typing, and the only round in the Task 2 run that happens
 * *before* any writing — because that is when a band 7 essay is decided. See
 * `plan-sets.ts` for what each step is for; the short version is that Task
 * Response wants a position held throughout and Coherence wants one clear topic
 * per paragraph, and a candidate who has neither when they start typing cannot
 * acquire them afterwards.
 *
 * **The second step is the one that teaches.** Six cards, two of which are the
 * same idea in different words, and picking both is the mistake the whole board
 * exists to make visible: an essay built on a duplicated idea has a third
 * paragraph with nothing in it, and the writer cannot see it happening in their
 * own plan. So that miss gets its own message, naming the card that echoed the
 * one beside it, rather than a generic "not quite".
 *
 * The deck's one rule holds here as everywhere: a wrong choice is a retry, not
 * a score, and the round settles only when both steps are right.
 *
 * Cards are shuffled from the set id — deterministically, so a re-render never
 * moves one under a finger, and so the answer is not always in the same place.
 */
const COPY = {
  position: "Take a position",
  positionHint: "Which of these opens an essay that has decided something?",
  ideas: "Choose your two body paragraphs",
  ideasHint: "Two of these are one idea written twice. Pick the two that are genuinely different.",
  task: "The question",
  check: "Check the plan",
  next: "Plan the paragraphs",
  wrongPosition: "That one has not committed to anything yet.",
  twin: (a: string) => `Those two are one idea. “${a}” says what the other one says.`,
  wrongIdeas: "One of those will not hold a paragraph of its own.",
  done: "Plan done",
  pick: (n: number) => `${n} of 2 chosen`,
};

/** What a plan round proved, for the run that owns it. */
export interface PlanSummary {
  /** Tries taken to take a position — 1 is clean. */
  planPositionAttempts: number;
  /** Tries taken to choose two distinct paragraphs. */
  planIdeaAttempts: number;
  /** Whether the reader ever picked the duplicated pair. The interesting miss. */
  planPickedTwins: boolean;
}

export default function PlanDrill({
  kind,
  set,
  autoStart,
  onSessionComplete,
}: {
  kind: ProductiveKind;
  set: PlanSet;
  /** Skip the brief and open on the board — arriving mid-run, not fresh. */
  autoStart?: boolean;
  /** Hand the run on instead of showing this round's receipt. */
  onSessionComplete?: (summary: PlanSummary) => void;
}) {
  const [screen, setScreen] = useState<"brief" | "position" | "ideas" | "done">(
    autoStart ? "position" : "brief",
  );
  const [picked, setPicked] = useState<number | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [positionAttempts, setPositionAttempts] = useState(0);
  const [ideaAttempts, setIdeaAttempts] = useState(0);
  const [pickedTwins, setPickedTwins] = useState(false);
  const [miss, setMiss] = useState<string | null>(null);

  // Seeded from the set id and the step, so the two boards shuffle
  // independently and neither moves between renders.
  const positionOrder = seededShuffle(
    set.position.options.map((_, i) => i),
    seedFrom(`${set.id}-position`),
  );
  const ideaOrder = seededShuffle(
    set.ideas.options.map((_, i) => i),
    seedFrom(`${set.id}-ideas`),
  );

  const summary: PlanSummary = {
    planPositionAttempts: positionAttempts + 1,
    planIdeaAttempts: ideaAttempts + 1,
    planPickedTwins: pickedTwins,
  };

  const finish = () => {
    if (onSessionComplete) onSessionComplete(summary);
    else setScreen("done");
  };

  const takePosition = (i: number) => {
    if (picked !== null && picked === set.position.answer) return;
    setPicked(i);
    if (i === set.position.answer) {
      playCorrect();
      setMiss(null);
    } else {
      playWrong();
      setPositionAttempts((n) => n + 1);
      setMiss(COPY.wrongPosition);
    }
  };

  const toggleIdea = (i: number) => {
    setMiss(null);
    setChosen((prev) =>
      prev.includes(i) ? prev.filter((x) => x !== i) : prev.length < 2 ? [...prev, i] : prev,
    );
  };

  const checkIdeas = () => {
    const want = [...set.ideas.answer].sort().join(",");
    if ([...chosen].sort().join(",") === want) {
      playCorrect();
      finish();
      return;
    }
    playWrong();
    setIdeaAttempts((n) => n + 1);
    const [kept, twin] = set.ideas.twins;
    if (chosen.includes(kept) && chosen.includes(twin)) {
      setPickedTwins(true);
      setMiss(COPY.twin(set.ideas.options[kept]!));
    } else {
      setMiss(COPY.wrongIdeas);
    }
  };

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("position")} />;

  if (screen === "done") {
    return (
      <Receipt
        kind={kind}
        title={COPY.done}
        note={set.ideas.why}
        record={{
          score: {
            correct: (positionAttempts === 0 ? 1 : 0) + (ideaAttempts === 0 ? 1 : 0),
            outOf: 2,
            unit: "steps first try",
          },
          worked: true,
          details: { round: "plan", plan: set.id, ...summary },
        }}
        stats={
          <>
            <Stat
              label="Position"
              value={positionAttempts + 1}
              tone={positionAttempts === 0 ? "good" : "plain"}
            />
            <Stat
              label="Paragraphs"
              value={ideaAttempts + 1}
              tone={ideaAttempts === 0 ? "good" : "plain"}
            />
          </>
        }
        onAgain={() => {
          setPicked(null);
          setChosen([]);
          setPositionAttempts(0);
          setIdeaAttempts(0);
          setPickedTwins(false);
          setMiss(null);
          setScreen("position");
        }}
      />
    );
  }

  const onIdeas = screen === "ideas";
  const settled = picked !== null && picked === set.position.answer;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <div className="mx-auto w-full max-w-2xl space-y-4">
          <TaskCard eyebrow={COPY.task} text={set.task} />

          <div className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10">
              <Path size={15} weight="bold" className="text-primary" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-primary">
                {onIdeas ? COPY.ideas : COPY.position}
              </p>
              <p className="text-[13px] leading-snug text-muted">
                {onIdeas ? COPY.ideasHint : COPY.positionHint}
              </p>
            </div>
          </div>

          {onIdeas ? (
            <ul className="space-y-2">
              {ideaOrder.map((i) => {
                const on = chosen.includes(i);
                return (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => toggleIdea(i)}
                      aria-pressed={on}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                        on
                          ? "border-primary/50 bg-primary/[0.07]"
                          : "border-border bg-surface hover:bg-secondary/40",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border",
                          on ? "border-primary bg-primary text-white" : "border-border",
                        )}
                      >
                        {on && <Check size={12} weight="bold" />}
                      </span>
                      <span className="text-sm leading-relaxed text-foreground/90">
                        {set.ideas.options[i]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="space-y-2">
              {positionOrder.map((i) => {
                const on = picked === i;
                const right = on && i === set.position.answer;
                const wrong = on && i !== set.position.answer;
                return (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => takePosition(i)}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                        right
                          ? "border-primary/50 bg-primary/[0.07]"
                          : wrong
                            ? "border-coral/50 bg-coral/[0.07]"
                            : "border-border bg-surface hover:bg-secondary/40",
                      )}
                    >
                      <span className="mt-0.5 shrink-0">
                        {right ? (
                          <Check size={16} weight="bold" className="text-primary" />
                        ) : wrong ? (
                          <X size={16} weight="bold" className="text-coral" />
                        ) : (
                          <span className="block h-4 w-4 rounded-full border border-border" />
                        )}
                      </span>
                      <span className="text-sm leading-relaxed text-foreground/90">
                        {set.position.options[i]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {settled && !onIdeas && (
            <p className="practice-rise rounded-xl bg-primary/[0.06] px-4 py-3 text-[13px] leading-relaxed text-foreground/80 ring-1 ring-primary/15">
              {set.position.why}
            </p>
          )}
        </div>
      </div>

      <Band
        tone={miss ? "wrong" : settled || chosen.length === 2 ? "right" : "plain"}
        title={miss ?? (onIdeas ? COPY.pick(chosen.length) : undefined)}
        action={
          onIdeas ? (
            chosen.length === 2 ? (
              <button type="button" className={ACTION} onClick={checkIdeas}>
                {COPY.check}
              </button>
            ) : undefined
          ) : settled ? (
            <button
              type="button"
              className={ACTION}
              onClick={() => {
                setMiss(null);
                setScreen("ideas");
              }}
            >
              {COPY.next}
              <ArrowRight size={15} weight="bold" />
            </button>
          ) : undefined
        }
      />
    </div>
  );
}
