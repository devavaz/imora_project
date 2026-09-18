"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle, Circle, Timer } from "@phosphor-icons/react";

import type { OverviewSprint } from "@/data/drills/productive/overview-item";
import { OVERVIEW_SECONDS } from "@/data/drills/productive/overview-item";
import type { TaskType } from "@/data/drills/productive/task-types";
import { passesChecks, runChecks, wordCount } from "@/lib/exercises/produce";
import { playCorrect } from "@/lib/sound";
import { formatClock } from "@/lib/speaking/stats";
import { VisualView } from "@/lib/writing/visuals";
import { ACTION, Band, BriefLayout, BriefRow, Receipt, Stat } from "./shell";

/**
 * Two minutes, one sentence: the overview, written from the chart.
 *
 * **This is the first thing in the product that asks a Task 1 candidate to
 * write.** Everything before it — the deck's choices, verdicts, gaps and tiles,
 * and the typed copy that closes a topic round — puts the right answer on
 * screen somewhere and asks the reader to find it. Here the chart is pinned and
 * the box is empty, which is the situation on test day and, until now, the one
 * situation the Writing drills never rehearsed.
 *
 * It is one sentence rather than a paragraph on purpose. An answer with no
 * clear overview is capped around band 5 whatever the body paragraphs do, so of
 * all the sentences on the paper this is the one where two minutes buys the
 * most band — and a sentence is short enough that a reader will actually write
 * it a second time when the first attempt misses.
 *
 * **Instant, and free.** Nothing here calls a model: the checks are the ones
 * `overviewChecks` derives from the chart's own data, so the drill costs
 * nothing to repeat and stays honest about what it is measuring — that the
 * sentence does the four things an overview does, never that it is a good one.
 * The model answer lands underneath when the clock stops, which is where the
 * question of good is settled.
 *
 * **The clock does not fail anybody.** It runs out into the same screen the
 * Finish button reaches, carrying whatever is in the box. Two minutes is there
 * to stop a reader polishing one sentence for a quarter of an hour, which is
 * the other way this exercise goes wrong — not to take the attempt away.
 */
const COPY = {
  eyebrow: "Task 1 · Write the overview",
  title: "Write the overview",
  blurb:
    "One sentence about the chart above. Two minutes. This is the sentence Task Achievement is decided on.",
  start: "Start writing",
  finish: "Finish",
  placeholder: "Overall, …",
  visual: "The visual",
  checklist: "Your sentence has to:",
  model: "A band 7 overview",
  passed: "Every check passed",
  missed: "Some checks did not land",
  again: "Another chart",
  words: (n: number) => `${n} word${n === 1 ? "" : "s"}`,
};

/**
 * What the reader did before reaching the sprint, for the one session the run
 * writes at the end of it.
 *
 * A Task 1 run is the deck and then this, handed straight from one to the
 * other — so this receipt is the only one on the whole run, and the deck's
 * numbers have nowhere else to be filed. Same arrangement as the Task 2
 * introduction sprint; see `SprintRun` there.
 */
export interface OverviewRun {
  /** ms epoch the run opened — the deck's clock, not this drill's. */
  startedAt: number;
  /** The deck's own numbers, filed alongside the sprint's. */
  details: Record<string, unknown>;
}

export default function OverviewSprint({
  kind,
  sprint,
  onAgain,
  autoStart,
  run,
}: {
  kind: TaskType;
  sprint: OverviewSprint;
  /** Deal a different topic. Absent: the receipt offers a replay of this one. */
  onAgain?: () => void;
  /** Arriving mid-run rather than fresh, so skip the brief. */
  autoStart?: boolean;
  /** The deck played before this. Absent: the sprint is the whole run. */
  run?: OverviewRun;
}) {
  const [screen, setScreen] = useState<"brief" | "play" | "done">(autoStart ? "play" : "brief");
  const [text, setText] = useState("");
  const [left, setLeft] = useState(OVERVIEW_SECONDS);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  // Stamped the moment the sprint stops, and state rather than a ref because
  // the receipt files its record on mount: the figure has to be settled in the
  // same commit that shows the receipt, not read from the clock mid-render
  // where a later re-render would answer differently.
  const [endedAt, setEndedAt] = useState(0);

  const states = runChecks(text, sprint.checks, "");
  const passed = states.filter(Boolean).length;
  const done = passesChecks(text, sprint.checks, "");
  const words = wordCount(text);

  useEffect(() => {
    if (screen !== "play") return;
    areaRef.current?.focus();
    const id = setInterval(() => {
      setLeft((t) => {
        if (t <= 1) {
          clearInterval(id);
          setEndedAt(Date.now());
          setScreen("done");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [screen]);

  const finish = () => {
    if (done) playCorrect();
    setEndedAt(Date.now());
    setScreen("done");
  };

  const restart = () => {
    setText("");
    setLeft(OVERVIEW_SECONDS);
    setEndedAt(0);
    setScreen("play");
  };

  if (screen === "brief") {
    return (
      <BriefLayout
        eyebrow={COPY.eyebrow}
        title={COPY.title}
        blurb={COPY.blurb}
        rows={
          <>
            <BriefRow
              icon={<Timer size={16} weight="fill" />}
              label="Two minutes"
              text="Long enough to think, short enough that you write rather than polish."
            />
            <BriefRow
              icon={<CheckCircle size={16} weight="fill" />}
              label="Checked as you type"
              text="Four things an overview does. The list under the box ticks them off."
            />
          </>
        }
        action={
          <button type="button" className={ACTION} onClick={() => setScreen("play")}>
            {COPY.start}
          </button>
        }
        tip={kind.tip}
      />
    );
  }

  if (screen === "done") {
    return (
      <Receipt
        kind={kind}
        title={done ? COPY.passed : COPY.missed}
        note={sprint.why}
        record={{
          score: { correct: passed, outOf: sprint.checks.length, unit: "checks" },
          durationSeconds: Math.round(
            (run && endedAt
              ? endedAt - run.startedAt
              : (OVERVIEW_SECONDS - left) * 1000) / 1000,
          ),
          // An empty box files as an attempt worth nothing rather than not at
          // all — the same gate the introduction sprint uses.
          worked: words > 0,
          details: {
            ...run?.details,
            round: "overview",
            topic: sprint.id,
            words,
            checksPassed: passed,
            checksTotal: sprint.checks.length,
            secondsUsed: OVERVIEW_SECONDS - left,
            missed: sprint.checks.filter((_, i) => !states[i]).map((c) => c.label),
            text: text.slice(0, 1000),
          },
        }}
        stats={
          <>
            <Stat
              label="Checks"
              value={`${passed}/${sprint.checks.length}`}
              tone={done ? "good" : "plain"}
            />
            <Stat label="Words" value={words} />
            <Stat label="Time used" value={formatClock(OVERVIEW_SECONDS - left)} />
          </>
        }
        onAgain={onAgain ?? restart}
      >
        <div className="space-y-3">
          {words > 0 && (
            <div className="rounded-xl border border-border/70 bg-background/60 px-4 py-3">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted">Yours</p>
              <p className="text-sm leading-relaxed text-foreground/90">{text.trim()}</p>
            </div>
          )}
          <div className="rounded-xl bg-secondary/40 px-4 py-3 ring-1 ring-border">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted">
              {COPY.model}
            </p>
            <p className="text-sm leading-relaxed text-foreground">{sprint.model}</p>
          </div>
          <ul className="space-y-1.5">
            {sprint.checks.map((check, i) => (
              <li key={i} className="flex items-start gap-2">
                {states[i] ? (
                  <CheckCircle size={15} weight="fill" className="mt-px shrink-0 text-primary" />
                ) : (
                  <Circle size={15} weight="bold" className="mt-px shrink-0 text-muted/40" />
                )}
                <span className={`text-[13px] leading-snug ${states[i] ? "text-foreground" : "text-muted"}`}>
                  {check.label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Receipt>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <div className="mx-auto w-full max-w-2xl space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
              {COPY.visual}
            </p>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                left <= 20 ? "bg-coral/10 text-coral" : "bg-secondary/60 text-muted"
              }`}
            >
              <Timer size={13} weight="fill" />
              {formatClock(left)}
            </span>
          </div>

          <VisualView visual={sprint.visual} />

          <textarea
            ref={areaRef}
            value={text}
            onChange={(e) => setText(e.target.value.replace(/[\r\n]+/g, " "))}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Tab") e.preventDefault();
            }}
            rows={3}
            placeholder={COPY.placeholder}
            aria-label={COPY.title}
            className="w-full resize-none rounded-2xl border border-border bg-surface px-4 py-3.5 text-[15px] leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted/60 focus:border-primary/50"
          />

          <div>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted">
              {COPY.checklist}
            </p>
            <ul className="space-y-1.5">
              {sprint.checks.map((check, i) => (
                <li key={i} className="flex items-start gap-2">
                  {states[i] ? (
                    <CheckCircle size={16} weight="fill" className="mt-px shrink-0 text-primary" />
                  ) : (
                    <Circle size={16} weight="bold" className="mt-px shrink-0 text-muted/40" />
                  )}
                  <span
                    className={`text-[13px] leading-snug ${
                      states[i] ? "font-semibold text-foreground" : "text-muted"
                    }`}
                  >
                    {check.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <Band
        tone={done ? "right" : "plain"}
        title={done ? COPY.passed : `${passed}/${sprint.checks.length}`}
        body={done ? undefined : COPY.words(words)}
        action={
          <button type="button" className={ACTION} onClick={finish}>
            {COPY.finish}
          </button>
        }
      />
    </div>
  );
}
