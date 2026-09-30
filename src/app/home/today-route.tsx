"use client";

import Link from "next/link";
import { ArrowRight, CalendarPlus, Check, CheckCircle, Circle, Compass, ListChecks } from "@phosphor-icons/react";
import ProgressEdge from "@/components/home/progress-edge";
import { SKILL } from "@/components/ui/skill";
import type { PlanTask, TaskType } from "@/lib/planner/plan";
import { withPlanReturn } from "@/lib/plan-return";

/**
 * Presentation for a planner task type.
 *
 * Derived from `SKILL` — the one place a skill's identity lives — rather than
 * restated here. This map used to be a hand-written third copy and had already
 * drifted (vocab carried BookOpen while `SKILL` carried Cards).
 */
const TASK_PRESENTATION: Record<TaskType, { label: string; icon: React.ElementType; tint: string }> =
  Object.fromEntries(
    Object.entries(SKILL).map(([key, s]) => [key, { label: s.label, icon: s.icon, tint: s.glyph }]),
  ) as Record<TaskType, { label: string; icon: React.ElementType; tint: string }>;

/** A reader's own to-do ("Gym") is not practice: neutral glyph, no skill name. */
const TODO_PRESENTATION = { label: "To-do", icon: ListChecks, tint: "text-muted" };

/** `type` stays a real skill on a to-do, so check `todo` before keying by it. */
function presentation(task: PlanTask) {
  return task.todo ? TODO_PRESENTATION : TASK_PRESENTATION[task.type];
}

/**
 * Neutral tile shell: one hairline, all four sides.
 *
 * The left edge used to be 2px and tinted with the skill hue, exported here as
 * a `SKILL_BORDER` map read off `SKILL[...].rule`. On a card holding a stack of
 * these the rules lined up into a column of coloured stripes down the left
 * margin, which reads as decoration rather than as identity. The hue is already
 * on the 14px glyph and in the eyebrow label, so the stripe was a third copy of
 * a fact the row had stated twice. Identity stays on the glyph; the tile is
 * neutral.
 */
export const TILE =
  "border border-black/[0.06] bg-surface/40 transition-colors hover:bg-surface/70";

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
  /**
   * Persist a tick. The card is presentational: it does not own the plan, so
   * it does not own the write either — the owner patches the query cache
   * synchronously and `tasks` comes back with `done` already flipped, which is
   * what makes the checkbox move in the same frame as the click. See
   * `usePlanTaskToggle` in `plan-sync.ts`.
   */
  onToggle: (task: PlanTask, done: boolean) => void;
};

/**
 * The card shell.
 *
 * Every other card on the dashboard wears a divider under its header. This one
 * does not: it is the page's first instruction, and the thing that separates
 * its header from its body is the progress rule fused to the card's top edge —
 * clipped by the pane's own corner radius, so it reads as part of the card
 * rather than a widget parked inside it. That rule is also the only progress
 * indicator; the header carries a plain count, not a second bar.
 */
function Card({ progress, children }: { progress: number | null; children: React.ReactNode }) {
  return (
    <section className="pane relative overflow-hidden">
      {progress !== null && <ProgressEdge pct={progress} />}
      {children}
    </section>
  );
}

/** Small circular tick. The one control that writes to the plan. */
function TickButton({
  done,
  onClick,
  size = 20,
}: {
  done: boolean;
  onClick: () => void;
  size?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={done}
      aria-label={done ? "Mark as not done" : "Mark as done"}
      title={done ? "Mark as not done" : "Mark as done"}
      className={`shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        done ? "text-primary" : "text-border hover:text-primary"
      }`}
    >
      {done ? <CheckCircle size={size} weight="fill" /> : <Circle size={size} weight="bold" />}
    </button>
  );
}

/**
 * The hero slot: the single next thing to do, led by type rather than by a
 * chrome box. Eyebrow (skill · time) → title → detail → one green CTA. The
 * 64px icon plate this replaced was the loudest object in the card and said
 * nothing the coloured eyebrow does not.
 */
function Hero({
  eyebrow,
  title,
  detail,
  href,
  cta,
  ctaTone = "primary",
  tick,
}: {
  eyebrow: React.ReactNode;
  title: string;
  detail?: React.ReactNode;
  href: string;
  cta: string;
  ctaTone?: "primary" | "quiet";
  tick?: React.ReactNode;
}) {
  return (
    <div
      className={`group/hero rounded-xl px-4 py-3.5 max-md:px-3.5 max-md:py-3 ${TILE}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold uppercase tracking-[0.07em] max-md:text-[10px]">
          {eyebrow}
        </div>
        {tick}
      </div>

      <div className="mt-1.5 flex items-end justify-between gap-4 max-md:flex-col max-md:items-stretch max-md:gap-2.5">
        <div className="min-w-0">
          <h3 className="text-[19px] font-bold leading-tight tracking-[-0.015em] text-foreground max-md:text-[16px]">
            {title}
          </h3>
          {detail && (
            <p className="mt-0.5 text-[11px] text-muted">{detail}</p>
          )}
        </div>
        <Link
          href={href}
          className={`flex shrink-0 items-center justify-center gap-1.5 px-4 text-[13px] font-bold max-md:w-full ${
            ctaTone === "primary" ? "btn-solid btn-solid-sm" : "btn-ghost btn-ghost-sm"
          }`}
        >
          {cta}
          <ArrowRight
            size={15}
            weight="bold"
            className="transition-transform duration-200 group-hover/hero:translate-x-0.5"
          />
        </Link>
      </div>
    </div>
  );
}

export default function TodayRoute({
  loading,
  tasks,
  fallback,
  onToggle,
}: TodayRouteProps) {
  const isTaskDone = (task: PlanTask) => task.done ?? false;
  const toggleTask = (task: PlanTask) => onToggle(task, !isTaskDone(task));

  const doneCount = tasks.filter(isTaskDone).length;
  const openTasks = tasks.filter((task) => !isTaskDone(task));
  // The first task still open, promoted to the hero slot. Null once all are ticked.
  const nextTask = openTasks[0] ?? null;
  // Everything else, open ones first, so what's up next sits directly under the hero.
  const queued = tasks
    .filter((task) => task !== nextTask)
    .sort((a, b) => Number(isTaskDone(a)) - Number(isTaskDone(b)));

  return (
    <Card progress={tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : null}>
      <div className="px-5 pb-4 pt-5 max-md:px-3.5 max-md:pb-3.5 max-md:pt-4">
        {/* Header — no divider; the top-edge rule does that job. */}
        <div className="mb-3 flex items-start justify-between gap-3 max-md:mb-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Compass size={16} weight="duotone" className="shrink-0 text-primary" />
              <h2 className="text-sm font-bold tracking-tight text-foreground max-md:text-[13px]">
                Today&apos;s Plan
              </h2>
            </div>
          </div>
          {tasks.length > 0 && (
            <span className="tag shrink-0 tabular-nums">
              <span className="text-sm font-bold text-foreground">{doneCount}</span>
              <span className="text-border">/</span>
              {tasks.length}
            </span>
          )}
        </div>

        {loading ? (
          <div className="rounded-xl bg-surface/40 px-4 py-3.5 max-md:px-3.5 max-md:py-3">
            <div className="h-3 w-24 rounded-full skeleton" />
            <div className="mt-2.5 flex items-end justify-between gap-4">
              <div className="flex-1 space-y-2">
                <div className="h-5 w-52 rounded-lg skeleton max-md:w-36" />
                <div className="h-2.5 w-28 rounded-full skeleton" />
              </div>
              <div className="h-9 w-24 rounded-lg skeleton max-md:hidden" />
            </div>
          </div>
        ) : (
          <>
            {nextTask ? (
              (() => {
                const pres = presentation(nextTask);
                const Icon = pres.icon;
                return (
                  <Hero
                    eyebrow={
                      <>
                        <Icon size={14} weight="duotone" className={`shrink-0 ${pres.tint}`} />
                        <span className={pres.tint}>{pres.label}</span>
                        <span className="text-border">·</span>
                        <span className="truncate font-semibold normal-case tracking-normal text-muted">
                          {nextTask.timeEstimate}
                        </span>
                      </>
                    }
                    title={taskDisplayTitle(nextTask)}
                    detail={
                      nextTask.count != null
                        ? `${nextTask.count} ${nextTask.unit ?? "questions"}`
                        : undefined
                    }
                    href={withPlanReturn(nextTask.href, "/home")}
                    cta="Start"
                    tick={<TickButton done={false} onClick={() => toggleTask(nextTask)} />}
                  />
                );
              })()
            ) : tasks.length > 0 ? (
              <Hero
                eyebrow={
                  <>
                    <Check size={14} weight="bold" className="shrink-0 text-primary" />
                    <span className="text-primary">Plan complete</span>
                  </>
                }
                title="You're done for today"
                detail={`Extra ${fallback.label} practice would lift your weakest skill.`}
                href={fallback.href}
                cta="Keep going"
                ctaTone="quiet"
              />
            ) : (
              // Nothing planned for today. Nothing is generated for a student
              // any more, so the one honest next step is to plan the week —
              // not a guessed skill, which for a reset or brand-new account
              // was always "Run Listening drills" because it is first.
              <Hero
                eyebrow={
                  <>
                    <CalendarPlus size={14} weight="duotone" className="shrink-0 text-primary" />
                    <span className="text-primary">No plan yet</span>
                  </>
                }
                title="Plan your week"
                detail="Pick your drills, sections and passages. Two full mocks close the week."
                href="/planner"
                cta="Plan"
              />
            )}

            {/* Rest of today's route — open tasks first, ticked ones sink.
             * Flat rows, no tiles: the hero is the only bordered object in the
             * card, which is what keeps the two tiers from reading as one wall
             * of boxes. Identity survives in the 15px glyph. */}
            {queued.length > 0 && (
              <ul className="mt-3 max-md:mt-2.5">
                {queued.map((task, i) => {
                  const pres = presentation(task);
                  const Icon = pres.icon;
                  const done = isTaskDone(task);
                  return (
                    <li
                      key={task.id}
                      className="stagger-row flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface/70 max-md:gap-2 max-md:px-1.5"
                      style={{ animationDelay: `${60 + i * 45}ms` }}
                    >
                      <TickButton done={done} onClick={() => toggleTask(task)} size={18} />
                      <Icon
                        size={15}
                        weight="duotone"
                        className={`shrink-0 ${done ? "text-muted/40" : pres.tint}`}
                      />
                      <span
                        className={`min-w-0 flex-1 truncate text-[13px] font-semibold max-md:text-xs ${
                          done ? "text-muted line-through decoration-border" : "text-foreground"
                        }`}
                      >
                        {taskDisplayTitle(task)}
                      </span>
                      <span
                        className={`shrink-0 tabular-nums text-[11px] font-semibold ${
                          done ? "text-muted/55" : "text-muted"
                        }`}
                      >
                        {task.timeEstimate}
                      </span>
                      {done ? (
                        <span className="size-[26px] shrink-0" aria-hidden />
                      ) : (
                        <Link
                          href={withPlanReturn(task.href, "/home")}
                          aria-label={`Start ${taskDisplayTitle(task)}`}
                          className="flex size-[26px] shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-primary"
                        >
                          <ArrowRight size={14} weight="bold" />
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {tasks.length > 0 && (
              <div
                className={`mt-3 max-md:mt-2.5 ${
                  queued.length > 0 ? "border-t border-border/60 pt-2.5" : ""
                }`}
              >
                <Link
                  href="/planner"
                  className="group/link inline-flex items-center gap-1.5 text-[11px] font-bold text-muted transition-colors hover:text-primary"
                >
                  View study plan
                  <ArrowRight
                    size={11}
                    weight="bold"
                    className="transition-transform duration-200 group-hover/link:translate-x-0.5"
                  />
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
