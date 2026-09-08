"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Sparkle, Timer } from "@phosphor-icons/react";

import type { SprintPrompt } from "@/data/drills/productive/content";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { formatClock, words } from "@/lib/speaking/stats";
import { cn } from "@/lib/utils";
import { ACTION, Band, Brief, GHOST, Receipt, Stat } from "./shell";
import { TaskCard } from "./deck-drill";

const SPRINT_SECONDS = 180;

/**
 * Introduction sprint: three minutes, one introduction, a live checklist.
 *
 * The checklist is the instant half — a paraphrase (the task's words not
 * copied verbatim), a position (an opinion verb), a length in the 40–70
 * word window — and it updates as the reader types, so the shape of a good
 * introduction is learned by watching three ticks land. The AI band on the
 * paragraph is the Pro half; here it is a stub that shows what the panel
 * will look like, since the grade route is not wired to this surface yet.
 */
export default function SprintDrill({ kind, prompts }: { kind: ProductiveKind; prompts: SprintPrompt[] }) {
  const [screen, setScreen] = useState<"brief" | "play" | "done">("brief");
  const [round, setRound] = useState(0);
  const [text, setText] = useState("");
  const [left, setLeft] = useState(SPRINT_SECONDS);
  const [graded, setGraded] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const prompt = prompts[round % prompts.length]!;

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

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("play")} />;

  if (screen === "done") {
    const ticks = [checks.paraphrased, checks.position, checks.length].filter(Boolean).length;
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
        onAgain={() => {
          setRound((r) => r + 1);
          setText("");
          setLeft(SPRINT_SECONDS);
          setGraded(false);
          setScreen("play");
        }}
      >
        {checks.count >= 20 && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4">
            {!graded ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-700">
                    <Sparkle size={16} weight="fill" /> Band this introduction
                  </p>
                  <p className="text-xs text-muted">Task Response only, one of your 6 daily grades. Pro.</p>
                </div>
                <button type="button" className={GHOST} onClick={() => setGraded(true)}>
                  Grade with AI
                </button>
              </div>
            ) : (
              <MockGrade text={text} />
            )}
          </div>
        )}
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

/** What the graded panel will look like. Static until the grade route is wired to sprints. */
function MockGrade({ text }: { text: string }) {
  const count = words(text).length;
  const band = count < 40 ? 5.5 : count > 70 ? 6 : 6.5;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold tabular-nums">{band}</span>
        <span className="text-sm font-semibold text-amber-700">Task Response · preview</span>
      </div>
      <p className="text-sm leading-relaxed text-foreground/85">
        The position is clear and the paraphrase avoids the task&apos;s wording. The roadmap sentence promises two
        reasons but names neither, which is what holds this at {band}: “because of its social and economic effects”
        is a category, not a reason.
      </p>
      <p className="text-xs text-muted">Sample output. The live grade will come from the same route the writing exam uses.</p>
    </div>
  );
}
