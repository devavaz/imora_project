"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CheckCircle,
  Circle,
  Clock,
  Compass,
  Headphones,
  Microphone,
  PencilLine,
  Sparkle,
} from "@phosphor-icons/react";
import type { PlanTask, TaskType } from "@/lib/planner/plan";

// Presentation for a planner task type (Today's Route pulls these from the plan).
export const TASK_PRESENTATION: Record<TaskType, { label: string; icon: React.ElementType; tint: string }> = {
  listening: { label: "Listening", icon: Headphones, tint: "text-violet-500" },
  reading: { label: "Reading", icon: BookOpen, tint: "text-blue-500" },
  writing: { label: "Writing", icon: PencilLine, tint: "text-coral" },
  speaking: { label: "Speaking", icon: Microphone, tint: "text-emerald-500" },
  vocab: { label: "Vocabulary", icon: BookOpen, tint: "text-amber-500" },
};

/**
 * Skill identity as a left rule, not a fill.
 *
 * A skill hue is an *identifier*, so it only ever appears as an icon glyph or
 * a 2px rule — never as a tinted background. Pair with `TILE` below, which
 * supplies the hairline on the other three sides; the rule is the one edge
 * carrying colour.
 */
export const SKILL_BORDER = {
  reading: "border-l-blue-500/70",
  listening: "border-l-violet-500/70",
  writing: "border-l-coral/70",
  speaking: "border-l-emerald-500/70",
  vocab: "border-l-amber-500/70",
} as const;

/** Neutral tile shell: hairline on three sides, 2px on the left for the rule. */
export const TILE =
  "border border-l-2 border-black/[0.06] bg-surface/40 transition-colors hover:bg-surface/70";

/**
 * Plan titles are stored with a leading skill name ("Listening: Cambridge 18
 * Test 1") because Telegram reminders render them without any icon. In the card
 * the skill is already carried by the icon and the eyebrow, so the prefix is
 * dead weight — and it's what pushes titles into truncation on mobile.
 *
 * Drill tasks are the exception: their stored title is the passage topic
 * ("Reading: Coral reefs"), so dropping the prefix would leave a bare noun with
 * nothing saying it's a drill. Those get "drill" appended instead.
 *
 * Display-only: the stored title is never rewritten.
 */
export function taskDisplayTitle(task: PlanTask): string {
  const title = task.title
    .replace(/^(Reading|Listening|Writing|Speaking|Vocabulary):\s*/i, "")
    .replace(/^(Writing|Speaking|Reading|Listening)\s+(?=(Task|Part|Section|Passage)\b)/i, "")
    .replace(/\s+Test (\d+)$/i, " · Test $1");

  const isDrill = task.href.startsWith("/drills");
  return isDrill && !/\bdrills?$/i.test(title) ? `${title} drill` : title;
}

/** The weakest / unassessed skill, used whenever there's no plan for today. */
export type RouteFallback = {
  key: "listening" | "reading" | "writing" | "speaking";
  label: string;
  icon: React.ElementType;
  tint: string;
  href: string;
  verb: string;
  band: number | null;
};

type TodayRouteProps = {
  loading: boolean;
  /** Today's plan tasks, already scrubbed of retired catalog links. */
  tasks: PlanTask[];
  fallback: RouteFallback;
  targetBand: number | null;
  /** Label of the most recent practice session, for the coach line. */
  lastSessionLabel: string | null;
};

function Card({ children }: { children: React.ReactNode }) {
  return <div className="pane overflow-hidden">{children}</div>;
}

export default function TodayRoute({
  loading,
  tasks,
  fallback,
  targetBand,
  lastSessionLabel,
}: TodayRouteProps) {
  const queryClient = useQueryClient();
  // Optimistic overlay while PATCH /api/planner is in flight.
  const [doneOverrides, setDoneOverrides] = useState<Record<string, boolean>>({});
  const isTaskDone = (task: PlanTask) => doneOverrides[task.id] ?? task.done ?? false;
  const toggleTask = (task: PlanTask) => {
    const next = !(doneOverrides[task.id] ?? task.done ?? false);
    setDoneOverrides((prev) => ({ ...prev, [task.id]: next }));
    void (async () => {
      try {
        const res = await fetch("/api/planner", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskId: task.id, done: next }),
        });
        if (!res.ok) throw new Error("toggle failed");
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["planner"] }),
          queryClient.invalidateQueries({ queryKey: ["home"] }),
        ]);
      } catch {
        setDoneOverrides((prev) => ({ ...prev, [task.id]: !next }));
      }
    })();
  };

  const doneCount = tasks.filter(isTaskDone).length;
  // The first task still open, promoted to the hero slot. Null once all are ticked.
  const nextTask = tasks.find((task) => !isTaskDone(task)) ?? null;
  // Everything else, open ones first, so what's up next sits directly under the hero.
  const queued = tasks
    .filter((task) => task !== nextTask)
    .sort((a, b) => Number(isTaskDone(a)) - Number(isTaskDone(b)));

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
        <div className="flex items-center gap-2 max-md:gap-1.5">
          <Compass size={16} weight="duotone" className="text-primary" />
          <span className="text-sm font-bold text-foreground max-md:text-xs">Today&apos;s Route</span>
        </div>
        {tasks.length > 0 ? (
          <div className="flex items-center gap-2.5">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-border/60 max-md:w-14">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{ width: `${Math.round((doneCount / tasks.length) * 100)}%` }}
              />
            </div>
            <span className="tag">
              {doneCount}/{tasks.length} done
            </span>
          </div>
        ) : (
          <span className="tag">Recommended</span>
        )}
      </div>

      <div className="p-6 max-md:p-3.5">
        {loading ? (
          <div className="flex items-center gap-5 rounded-lg bg-surface/40 p-5 max-md:gap-3 max-md:p-3">
            <div className="h-16 w-16 shrink-0 rounded-lg skeleton max-md:h-11 max-md:w-11" />
            <div className="flex-1 space-y-3 max-md:space-y-2">
              <div className="h-3 w-24 rounded-lg skeleton" />
              <div className="h-5 w-44 rounded-lg skeleton max-md:h-4 max-md:w-32" />
              <div className="h-2.5 w-full max-w-[260px] rounded-full skeleton" />
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-center gap-1.5 text-xs text-muted max-md:mb-2 max-md:text-[10px]">
              <Sparkle size={12} weight="duotone" className="text-amber-500" />
              <span>
                {nextTask
                  ? <>From your study plan for <span className="font-bold text-foreground">today</span> — let&apos;s knock it out.</>
                  : tasks.length > 0
                    ? <>All <span className="font-bold text-foreground">{tasks.length} tasks</span> cleared — tomorrow&apos;s route is already lined up.</>
                    : lastSessionLabel
                      ? <>Last session: <span className="font-bold text-foreground">{lastSessionLabel}</span> — keep the momentum!</>
                      : "Let's find your starting band — pick a skill and dive in."}
              </span>
            </div>

            {nextTask ? (
              (() => {
                const pres = TASK_PRESENTATION[nextTask.type];
                const Icon = pres.icon;
                return (
                  <div className={`flex items-center gap-5 rounded-lg p-5 max-md:gap-3 max-md:p-3 ${TILE} ${SKILL_BORDER[nextTask.type]}`}>
                    <button
                      type="button"
                      onClick={() => toggleTask(nextTask)}
                      title="Mark as done"
                      className="shrink-0 text-border transition-colors hover:text-primary max-md:hidden"
                    >
                      <Circle size={22} weight="bold" />
                    </button>
                    <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-black/[0.06] max-md:h-11 max-md:w-11 ${pres.tint}`}>
                      <Icon size={30} weight="duotone" className="max-md:!size-[22px]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`flex items-center gap-2 text-xs font-semibold max-md:text-[10px] ${pres.tint}`}>
                        <span>{pres.label}</span>
                        <span className="inline-flex items-center gap-1 text-muted">
                          <Clock size={11} weight="duotone" />{nextTask.timeEstimate}
                        </span>
                      </p>
                      <h3 className="mt-0.5 text-lg font-bold text-foreground max-md:text-sm max-md:truncate">
                        {taskDisplayTitle(nextTask)}
                      </h3>
                      {nextTask.count != null && (
                        <p className="mt-1 text-xs text-muted max-md:text-[10px]">
                          {nextTask.count} {nextTask.unit ?? "questions"}
                        </p>
                      )}
                    </div>
                    <Link
                      href={nextTask.href}
                      className="flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97] max-md:px-4 max-md:py-2.5 max-md:text-xs"
                    >
                      Start
                      <ArrowRight size={16} weight="bold" className="max-md:size-[13px]" />
                    </Link>
                  </div>
                );
              })()
            ) : tasks.length > 0 ? (
              <div className={`flex items-center gap-5 rounded-lg p-5 max-md:gap-3 max-md:p-3 ${TILE} border-l-primary/70`}>
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-white text-primary ring-1 ring-black/[0.06] max-md:h-11 max-md:w-11">
                  <CheckCircle size={30} weight="duotone" className="max-md:!size-[22px]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-primary max-md:text-[10px]">Route cleared</p>
                  <h3 className="mt-0.5 text-lg font-bold text-foreground max-md:text-sm">
                    You&apos;re done for today
                  </h3>
                  <p className="mt-1 text-xs text-muted max-md:text-[10px]">
                    Extra {fallback.label} practice would lift your weakest skill.
                  </p>
                </div>
                <Link
                  href={fallback.href}
                  className="flex items-center gap-2 rounded-lg bg-surface px-6 py-3 text-sm font-bold text-foreground transition-colors hover:bg-border/60 active:scale-[0.97] max-md:px-4 max-md:py-2.5 max-md:text-xs"
                >
                  Keep going
                  <ArrowRight size={16} weight="bold" className="max-md:size-[13px]" />
                </Link>
              </div>
            ) : (
              <div className={`flex items-center gap-5 rounded-lg p-5 max-md:gap-3 max-md:p-3 ${TILE} ${SKILL_BORDER[fallback.key]}`}>
                <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-black/[0.06] max-md:h-11 max-md:w-11 ${fallback.tint}`}>
                  <fallback.icon size={30} weight="duotone" className="max-md:!size-[22px]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-semibold max-md:text-[10px] ${fallback.tint}`}>
                    {fallback.band === null
                      ? "Not assessed yet"
                      : `Your weakest skill · Band ${fallback.band.toFixed(1)}`}
                  </p>
                  <h3 className="mt-0.5 text-lg font-bold text-foreground max-md:text-sm max-md:truncate">
                    {fallback.verb}
                  </h3>
                  <p className="mt-1 text-xs text-muted max-md:text-[10px]">
                    {fallback.band === null
                      ? `Take a ${fallback.label} session to get your first band estimate.`
                      : targetBand
                        ? `Lift ${fallback.label} toward your Band ${targetBand.toFixed(1)} goal.`
                        : `Focus on ${fallback.label} to raise your overall band.`}
                  </p>
                </div>
                <Link
                  href={fallback.href}
                  className="flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97] max-md:px-4 max-md:py-2.5 max-md:text-xs"
                >
                  Start
                  <ArrowRight size={16} weight="bold" className="max-md:size-[13px]" />
                </Link>
              </div>
            )}

            {/* Rest of today's route — open tasks first, ticked ones sink. */}
            {queued.length > 0 && (
              <>
                <ul className="mt-2.5 space-y-1.5">
                  {queued.map((task) => {
                    const pres = TASK_PRESENTATION[task.type];
                    const Icon = pres.icon;
                    const done = isTaskDone(task);
                    return (
                      <li
                        key={task.id}
                        className={`flex items-center gap-2.5 rounded-lg px-3 py-2 max-md:gap-2 max-md:px-2.5 max-md:py-1.5 ${
                          done
                            ? "border border-l-2 border-transparent bg-surface/40"
                            : `${TILE} ${SKILL_BORDER[task.type]}`
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleTask(task)}
                          title={done ? "Mark as not done" : "Mark as done"}
                          className={`shrink-0 transition-colors ${done ? "text-primary" : "text-border hover:text-primary"}`}
                        >
                          {done
                            ? <CheckCircle size={18} weight="fill" />
                            : <Circle size={18} weight="bold" />}
                        </button>
                        <Icon
                          size={15}
                          weight="duotone"
                          className={`shrink-0 ${done ? "text-muted" : pres.tint}`}
                        />
                        <span
                          className={`min-w-0 flex-1 truncate text-xs font-semibold max-md:text-[11px] ${
                            done ? "text-muted line-through decoration-1" : "text-foreground"
                          }`}
                        >
                          {taskDisplayTitle(task)}
                        </span>
                        <span className="shrink-0 text-[10px] font-medium text-muted max-md:hidden">
                          {task.timeEstimate}
                        </span>
                        {!done && (
                          <Link
                            href={task.href}
                            className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-muted transition-colors hover:bg-surface hover:text-foreground max-md:px-1.5"
                          >
                            Start
                            <ArrowRight size={11} weight="bold" />
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <Link
                  href="/planner"
                  className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-muted transition-colors hover:text-primary"
                >
                  View study plan
                  <ArrowRight size={11} weight="bold" />
                </Link>
              </>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
