"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog } from "@base-ui/react/dialog";
import { DateTime } from "luxon";
import {
  X,
  Headphones,
  BookOpenText,
  PencilSimpleLine,
  Microphone,
  Cards,
  Target,
  Plus,
  Minus,
  ArrowSquareOut,
  DotsSixVertical,
  Check,
  Trash,
  ArrowCounterClockwise,
  CaretLeft,
  CaretRight,
  ListChecks,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import { withPlanReturn } from "@/lib/plan-return";
import type { PlanTask, TaskMap, TaskType } from "@/lib/planner/types";
import {
  PLANNER_KEY,
  applyTaskDone,
  homeQueryKey,
  stampPlan,
  writePlan,
  type PlanShape,
} from "@/lib/planner/plan-cache";
import { todayQueryKey } from "@/lib/planner/today-query";
import {
  layoutDay,
  startFromTop,
  taskBox,
  yOf,
  HOUR_PX,
  SNAP_MINUTES,
  PILL_PX,
  type DaySession,
  type DaySkill,
} from "@/lib/planner/day-timeline";
import { clockMinutes, clockString } from "@/lib/planner/week";
import { toast } from "@/lib/toast";
import {
  DEFAULT_TITLE,
  TODO_TITLE,
  QUICK_MINUTES,
  QUICK_TYPES,
  TITLE_MAX,
  nextFreeStart,
  quickTask,
} from "@/lib/planner/quick-add";

/**
 * The day planner panel: a timeline of today — what the reader practised, at the time they practised it, newest at the
 * top, with a line at "now" and today's unfinished plan tasks above it.
 *
 * Today's plan tasks with a start time (`PlanTask.at`, set from the week's
 * start time) are drawn as blocks at that time and can be dragged to another;
 * tasks with no time wait in a list above the rail and are dragged onto it.
 * A task with no time is never given one the reader did not choose. Done work
 * is drawn from `practice_sessions`, which records when it finished and how
 * long it took — see `day-timeline.ts`.
 *
 * Dragging is pointer events rather than HTML5 drag-and-drop, which does not
 * fire on touch screens — and this panel is a bottom sheet on a phone.
 *
 * Its own module so the dock that every page carries (`LauncherDock`)
 * does not: this file brings the dialog, luxon, the layout and the drag code,
 * and it is fetched the first time a reader reaches for the button.
 */

/**
 * One soft ground and one ink per skill — the reference's palette: a pastel
 * card with a line icon in the saturated tone of the same hue, and the title
 * in the page's own text colour on top. Each pair is set for light and dark,
 * because a Tailwind `-50` wash turns into a glowing slab on the dark card.
 */
const SKILL_UI: Record<DaySkill, { icon: Icon; card: string; ink: string; dot: string }> = {
  listening: { icon: Headphones,       card: "bg-[#EFEBFC] dark:bg-[#2A2542]", ink: "text-[#7B61D9] dark:text-[#B4A3F3]", dot: "bg-[#7B61D9]" },
  reading:   { icon: BookOpenText,     card: "bg-[#E1EDFB] dark:bg-[#1E2C42]", ink: "text-[#3E7FD6] dark:text-[#8DB8F0]", dot: "bg-[#3E7FD6]" },
  writing:   { icon: PencilSimpleLine, card: "bg-[#FBE8E2] dark:bg-[#3C2722]", ink: "text-[#D8674C] dark:text-[#F0A08C]", dot: "bg-[#D8674C]" },
  speaking:  { icon: Microphone,       card: "bg-[#E2F2E5] dark:bg-[#1E3226]", ink: "text-[#3E9B5E] dark:text-[#8FD3A6]", dot: "bg-[#3E9B5E]" },
  vocab:     { icon: Cards,            card: "bg-[#FBEEDC] dark:bg-[#3A2E1D]", ink: "text-[#D9822B] dark:text-[#F2B878]", dot: "bg-[#D9822B]" },
  other:     { icon: Target,           card: "bg-[#E4EDEE] dark:bg-[#223033]", ink: "text-[#5A8A90] dark:text-[#9CC4C9]", dot: "bg-[#5A8A90]" },
};

/** Every to-do wears this one picture, on the neutral "other" card. */
const TODO_ICON: Icon = ListChecks;

/** Where the rail's lines start — the hour labels sit left of it. */
const GUTTER = 58;

/** Where a pill's lane starts and ends; a long span reaches further, like "Legs". */
const PILL_LANE = { left: GUTTER + 18, right: 46 };
const SPAN_LANE = { left: GUTTER + 10, right: 12 };

/**
 * One card on the rail — a plan task, a finished session, or the dragged
 * ghost. A pill carries the title over a line of when and how long; a span
 * (a long task or session) carries the title with its time at the right.
 */
function RailCard({
  skill,
  icon,
  title,
  sub,
  time,
  span,
  done = false,
}: {
  skill: DaySkill;
  /** Overrides the skill's icon — a to-do's own picture. */
  icon?: Icon;
  title: string;
  /** The pill's second line. */
  sub: string;
  /** The span's right-hand time. */
  time: string;
  span: boolean;
  done?: boolean;
}) {
  const ui = SKILL_UI[skill];
  const Icon = icon ?? ui.icon;
  return (
    <>
      {/* The icon sits on its own tile; a finished task's tile fills with the
          skill's ink and carries a tick. */}
      <span
        className={cn(
          "grid h-7 w-7 shrink-0 place-items-center rounded-[9px]",
          done ? ui.dot : "bg-white/80 dark:bg-white/10",
          span && "-mt-0.5",
        )}
      >
        {done ? (
          <Check size={14} weight="bold" className="text-white" />
        ) : (
          <Icon size={16} weight="bold" className={ui.ink} />
        )}
      </span>
      {span ? (
        <>
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-foreground">{title}</span>
          <span className="shrink-0 text-[12.5px] tabular-nums text-foreground/60">{time}</span>
        </>
      ) : (
        <span className="min-w-0 flex-1 leading-[1.15]">
          <span className="block truncate text-[14px] font-semibold text-foreground">{title}</span>
          <span className="mt-0.5 block truncate text-[12px] tabular-nums text-muted">{sub}</span>
        </span>
      )}
    </>
  );
}

/** `06:45–07:05` for a pill's second line. */
function range(startMs: number, minutes: number): string {
  return `${clock(startMs)}–${clock(startMs + minutes * 60_000)}`;
}



function clock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** A to-do's picture, else undefined (the skill's own). */
function ownIcon(t: Pick<PlanTask, "todo">): Icon | undefined {
  return t.todo ? TODO_ICON : undefined;
}

function taskSkill(t: PlanTask): DaySkill {
  if (ownIcon(t)) return "other";
  return t.type in SKILL_UI ? (t.type as DaySkill) : "other";
}


/**
 * Done and Delete on a card: shown on hover or keyboard focus with a mouse,
 * and on the selected card on a touch screen. Their own pointer-down stops
 * short of the card's, so pressing one never starts a drag.
 */
function CardActions({
  done,
  shown,
  span,
  onDone,
  onDelete,
}: {
  done: boolean;
  shown: boolean;
  span: boolean;
  onDone: () => void;
  onDelete: () => void;
}) {
  const btn =
    "grid h-7 w-7 place-items-center rounded-full bg-card/95 text-muted shadow-sm ring-1 ring-black/5 transition-colors dark:ring-white/10";
  return (
    <span
      className={cn(
        "absolute right-1.5 flex gap-1 opacity-0 transition-opacity duration-150",
        "group-hover/card:opacity-100 group-focus-within/card:opacity-100",
        span ? "top-2" : "top-1/2 -translate-y-1/2",
        shown && "opacity-100",
      )}
    >
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onDone();
        }}
        aria-label={done ? "Mark as not done" : "Mark as done"}
        title={done ? "Not done" : "Done"}
        className={cn(btn, done ? "text-primary hover:text-muted" : "hover:text-primary")}
      >
        <Check size={14} weight="bold" />
      </button>
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        aria-label="Delete task"
        title="Delete"
        className={cn(btn, "hover:text-rose-500")}
      >
        <Trash size={14} />
      </button>
    </span>
  );
}

/** "Deleted · Undo", with a line that runs out when the delete is sent. */
function UndoBar({ title, onUndo }: { title: string; onUndo: () => void }) {
  const lineRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const anim = lineRef.current?.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
      duration: UNDO_MS,
      easing: "linear",
      fill: "forwards",
    });
    return () => anim?.cancel();
  }, []);
  return (
    <div
      role="status"
      className="relative mb-2.5 flex items-center gap-3 overflow-hidden rounded-xl bg-surface px-3.5 py-2.5 ring-1 ring-border duration-200 animate-in fade-in slide-in-from-bottom-1"
    >
      <Trash size={15} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
        Deleted <span className="font-semibold">{title}</span>
      </span>
      <button
        type="button"
        onClick={onUndo}
        className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-bold text-brand-primary transition-colors hover:bg-primary/10"
      >
        <ArrowCounterClockwise size={13} weight="bold" />
        Undo
      </button>
      <span
        ref={lineRef}
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary/60"
      />
    </div>
  );
}

interface Draft {
  title: string;
  type: TaskType;
  /** A to-do rather than practice — see `PlanTask.todo`. */
  todo: boolean;
  minutes: number;
  startMs: number;
}

/**
 * The date switcher: the shown day's week, Monday first, one tile per day.
 * Today is always in reach — it is named on its tile — so there is no
 * "back to today" control; the arrows step a week. A dot under a date means
 * that day has tasks (solid once they are all done).
 */
function WeekStrip({
  todayStart,
  offset,
  tasks,
  onPick,
}: {
  todayStart: DateTime;
  offset: number;
  tasks: TaskMap | undefined;
  onPick: (offset: number) => void;
}) {
  const shown = todayStart.plus({ days: offset });
  const monday = shown.startOf("week");
  const days = Array.from({ length: 7 }, (_, i) => monday.plus({ days: i }));
  const arrow =
    "grid h-8 w-7 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground";
  return (
    <div className="flex items-center gap-1">
      <button type="button" onClick={() => onPick(offset - 7)} aria-label="Previous week" className={arrow}>
        <CaretLeft size={13} weight="bold" />
      </button>
      <div className="grid flex-1 grid-cols-7 gap-1">
        {days.map((d) => {
          const off = Math.round(d.diff(todayStart, "days").days);
          const on = off === offset;
          const isToday = off === 0;
          const list = tasks?.[d.toISODate() as string] ?? [];
          const allDone = list.length > 0 && list.every((t) => t.done);
          return (
            <button
              key={off}
              type="button"
              onClick={() => onPick(off)}
              aria-pressed={on}
              aria-label={d.toFormat("cccc, d LLLL")}
              className={cn(
                "flex flex-col items-center rounded-xl pb-1.5 pt-1 transition-colors",
                on ? "bg-surface ring-1 ring-border" : "hover:bg-surface/60",
              )}
            >
              <span
                className={cn(
                  "text-[10.5px] font-semibold",
                  isToday ? "text-foreground" : "text-muted",
                )}
              >
                {isToday ? "Today" : d.toFormat("ccc")}
              </span>
              <span
                className={cn(
                  "text-[15px] font-bold leading-6 tabular-nums",
                  on ? "text-foreground" : off < 0 ? "text-muted" : "text-foreground/75",
                )}
              >
                {d.day}
              </span>
              <span
                aria-hidden
                className={cn(
                  "h-1 w-1 rounded-full",
                  list.length === 0 ? "bg-transparent" : allDone ? "bg-foreground/60" : "bg-foreground/25",
                )}
              />
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => onPick(offset + 7)} aria-label="Next week" className={arrow}>
        <CaretRight size={13} weight="bold" />
      </button>
    </div>
  );
}

/** The kind tiles' one-word captions. */
const KIND_SHORT: Record<TaskType, string> = {
  listening: "Listen",
  reading: "Read",
  writing: "Write",
  speaking: "Speak",
  vocab: "Words",
};

const SKILL_NAME: Record<TaskType, string> = {
  listening: "Listening",
  reading: "Reading",
  writing: "Writing",
  speaking: "Speaking",
  vocab: "Vocabulary",
};

/**
 * The add form: a name, a skill, a length and a time. Every change redraws
 * the preview on the rail, so the form never has to describe the result.
 */
function QuickAddForm({
  draft,
  onChange,
  onStep,
  onCancel,
  onAdd,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  onStep: (dir: 1 | -1) => void;
  onCancel: () => void;
  onAdd: () => void;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onAdd();
      }}
      className="space-y-3 duration-300 animate-in fade-in slide-in-from-bottom-2"
    >
      <input
        autoFocus
        value={draft.title}
        onChange={(e) => onChange({ title: e.target.value.slice(0, TITLE_MAX) })}
        placeholder={draft.todo ? TODO_TITLE : DEFAULT_TITLE[draft.type]}
        aria-label="Task name"
        className="w-full rounded-xl border border-border bg-surface/50 px-3.5 py-2.5 text-[14.5px] font-semibold text-foreground placeholder:font-medium placeholder:text-muted/60 focus:border-primary/50 focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
      />

      {/* What it is: the five skills and a to-do, each a tile with its word. */}
      <div role="radiogroup" aria-label="Kind" className="grid grid-cols-6 gap-1">
        {[...QUICK_TYPES.map((t) => ({ key: t as string, type: t, todo: false })), { key: "todo", type: draft.type, todo: true }].map(
          (c) => {
            const ui = SKILL_UI[c.todo ? "other" : (c.type as DaySkill)];
            const Icon = c.todo ? TODO_ICON : ui.icon;
            const on = c.todo ? draft.todo : !draft.todo && draft.type === c.type;
            return (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={c.todo ? "To-do" : SKILL_NAME[c.type]}
                onClick={() => onChange(c.todo ? { todo: true } : { type: c.type, todo: false })}
                className="group flex flex-col items-center gap-1 rounded-xl py-1 outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <span
                  className={cn(
                    "grid h-10 w-10 place-items-center rounded-xl transition-all duration-200",
                    ui.card,
                    ui.ink,
                    on ? "ring-2 ring-current" : "opacity-70 group-hover:opacity-100",
                  )}
                >
                  <Icon size={19} weight={on ? "fill" : "regular"} />
                </span>
                <span className={cn("text-[11px] font-semibold", on ? "text-foreground" : "text-muted")}>
                  {c.todo ? "To-do" : KIND_SHORT[c.type]}
                </span>
              </button>
            );
          },
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-[12.5px] font-semibold text-muted">Starts at</span>
        <div className="flex items-center rounded-full border border-border bg-card">
          <button
            type="button"
            onClick={() => onStep(-1)}
            aria-label="Five minutes earlier"
            className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground"
          >
            <Minus size={12} weight="bold" />
          </button>
          <span className="w-12 text-center text-[14px] font-bold tabular-nums text-foreground">{clock(draft.startMs)}</span>
          <button
            type="button"
            onClick={() => onStep(1)}
            aria-label="Five minutes later"
            className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground"
          >
            <Plus size={12} weight="bold" />
          </button>
        </div>
      </div>

      <div role="radiogroup" aria-label="Length" className="grid grid-cols-6 gap-1 rounded-xl bg-surface/70 p-1">
        {QUICK_MINUTES.map((m) => {
          const on = draft.minutes === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange({ minutes: m })}
              className={cn(
                "rounded-lg py-1.5 text-[12.5px] font-semibold tabular-nums transition-all",
                on ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted hover:text-foreground",
              )}
            >
              {m}m
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn-ghost btn-ghost-sm inline-flex items-center px-4 text-xs font-bold">
          Cancel
        </button>
        <button type="submit" className="btn-solid btn-solid-sm inline-flex items-center gap-1.5 px-4 text-xs font-bold">
          <Plus size={13} weight="bold" />
          Add at {clock(draft.startMs)}
        </button>
      </div>
    </form>
  );
}

/** How long the panel trusts what it has before asking the server again. */
const FRESH_MS = 5 * 60_000;

/** Pointer travel under which a press is a tap, not a drag. */
const DRAG_SLOP = 4;

interface Drag {
  task: PlanTask;
  /** `move`: a block on the rail. `place`: a row from the unscheduled list. */
  mode: "move" | "place";
  /** Pointer offset from the block's top edge. */
  grab: number;
  x0: number;
  y0: number;
  moved: boolean;
  /** Snapped start while over the rail; null while outside it. */
  startMs: number | null;
  /** A tap from a finger selects a card (shows its actions); a click opens it. */
  pointerType: string;
}

/** A delete the reader can still take back — see `deleteTask`. */
interface PendingDelete {
  task: PlanTask;
  dateKey: string;
  /** Where it sat in its day, so Undo puts it back in the same place. */
  index: number;
}

/** How long a delete waits for Undo before it is sent. */
const UNDO_MS = 5000;

export function DayPlannerDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const scrollRef = useRef<HTMLDivElement>(null);
  // The sheet renders into a portal a beat after this component mounts, so
  // the scroller is tracked as state: the open-on-next-task scroll waits for
  // it to exist rather than running once against a null ref.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const attachScroller = useCallback((el: HTMLDivElement | null) => {
    scrollRef.current = el;
    setScroller(el);
  }, []);
  /** The day offset the rail was last scrolled to on arrival. */
  const opened = useRef<number | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [drag, setDragState] = useState<Drag | null>(null);
  /** The task being added — drawn live on the rail while the form is open. */
  const [draft, setDraft] = useState<Draft | null>(null);
  /** The time under the pointer on the rail, for the "+ 19:25" guide. */
  const [hoverMs, setHoverMs] = useState<number | null>(null);
  /** The task just added, so its card can pop in. */
  const [justAdded, setJustAdded] = useState<string | null>(null);
  /** The card whose actions are showing on a touch screen. */
  const [selected, setSelected] = useState<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  const [pending, setPending] = useState<PendingDelete | null>(null);
  /** Which day is shown, in days from today — the header's arrows move it. */
  const [offset, setOffset] = useState(0);
  const isToday = offset === 0;
  // Mirrors `drag` for the window listeners, so the drop reads the latest
  // position without doing its save inside a state updater (which React may
  // run twice).
  const dragRef = useRef<Drag | null>(null);
  // A drag that ends over empty rail also produces a click there, which would
  // read as "add a task at this time". The click is dropped when it lands
  // right after a drag.
  const dragEndedAt = useRef(0);
  const setDrag = useCallback((next: Drag | null) => {
    dragRef.current = next;
    setDragState(next);
  }, []);

  // Same key and payload as `/planner`, so an open planner and this panel
  // share one copy of the plan and a tick on either shows on both.
  //
  // What it costs is decided here. Every write this panel makes (a drag, an
  // add) lands in the cache as it happens, and `plan-sync` pulls another
  // device's changes into the same cache, so the plan is not re-read on every
  // open: it is fresh for five minutes. The dashboard's copy is only a
  // *placeholder* while the first read lands, never the cache's value: the
  // home payload carries today alone (`fetchPlanDay`), and `/planner` PUTs
  // whatever `["planner"]` holds back whole — a one-day seed there would
  // erase the rest of the week on its next save.
  const plan = useQuery<{ tasks?: TaskMap } | null>({
    queryKey: PLANNER_KEY,
    queryFn: async () => {
      const res = await fetch("/api/planner");
      return res.ok ? res.json() : null;
    },
    staleTime: FRESH_MS,
    placeholderData: () =>
      qc.getQueryData<{ planner?: PlanShape | null }>(homeQueryKey(uid))?.planner ?? undefined,
  });
  // Practice only changes when a session is recorded, and the launcher marks
  // this stale the moment one is (`SESSION_RECORDED_EVENT`). So it can stay
  // fresh for as long as the plan; the ten-minute ceiling is for a session
  // recorded on another device.
  const today = useQuery<{ sessions: DaySession[] }>({
    queryKey: todayQueryKey(uid),
    queryFn: async () => {
      const res = await fetch("/api/planner/today");
      return res.ok ? res.json() : { sessions: [] };
    },
    staleTime: FRESH_MS,
    enabled: !!uid,
  });

  // Escape, focus and scroll lock are the dialog's; the clock is ours.
  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(tick);
  }, []);

  const dayStart = DateTime.fromMillis(nowMs).startOf("day").plus({ days: offset });
  const dayKey = dayStart.toISODate() as string;
  const day = useMemo(
    () => ({ startMs: dayStart.toMillis(), endMs: dayStart.plus({ days: 1 }).toMillis() }),
    // `dayStart` is rebuilt every render; the day only changes with its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dayKey],
  );
  // Where "now" sits for the rail. On another day there is no now: the rail
  // is anchored to that day's end, and a new task starts from 09:00.
  const anchorMs = isToday ? nowMs : day.startMs + 9 * 3_600_000;

  const todayTasks = useMemo(() => plan.data?.tasks?.[dayKey] ?? [], [plan.data, dayKey]);
  const timed = useMemo(
    () =>
      // Keyed by position as well as id: plans saved before `mergePlans`
      // de-duplicated ids can hold two tasks with one id on the same day.
      todayTasks.flatMap((t, i) => {
        const m = clockMinutes(t.at);
        return m == null
          ? []
          : [{ key: `${t.id}#${i}`, task: t, startMs: day.startMs + m * 60_000, minutes: t.minutes ?? 15 }];
      }),
    [todayTasks, day],
  );
  const unscheduled = todayTasks.filter((t) => !t.done && clockMinutes(t.at) == null);
  const doneCount = todayTasks.filter((t) => t.done).length;
  const pct = todayTasks.length > 0 ? Math.round((doneCount / todayTasks.length) * 100) : null;
  const studied = (today.data?.sessions ?? [])
    .filter((s) => DateTime.fromISO(s.endAt).toISODate() === dayKey)
    .reduce((m, s) => m + s.minutes, 0);

  const layout = useMemo(
    () =>
      // Practice history belongs to today's rail only: on another day the
      // 27-hour window would otherwise pull in the neighbouring evening.
      layoutDay(isToday ? (today.data?.sessions ?? []) : [], anchorMs, {
        dayEndMs: day.endMs,
        tasks: timed.map((t) => ({ id: t.key, startMs: t.startMs, minutes: t.minutes })),
      }),
    [today.data, anchorMs, day, timed, isToday],
  );
  const boxes = new Map(layout.tasks.map((b) => [b.id, b]));

  // Open on the next thing to do, or on "now" when nothing is left today —
  // and again each time the arrows move to another day.
  useEffect(() => {
    const el = scroller;
    if (!el || opened.current === offset || !plan.isSuccess) return;
    opened.current = offset;
    const next = timed
      .filter((t) => !t.task.done && t.startMs + t.minutes * 60_000 > anchorMs)
      .sort((a, b) => a.startMs - b.startMs)[0];
    const target = next ? taskBox(layout.topMs, next).top + 60 : layout.nowY;
    el.scrollTop = Math.max(0, target - el.clientHeight / 2);
    // Once per day shown, when the plan has arrived — not every clock tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scroller, plan.isSuccess, offset]);

  const save = useCallback(
    async (task: PlanTask, startMs: number) => {
      const at = clockString((startMs - day.startMs) / 60_000);
      if (at === task.at) return;
      const setAt = (value: string | undefined) =>
        writePlan(qc, uid, (p) => {
          const list = p.tasks?.[dayKey];
          if (!list) return null;
          return {
            ...p,
            tasks: {
              ...p.tasks,
              [dayKey]: list.map((t) => (t.id === task.id ? { ...t, at: value } : t)),
            },
          };
        });
      setAt(at);
      try {
        const res = await fetch("/api/planner", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ taskId: task.id, at }),
        });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json().catch(() => ({}))) as { updatedAt?: string };
        if (body.updatedAt) stampPlan(qc, uid, body.updatedAt);
      } catch {
        setAt(task.at);
        toast.error("Couldn't move that task. Try again.");
      }
    },
    [qc, uid, dayKey, day],
  );

  const beginDrag = (e: ReactPointerEvent, task: PlanTask, mode: Drag["mode"], grab: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setDrag({ task, mode, grab, x0: e.clientX, y0: e.clientY, moved: false, startMs: null, pointerType: e.pointerType });
  };

  // While a drag is live the window owns the pointer, so a fast flick that
  // leaves the block (or the panel) still lands.
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const minutesOf = (t: PlanTask) => t.minutes ?? 15;
    const onMove = (ev: PointerEvent) => {
      const rail = railRef.current;
      const scroller = scrollRef.current;
      if (!rail || !scroller) return;
      const view = scroller.getBoundingClientRect();
      if (ev.clientY < view.top + 36) scroller.scrollTop -= 14;
      else if (ev.clientY > view.bottom - 36) scroller.scrollTop += 14;
      const inside =
        ev.clientX >= view.left && ev.clientX <= view.right && ev.clientY >= view.top && ev.clientY <= view.bottom;
      const d = dragRef.current;
      if (!d) return;
      const moved = d.moved || Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) > DRAG_SLOP;
      const top = ev.clientY - rail.getBoundingClientRect().top - d.grab;
      const startMs = inside && moved ? startFromTop(layout.topMs, top, minutesOf(d.task), day) : null;
      setDrag({ ...d, moved, startMs });
    };
    const onUp = () => {
      const d = dragRef.current;
      if (d?.moved) dragEndedAt.current = Date.now();
      setDrag(null);
      if (!d) return;
      if (d.moved && d.startMs != null) void save(d.task, d.startMs);
      else if (!d.moved && d.mode === "move") {
        // No hover on a phone, so the first tap shows the card's actions and
        // a second opens it. A mouse has hover, and a click opens straight away.
        if (d.pointerType !== "mouse" && selectedRef.current !== d.task.id) {
          setSelected(d.task.id);
          return;
        }
        // A to-do has no drill to open; a tap just shows its Done and Delete.
        if (d.task.todo) {
          setSelected(d.task.id);
          return;
        }
        onClose();
        router.push(withPlanReturn(d.task.href || "/planner", "/planner"));
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragging, layout.topMs, day, save, onClose, router, setDrag]);

  const ghost =
    drag?.moved && drag.startMs != null
      ? { task: drag.task, ...taskBox(layout.topMs, { startMs: drag.startMs, minutes: drag.task.minutes ?? 15 }) }
      : null;

  /** Move the rail to another day; a half-written add or a picked card stays behind. */
  const showDay = (next: number) => {
    setDraft(null);
    setSelected(null);
    setHoverMs(null);
    setOffset(next);
  };

  // ── Done and delete ──────────────────────────────────────────────────────
  const toggleDone = async (task: PlanTask) => {
    const done = !task.done;
    applyTaskDone(qc, uid, task.id, done);
    try {
      const res = await fetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ taskId: task.id, done }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json().catch(() => ({}))) as { updatedAt?: string };
      if (body.updatedAt) stampPlan(qc, uid, body.updatedAt);
    } catch {
      applyTaskDone(qc, uid, task.id, !done);
      toast.error("Couldn't update that task. Try again.");
    }
  };

  /** Take a task out of (or put it back into) both plan caches. */
  const placeInCache = useCallback(
    (p: PendingDelete, present: boolean) =>
      writePlan(qc, uid, (plan) => {
        const list = (plan.tasks?.[p.dateKey] ?? []).filter((t) => t.id !== p.task.id);
        if (present) list.splice(Math.min(p.index, list.length), 0, p.task);
        return { ...plan, tasks: { ...plan.tasks, [p.dateKey]: list } };
      }),
    [qc, uid],
  );

  // A delete is held for `UNDO_MS` and only then sent, so Undo costs nothing
  // — no request to delete, none to restore. The card leaves the cache at
  // once; the request goes when the window closes, or straight away when the
  // panel closes or the page is left, whichever comes first.
  const pendingRef = useRef<PendingDelete | null>(null);
  const pendingTimer = useRef<number | undefined>(undefined);
  const sendDelete = useCallback(
    async (p: PendingDelete, keepalive = false) => {
      try {
        const res = await fetch(`/api/planner?taskId=${encodeURIComponent(p.task.id)}`, {
          method: "DELETE",
          credentials: "same-origin",
          keepalive,
        });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json().catch(() => ({}))) as { updatedAt?: string };
        if (body.updatedAt) stampPlan(qc, uid, body.updatedAt);
      } catch {
        placeInCache(p, true);
        toast.error("Couldn't delete that task. It's back in your plan.");
      }
    },
    [qc, uid, placeInCache],
  );
  const flushDelete = useCallback(
    (keepalive = false) => {
      window.clearTimeout(pendingTimer.current);
      const p = pendingRef.current;
      pendingRef.current = null;
      if (p) void sendDelete(p, keepalive);
    },
    [sendDelete],
  );
  const deleteTask = (task: PlanTask) => {
    flushDelete();
    const list = plan.data?.tasks?.[dayKey] ?? [];
    const p: PendingDelete = {
      task,
      dateKey: dayKey,
      index: Math.max(0, list.findIndex((t) => t.id === task.id)),
    };
    placeInCache(p, false);
    pendingRef.current = p;
    setPending(p);
    setSelected(null);
    pendingTimer.current = window.setTimeout(() => {
      flushDelete();
      setPending(null);
    }, UNDO_MS);
  };
  const undoDelete = () => {
    window.clearTimeout(pendingTimer.current);
    const p = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    if (p) placeInCache(p, true);
  };
  useEffect(() => {
    const onHide = () => flushDelete(true);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      // Closing the panel is agreeing to the delete.
      flushDelete(true);
    };
  }, [flushDelete]);

  // ── Quick add ────────────────────────────────────────────────────────────
  const snapMs = SNAP_MINUTES * 60_000;
  const clampStart = useCallback(
    (ms: number, minutes: number) => Math.max(day.startMs, Math.min(day.endMs - minutes * 60_000, ms)),
    [day],
  );
  const openDraft = (startMs?: number) => {
    setDraft((d) => {
      const type = d?.type ?? "listening";
      const minutes = d?.minutes ?? 15;
      const start =
        startMs ??
        nextFreeStart(
          timed.map((t) => ({ startMs: t.startMs, minutes: t.minutes, done: t.task.done })),
          anchorMs,
          day,
          minutes,
        );
      return { title: d?.title ?? "", type, todo: d?.todo ?? false, minutes, startMs: clampStart(start, minutes) };
    });
  };
  const patchDraft = (patch: Partial<Draft>) =>
    setDraft((d) => {
      if (!d) return d;
      const next = { ...d, ...patch };
      return { ...next, startMs: clampStart(next.startMs, next.minutes) };
    });

  // Keep the preview in sight as its time moves.
  const draftStart = draft?.startMs;
  const draftMinutes = draft?.minutes;
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || draftStart == null || draftMinutes == null) return;
    const box = taskBox(layout.topMs, { startMs: draftStart, minutes: draftMinutes });
    if (box.top < el.scrollTop + 24 || box.top + box.height > el.scrollTop + el.clientHeight - 24) {
      el.scrollTo({ top: Math.max(0, box.top + box.height / 2 - el.clientHeight / 2), behavior: "smooth" });
    }
  }, [draftStart, draftMinutes, layout.topMs]);

  const addDraft = async () => {
    if (!draft) return;
    const id = `task-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const task = quickTask({
      id,
      title: draft.title,
      type: draft.type,
      todo: draft.todo,
      minutes: draft.minutes,
      at: clockString((draft.startMs - day.startMs) / 60_000),
    });
    if (!task) return;
    const edit = (add: boolean) =>
      writePlan(qc, uid, (p) => {
        const list = p.tasks?.[dayKey] ?? [];
        return {
          ...p,
          tasks: { ...p.tasks, [dayKey]: add ? [...list, task] : list.filter((t) => t.id !== id) },
        };
      });
    edit(true);
    setJustAdded(id);
    setDraft(null);
    try {
      const res = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ dateKey: dayKey, task }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json().catch(() => ({}))) as { updatedAt?: string };
      if (body.updatedAt) stampPlan(qc, uid, body.updatedAt);
      // No plan cached yet (a reader with no plan at all) — nothing to have
      // written optimistically into, so read back the one just created.
      if (!plan.data) void qc.invalidateQueries({ queryKey: PLANNER_KEY });
    } catch {
      edit(false);
      toast.error("Couldn't add that task. Try again.");
    }
  };

  /** The snapped instant under a pointer on the rail. */
  const msAtPointer = (clientY: number) => {
    const rail = railRef.current;
    if (!rail) return null;
    const y = clientY - rail.getBoundingClientRect().top;
    const ms = layout.topMs - (y / HOUR_PX) * 3_600_000;
    return Math.max(day.startMs, Math.min(day.endMs - snapMs, Math.round(ms / snapMs) * snapMs));
  };
  const overCard = (target: EventTarget) => target instanceof Element && !!target.closest("[data-card]");

  const draftBox = draft ? taskBox(layout.topMs, { startMs: draft.startMs, minutes: draft.minutes }) : null;
  const draftIcon = draft ? ownIcon(draft) : undefined;

  return (
    // The same sheet the job and major panels open in (`career-map.tsx`): full
    // height, in from the right edge, over a dimmed page with no blur.
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 duration-200 animate-in fade-in" />
        <Dialog.Popup
          aria-labelledby={titleId}
          className={cn(
            "fixed inset-y-0 right-0 z-[110] flex h-full w-full max-w-md flex-col overflow-hidden border-l border-border bg-card shadow-2xl outline-none duration-300 animate-in slide-in-from-right",
            drag?.moved && "select-none",
          )}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 px-6 pt-4 max-md:px-4">
            <div className="min-w-0">
              <h3 id={titleId} className="flex items-center gap-2 text-[17px] font-bold tracking-tight text-foreground">
                {isToday
                  ? "Today"
                  : offset === -1
                    ? "Yesterday"
                    : offset === 1
                      ? "Tomorrow"
                      : dayStart.toFormat("cccc")}
                {/* On the header, not the now line: a block planned at this
                    minute sits exactly where the chip would. */}
                {pct !== null ? (
                  <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11.5px] font-bold tabular-nums text-emerald-600">
                    {pct}% done
                  </span>
                ) : null}
              </h3>
              <p className="mt-0.5 text-[12px] tabular-nums text-muted">
                {dayStart.toFormat("cccc, d LLLL")}
                {studied > 0 ? ` · ${studied} min studied` : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Link
                href="/planner"
                onClick={onClose}
                aria-label="Open planner"
                title="Open planner"
                className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                <ArrowSquareOut size={14} weight="bold" />
              </Link>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                <X size={14} weight="bold" />
              </button>
            </div>
          </div>

          <div className="border-b border-border px-5 pb-3 pt-3 max-md:px-3">
            <WeekStrip
              todayStart={DateTime.fromMillis(nowMs).startOf("day")}
              offset={offset}
              tasks={plan.data?.tasks}
              onPick={showDay}
            />
          </div>

          {/* Tasks with no time yet — dragged onto the rail by their grip. */}
          {unscheduled.length > 0 ? (
            <div className="border-b border-border px-6 py-3 max-md:px-4">
              <p className="mb-1.5 text-[11px] font-semibold text-muted">No time yet</p>
              <ul className="max-h-[132px] space-y-1 overflow-y-auto">
                {unscheduled.map((t) => {
                  const ui = SKILL_UI[taskSkill(t)];
                  const lifted = drag?.task.id === t.id && drag.moved;
                  return (
                    <li key={t.id} className={cn("flex items-center gap-1 -mx-2", lifted && "opacity-40")}>
                      <button
                        type="button"
                        aria-label={`Drag ${t.title} onto the day`}
                        onPointerDown={(e) => beginDrag(e, t, "place", PILL_PX / 2)}
                        className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted/60 hover:bg-black/[0.04] hover:text-foreground active:cursor-grabbing"
                      >
                        <DotsSixVertical size={16} weight="bold" />
                      </button>
                      <Link
                        href={withPlanReturn(t.href || "/planner", "/planner")}
                        onClick={onClose}
                        className="group/row flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1.5 pr-2 transition-colors hover:bg-black/[0.03]"
                      >
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", ui.dot)} />
                        <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-foreground">
                          {t.title}
                        </span>
                        <span className="shrink-0 text-[11.5px] tabular-nums text-muted">{t.timeEstimate}</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => deleteTask(t)}
                        aria-label={`Delete ${t.title}`}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted/50 transition-colors hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-500/10"
                      >
                        <Trash size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {/* The rail. */}
          <div ref={attachScroller} className="relative flex-1 overflow-y-auto overscroll-contain">
            {/* Hover shows the time under the pointer; a tap there opens the
                add form at that time. Cards (`data-card`) keep their own
                pointer — dragging and opening — so neither fires over one. */}
            <div
              ref={railRef}
              className={cn("relative", !drag && "cursor-copy")}
              style={{ height: layout.height }}
              onPointerMove={(e) => {
                if (drag || e.pointerType === "touch" || overCard(e.target)) return setHoverMs(null);
                setHoverMs(msAtPointer(e.clientY));
              }}
              onPointerLeave={() => setHoverMs(null)}
              onClick={(e) => {
                if (drag || overCard(e.target) || Date.now() - dragEndedAt.current < 300) return;
                // A tap on open rail first puts away a card's actions.
                if (selected) return setSelected(null);
                const ms = msAtPointer(e.clientY);
                if (ms != null) openDraft(ms);
              }}
            >
              {layout.hours.map((h) => (
                <div key={h.ms} className="absolute inset-x-0" style={{ top: h.y }}>
                  {/* Midnight says which day begins below it: the rail runs
                      from last evening to tonight, and "23:00" then "00:00"
                      alone does not say where yesterday ends. */}
                  {new Date(h.ms).getHours() === 0 ? (
                    <span className="absolute right-3 -translate-y-[calc(100%+3px)] rounded-full bg-card/85 px-2 py-0.5 text-[10.5px] font-semibold text-muted shadow-[0_0_0_1px_var(--color-border)]">
                      {DateTime.fromMillis(h.ms).toFormat("ccc d")}
                    </span>
                  ) : null}
                  {/* The now label takes this slot when it is close enough to
                      print over it — the reference drops 01:00 under 01:14. */}
                  {!isToday || Math.abs(h.y - layout.nowY) >= 16 ? (
                    <span
                      className="absolute -translate-y-1/2 text-[12.5px] tabular-nums text-muted/80"
                      style={{ left: 12 }}
                    >
                      {clock(h.ms)}
                    </span>
                  ) : null}
                  <span className="absolute right-3 h-px bg-border/60" style={{ left: GUTTER }} />
                </div>
              ))}

              {/* Plan tasks. */}
              {timed.map(({ key, task: t, startMs, minutes }) => {
                const box = boxes.get(key);
                if (!box) return null;
                const lane = box.block ? SPAN_LANE : PILL_LANE;
                const lifted = drag?.task === t && drag.moved;
                return (
                  <div
                    key={key}
                    data-card
                    role="button"
                    tabIndex={0}
                    aria-label={`${t.title}, ${clock(startMs)}. Drag to move.`}
                    onPointerDown={(e) => beginDrag(e, t, "move", e.clientY - e.currentTarget.getBoundingClientRect().top)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !t.todo) {
                        onClose();
                        router.push(withPlanReturn(t.href || "/planner", "/planner"));
                      }
                    }}
                    className={cn(
                      "group/card absolute flex cursor-grab touch-none gap-2.5 overflow-hidden rounded-[14px] px-3 transition-[opacity,box-shadow] active:cursor-grabbing",
                      "hover:shadow-[0_2px_8px_-2px_rgb(0_0_0/0.12)]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      box.block ? "items-start py-2.5" : "items-center",
                      SKILL_UI[taskSkill(t)].card,
                      t.done && "opacity-55",
                      lifted && "opacity-25",
                      t.id === justAdded && "animate-in fade-in zoom-in-90 slide-in-from-bottom-3 duration-500",
                    )}
                    style={{
                      top: box.top,
                      height: box.height,
                      // The lane is split into `cols` when tasks overlap in time.
                      left: `calc(${lane.left}px + (100% - ${lane.left + lane.right}px) * ${box.col / box.cols})`,
                      width: `calc((100% - ${lane.left + lane.right}px) / ${box.cols} - ${box.cols > 1 ? 4 : 0}px)`,
                    }}
                  >
                    <RailCard
                      skill={taskSkill(t)}
                      icon={ownIcon(t)}
                      title={t.title}
                      sub={t.done ? `Done · ${clock(startMs)}` : range(startMs, minutes)}
                      time={clock(startMs)}
                      span={box.block}
                      done={t.done}
                    />
                    <CardActions
                      done={!!t.done}
                      shown={selected === t.id}
                      span={box.block}
                      onDone={() => void toggleDone(t)}
                      onDelete={() => deleteTask(t)}
                    />
                  </div>
                );
              })}

              {/* Finished practice, at the time it happened. */}
              {layout.placed.map(({ session: s, top, height, block }) => {
                const lane = block ? SPAN_LANE : PILL_LANE;
                const startMs = Date.parse(s.startAt);
                const sub = [clock(startMs), s.minutes > 0 ? `${s.minutes} min` : null, s.score]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <div
                    key={s.id}
                    data-card
                    className={cn(
                      "pointer-events-none absolute flex gap-2.5 rounded-[14px] px-3",
                      block ? "items-start py-2.5" : "items-center",
                      SKILL_UI[s.skill].card,
                    )}
                    style={{ top, height, left: lane.left, right: lane.right }}
                  >
                    <RailCard
                      skill={s.skill}
                      title={s.title}
                      sub={sub}
                      time={s.score ? `${clock(startMs)} · ${s.score}` : clock(startMs)}
                      span={block}
                    />
                  </div>
                );
              })}

              {/* Where the dragged task will land. */}
              {ghost ? (
                <div
                  className={cn(
                    "pointer-events-none absolute z-20 flex gap-2.5 rounded-[14px] px-3 shadow-[0_10px_24px_-8px_rgb(0_0_0/0.3)] ring-2 ring-foreground/15",
                    ghost.block ? "items-start py-2.5" : "items-center",
                    SKILL_UI[taskSkill(ghost.task)].card,
                  )}
                  style={{
                    top: ghost.top,
                    height: ghost.height,
                    left: (ghost.block ? SPAN_LANE : PILL_LANE).left,
                    right: (ghost.block ? SPAN_LANE : PILL_LANE).right,
                  }}
                >
                  <RailCard
                    skill={taskSkill(ghost.task)}
                    icon={ownIcon(ghost.task)}
                    title={ghost.task.title}
                    sub={range(drag!.startMs!, ghost.task.minutes ?? 15)}
                    time={clock(drag!.startMs!)}
                    span={ghost.block}
                  />
                </div>
              ) : null}

              {/* The "+ 19:25" guide under the pointer. */}
              {hoverMs != null && !drag ? (
                <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: yOf(layout.topMs, hoverMs) }}>
                  <span className="absolute h-px border-t border-dashed border-primary/60" style={{ left: GUTTER - 4, right: 12 }} />
                  <span
                    className="absolute flex -translate-y-1/2 items-center gap-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white shadow-sm"
                    style={{ left: 4 }}
                  >
                    <Plus size={9} weight="bold" />
                    {clock(hoverMs)}
                  </span>
                </div>
              ) : null}

              {/* The task being added, live: it takes the skill's colour, the
                  length's height and the time's place as the form changes. */}
              {draft && draftBox ? (
                <div
                  data-card
                  className={cn(
                    "absolute z-20 flex gap-2.5 rounded-[14px] px-3 ring-2 ring-primary/70",
                    "shadow-[0_0_0_6px_rgb(109_184_2/0.14),0_12px_28px_-10px_rgb(0_0_0/0.3)]",
                    "transition-[top,height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] animate-in fade-in zoom-in-95",
                    draftBox.block ? "items-start py-2.5" : "items-center",
                    SKILL_UI[draftIcon ? "other" : draft.type].card,
                  )}
                  style={{
                    top: draftBox.top,
                    height: draftBox.height,
                    left: (draftBox.block ? SPAN_LANE : PILL_LANE).left,
                    right: (draftBox.block ? SPAN_LANE : PILL_LANE).right,
                  }}
                >
                  <RailCard
                    skill={draftIcon ? "other" : draft.type}
                    icon={draftIcon}
                    title={draft.title.trim() || (draft.todo ? TODO_TITLE : DEFAULT_TITLE[draft.type])}
                    sub={range(draft.startMs, draft.minutes)}
                    time={clock(draft.startMs)}
                    span={draftBox.block}
                  />
                </div>
              ) : null}

              {/* Now — only on today's rail. */}
              {isToday ? (
                <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: layout.nowY }}>
                  <span className="absolute -translate-y-1/2 pr-1 text-[12.5px] font-bold tabular-nums text-rose-500" style={{ left: 6 }}>
                    {clock(nowMs)}
                  </span>
                  <span className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500" style={{ left: GUTTER - 4 }} />
                  <span className="absolute right-0 h-px bg-rose-500/80" style={{ left: GUTTER - 4 }} />
                </div>
              ) : null}

              {!today.isLoading && layout.placed.length === 0 && timed.length === 0 ? (
                <p
                  className="absolute text-[12.5px] text-muted"
                  style={{ top: layout.nowY + 16, left: GUTTER + 18 }}
                >
                  {isToday ? "Nothing planned or practised yet today." : "Nothing planned for this day."}
                </p>
              ) : null}
            </div>
          </div>

          <div className="border-t border-border px-6 py-3 max-md:px-4">
            {pending ? (
              <UndoBar key={pending.task.id} title={pending.task.title} onUndo={undoDelete} />
            ) : null}
            {draft ? (
              <QuickAddForm
                draft={draft}
                onChange={patchDraft}
                onStep={(dir) => patchDraft({ startMs: draft.startMs + dir * snapMs })}
                onCancel={() => setDraft(null)}
                onAdd={addDraft}
              />
            ) : (
              <button
                type="button"
                onClick={() => openDraft()}
                className="group/add flex w-full items-center gap-3 rounded-2xl border border-dashed border-border px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/[0.04]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-white shadow-sm transition-transform duration-300 group-hover/add:rotate-90">
                  <Plus size={16} weight="bold" />
                </span>
                <span className="flex-1 text-[14px] font-semibold text-foreground">Add a task</span>
                {/* The five skills and a to-do, as the colours a new card can take. */}
                <span aria-hidden className="flex -space-x-1">
                  {QUICK_TYPES.map((t) => (
                    <span key={t} className={cn("h-3 w-3 rounded-full ring-2 ring-card", SKILL_UI[t].dot)} />
                  ))}
                  <span className={cn("h-3 w-3 rounded-full ring-2 ring-card", SKILL_UI.other.dot)} />
                </span>
              </button>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
