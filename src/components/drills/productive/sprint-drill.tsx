"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Sparkle, Timer } from "@phosphor-icons/react";

import GradePanel from "@/components/GradePanel";
import type { SprintPrompt } from "@/data/drills/productive/content";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { useGrade } from "@/hooks/useGrade";
import { formatClock, words } from "@/lib/speaking/stats";
import { cn } from "@/lib/utils";
import { ACTION, Band, Brief, GHOST, Receipt, Stat, useDrillSession, type DrillRecord } from "./shell";
import { TaskCard } from "./deck-drill";

const SPRINT_SECONDS = 180;

/**
 * The task string the grader is given, and the reason it is worded this way.
 *
 * `/api/grade` decides the criteria and the expected length from this one
 * string. "Task 2" alone buys the 250-word minimum and the four-criterion
 * rubric, and a 55-word introduction sent under it comes back marked as an
 * essay 195 words short — the model is explicitly told to penalise the first
 * criterion for a response too short to develop its ideas. The word
 * "introduction" is what switches `lib/ielts-rubric.ts` to the one criterion
 * a paragraph can actually evidence and to the 40–70 window this drill
 * teaches.
 */
const GRADE_TASK_TYPE = "Academic Writing Task 2 — introduction only";

/**
 * What the reader already did before reaching the sprint, for the session
 * the sprint writes at the end of it.
 *
 * A Task 2 run is the deck, the paragraph rebuild, the examiner pick and
 * then this, handed straight from one to the next with no receipt in
 * between — so the sprint's receipt is the only one on the whole run, and
 * the only chance any of it has to be written down. See `task-player.tsx`.
 */
export interface SprintRun {
  /** ms epoch the run opened, not the sprint — the whole session's clock. */
  startedAt: number;
  /** The earlier rounds' own numbers, filed alongside the sprint's. */
  details: Record<string, unknown>;
}

/**
 * Introduction sprint: three minutes, one introduction, a live checklist.
 *
 * The checklist is the instant half — a paraphrase (the task's words not
 * copied verbatim), a position (an opinion verb), a length in the 40–70
 * word window — and it updates as the reader types, so the shape of a good
 * introduction is learned by watching three ticks land. The AI band on the
 * paragraph is the Pro half, graded by the same route and drawn on the same
 * report card as the writing exam's.
 *
 * **This drill holds its own practice-session write.** Every other receipt
 * files on mount, which it can, because everything it knows is already
 * known. The band here lands seconds *later* — the reader has to ask for
 * it, and it costs one of their daily grades — so filing on mount would
 * write the run and then learn the most interesting thing about it. The
 * session is therefore written when the grade settles, or on the way out if
 * the reader never asks for one, whichever comes first; `useDrillSession`
 * makes that one write either way.
 */
export default function SprintDrill({
  kind,
  prompts,
  run,
}: {
  kind: ProductiveKind;
  prompts: SprintPrompt[];
  /** The rounds played before this one. Absent: the sprint is the whole run. */
  run?: SprintRun;
}) {
  const [screen, setScreen] = useState<"brief" | "play" | "done">("brief");
  const [round, setRound] = useState(0);
  const [text, setText] = useState("");
  const [left, setLeft] = useState(SPRINT_SECONDS);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const prompt = prompts[round % prompts.length]!;
  const session = useDrillSession(kind);
  // Destructured because the hook hands back a fresh object every render and
  // these two do not change: an effect that depended on the object would tear
  // down and re-run — and so fire its leave-write — on every keystroke.
  const { save: saveSession, reset: resetSession } = session;
  /**
   * The run this sprint closes, captured once on mount.
   *
   * Cleared by "Another set", because that replays the sprint alone — a new
   * prompt and three more minutes, not the deck and the two rounds before
   * it. Left in place, the second introduction would be filed carrying the
   * first run's deck numbers and a duration that started before it.
   */
  const [runContext, setRunContext] = useState(run);
  const { status, grade, error, proOnly, mock, run: requestGrade, reset: resetGrade } = useGrade();

  useEffect(() => {
    if (screen !== "play") return;
    areaRef.current?.focus();
    const id = setInterval(() => {
      setLeft((t) => {
        if (t <= 1) {
          clearInterval(id);
          setScreen("done");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [screen]);

  const checks = useMemo(() => {
    const w = words(text);
    const count = w.length;
    const lower = ` ${w.join(" ")} `;
    const copied = prompt.taskWords.filter((t) => lower.includes(` ${t.toLowerCase()} `)).length;
    const paraphrased = count >= 15 && copied <= Math.ceil(prompt.taskWords.length / 3);
    const position = /\b(i (strongly |firmly |partly )?(agree|disagree|believe|think|argue|would argue)|in my (view|opinion)|this essay (will )?argues?|my view is)\b/i.test(text);
    const length = count >= 40 && count <= 70;
    return { count, copied, paraphrased, position, length };
  }, [text, prompt]);

  const ticks = [checks.paraphrased, checks.position, checks.length].filter(Boolean).length;
  // The route refuses anything under 20 characters, and there is nothing an
  // examiner could say about less than that anyway.
  const gradeable = checks.count >= 20;

  const buildRecord = useCallback(
    (): DrillRecord => ({
      score: { correct: ticks, outOf: 3, unit: "checklist" },
      durationSeconds: Math.round(
        (runContext ? Date.now() - runContext.startedAt : (SPRINT_SECONDS - left) * 1000) / 1000,
      ),
      // Three minutes of an empty box is a run that reached the receipt
      // without producing anything to mark. It still files, as an incomplete
      // attempt worth nothing — the same gate every other drill uses.
      worked: checks.count > 0,
      details: {
        ...runContext?.details,
        round: "sprint",
        prompt: prompt.id,
        words: checks.count,
        taskWordsCopied: checks.copied,
        paraphrased: checks.paraphrased,
        position: checks.position,
        inLengthWindow: checks.length,
        checklist: ticks,
        // What they actually wrote, so the attempt is worth opening later.
        // Capped well under the 24KB the session details allow — three
        // minutes of typing cannot reach it, and a paste could.
        text: text.slice(0, 4000),
        // A band only when a real examiner produced one. `mock` means AI
        // grading is switched off and these numbers came from the stand-in
        // (`lib/grade-mock.ts`); filed here it would be indistinguishable
        // from a measurement forever after.
        ...(grade && !mock
          ? {
              band: grade.band,
              criteria: grade.criteria.map((c) => ({ name: c.name, band: c.band })),
            }
          : {}),
      },
    }),
    [ticks, runContext, left, checks, prompt.id, text, grade, mock],
  );

  // Kept in a ref so the write on the way out carries the numbers as they
  // stand when the reader leaves, not as they stood when the effect was set
  // up. Synced first, and declared first on purpose: effects run in the order
  // they are written, so by the time the two below read it, the commit that
  // delivered the grade has already put it here.
  const latest = useRef(buildRecord);
  useEffect(() => {
    latest.current = buildRecord;
  }, [buildRecord]);

  // The grade came back — or failed, or was refused. Either way the question
  // is settled and the run can be filed with whatever it proved.
  useEffect(() => {
    if (screen !== "done" || (status !== "done" && status !== "error")) return;
    saveSession(latest.current());
  }, [screen, status, saveSession]);

  useEffect(() => {
    if (screen !== "done") {
      // A new run on the same drill: the write below is closed, open the next.
      resetSession();
      return;
    }
    // Nothing to grade, so nothing to wait for.
    if (!gradeable) {
      saveSession(latest.current());
      return;
    }
    // The reader was offered a band and is leaving without one — "Another
    // set", the back link, or the tab closing. React runs every cleanup
    // before any body, so this still sees the finished run's numbers rather
    // than the empty ones the next render has already prepared. `keepalive`
    // because the last of those routes gives the request no runway.
    return () => saveSession(latest.current(), { keepalive: true });
  }, [screen, gradeable, saveSession, resetSession]);

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("play")} />;

  if (screen === "done") {
    return (
      <Receipt
        kind={kind}
        title={ticks === 3 ? "A complete introduction" : `${ticks} of 3 on the checklist`}
        note={
          checks.count === 0
            ? "Nothing written. Start typing the moment the clock starts — the first sentence is a paraphrase, and you already know the task."
            : !checks.position
              ? "No position. An examiner reading this introduction cannot tell what you will argue."
              : !checks.length
                ? checks.count < 40
                  ? "Short. Add the roadmap sentence: what each body paragraph will do."
                  : "Long. An introduction over 70 words is eating your body paragraphs' time."
                : "Paraphrase, position, roadmap — the shape is there. Now the band."
        }
        stats={
          <>
            <Stat label="Words" value={checks.count} tone={checks.length ? "good" : "warn"} hint="40–70" />
            <Stat label="Task words copied" value={checks.copied} tone={checks.paraphrased ? "good" : "warn"} />
            <Stat label="Time used" value={formatClock(SPRINT_SECONDS - left)} />
          </>
        }
        session={session}
        onAgain={() => {
          setRound((r) => r + 1);
          setText("");
          setLeft(SPRINT_SECONDS);
          resetGrade();
          setRunContext(undefined);
          setScreen("play");
        }}
      >
        {gradeable &&
          (status === "idle" ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-700">
                    <Sparkle size={16} weight="fill" /> Band this introduction
                  </p>
                  <p className="text-xs text-muted">Task Response only, one of your monthly AI grades. Pro.</p>
                </div>
                <button
                  type="button"
                  className={GHOST}
                  onClick={() =>
                    void requestGrade({
                      module: "writing",
                      taskType: GRADE_TASK_TYPE,
                      prompt: prompt.task,
                      text,
                    })
                  }
                >
                  Grade with AI
                </button>
              </div>
            </div>
          ) : (
            <GradePanel
              status={status}
              grade={grade}
              error={error}
              proOnly={proOnly}
              mock={mock}
              title="Your introduction, marked"
            />
          ))}
        <div className="rounded-xl border border-border/70 bg-background/60 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">What you wrote</p>
          <p className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/85">{text || "—"}</p>
        </div>
      </Receipt>
    );
  }

  const urgent = left <= 30;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-sm font-bold tabular-nums", urgent ? "bg-coral/10 text-coral" : "bg-secondary text-foreground")}>
              <Timer size={16} weight="bold" /> {formatClock(left)}
            </span>
            <span className="text-xs text-muted">{checks.count} words</span>
          </div>
          <TaskCard eyebrow="Task 2" text={prompt.task} />
          <textarea
            ref={areaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            placeholder="Paraphrase the task, state your position, say what each paragraph will do."
            className="min-h-[220px] w-full resize-none rounded-2xl border border-border bg-surface px-4 py-3 text-[16px] leading-[1.75] text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
            style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
          />
        </div>
      </div>
      <Band
        tone="plain"
        body={
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            <Tick on={checks.paraphrased} label="Paraphrased" hint={checks.copied > 0 ? `${checks.copied} task words copied` : undefined} />
            <Tick on={checks.position} label="Position stated" />
            <Tick on={checks.length} label="40–70 words" />
          </ul>
        }
        action={
          <button type="button" className={ACTION} onClick={() => setScreen("done")}>
            Finish
          </button>
        }
      />
    </div>
  );
}

function Tick({ on, label, hint }: { on: boolean; label: string; hint?: string }) {
  return (
    <li className={cn("inline-flex items-center gap-1.5 text-sm font-medium", on ? "text-primary" : "text-muted")}>
      <span className={cn("inline-flex h-4.5 w-4.5 items-center justify-center rounded-full border", on ? "border-primary bg-primary text-white" : "border-border")}>
        {on && <Check size={11} weight="bold" />}
      </span>
      {label}
      {!on && hint && <span className="text-xs text-muted/80">· {hint}</span>}
    </li>
  );
}

