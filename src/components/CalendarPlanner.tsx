"use client";

import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import { DateTime } from "luxon";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import {
  CaretLeft, CaretRight, SquaresFour, Circle, CheckCircle,
  Plus, X, PencilSimple, Trash, Check, Sparkle, Target,
  ArrowRight, Path as PathIcon, Columns, NotePencil, Sliders, Crown,
} from "@phosphor-icons/react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { PlanTask, TaskType, TaskMap, PlanConfig, Skill } from "@/lib/planner/plan";
import {
  INTENSITY_LABELS,
  RUNG_LABELS,
  defaultTaskHref,
  planPreview,
  studyWeekdaysOf,
  type Phase,
  type PlanPreview,
  type PlanPreviewDay,
} from "@/lib/planner/plan";
import PlannerCanvas from "@/components/planner/PlannerCanvas";
import { ProPaywall } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { canUsePlannerCanvas } from "@/lib/pro/access";
import { PlannerSkeleton } from "@/components/planner/planner-skeleton";
import { withPlanReturn } from "@/lib/plan-return";

// Re-exported alias so existing imports keep working.
export type StudyTask = PlanTask;

/**
 * Per-skill hues, matching the rest of the app.
 *
 * Three keys, where there used to be seven. `badge`, `time`, `btn` and `bar`
 * existed only for the board's pastel cards — a tinted fill, a matching
 * border, a matching title, a matching chip and a matching button per task —
 * and the board now spends its colour on a 3px spine instead. Leaving twenty
 * dead class strings in a map this size reads as a palette the next person has
 * to honour.
 *
 * `dot` is the one that carries the meaning now: the spine on a board card,
 * and the bullet beside a skill everywhere else. `card` and `title` survive
 * for the task-type picker in the add/edit dialog, which is the one place a
 * whole tinted surface still says which skill you are choosing.
 */
const TASK_STYLES: Record<TaskType, { card: string; title: string; dot: string }> = {
  listening: { card: "bg-violet-50 border-violet-200/70",   title: "text-violet-800",  dot: "bg-violet-500" },
  reading:   { card: "bg-blue-50 border-blue-200/70",       title: "text-blue-800",    dot: "bg-blue-500" },
  writing:   { card: "bg-rose-50 border-rose-200/70",       title: "text-rose-800",    dot: "bg-coral" },
  speaking:  { card: "bg-emerald-50 border-emerald-200/70", title: "text-emerald-800", dot: "bg-emerald-500" },
  vocab:     { card: "bg-amber-50 border-amber-200/70",     title: "text-amber-800",   dot: "bg-amber-500" },
};

/**
 * Chart hues for the skill-focus graph — deliberately NOT `TASK_STYLES[..].dot`.
 *
 * The card hues are tuned to sit behind text on a tinted card, and two of them
 * collide as data: violet-500 against blue-500 is ΔE 1.3 under deuteranopia and
 * only 12.0 for normal vision, so Listening and Reading read as one bar. These
 * steps are the same four families re-stepped until every check passes — the
 * lightness band, the chroma floor, CVD separation and contrast against both
 * the light and the dark card surface. Re-run the check before editing them.
 */
const SKILL_CHART: Record<Skill, string> = {
  listening: "#7c3aed",
  reading: "#0284c7",
  writing: "#f43f5e",
  speaking: "#059669",
};

/**
 * The horizon calendar's ramp — one hue, four steps, light → dark.
 *
 * What a cell encodes is *magnitude* (the minutes that day asks for), and
 * magnitude takes a sequential ramp rather than four identities, so this is one
 * green stepped by lightness and not four hues. The steps land on the four
 * phases because `PHASE_BUDGET` already orders them by load — taper 0.55×,
 * diagnose 0.85×, build 1×, peak 1.15× of the daily budget — so the phase a day
 * is in *is* how heavy it is, and one ramp says both.
 *
 * Measured, not eyeballed. The hue is the brand's — 132.6°, the same one
 * `--color-primary` sits on — and every step is checked for monotone lightness,
 * a gap of at least 0.06 in OKLCH L between neighbours, and a lightest step
 * that still clears 2:1 against the `bg-surface/60` panel it sits on. A taper
 * day has to remain visible, which is the check GitHub's own lightest green
 * fails.
 *
 * **Chroma is held near-constant (~0.18 → 0.15), and that is the part that was
 * got wrong first.** Taking the most saturated green available at each lightness
 * passes all three checks and still reads badly: the top step comes out at C
 * 0.23 against C 0.15 at the bottom, so step one leaps off the grid and steps
 * two, three and four collapse into one dark mass. Even lightness steps only
 * look even if chroma is not also moving. Re-render the grid, don't just re-run
 * the numbers, before editing these.
 *
 * Rest days take no hue at all: a rest day is absent data, not a small value.
 * A rehearsal is a ring on top of the darkest step rather than a fifth colour,
 * so the ramp stays a single hue.
 */
const HORIZON_RAMP: Record<Phase, string> = {
  taper: "#84c030",
  diagnose: "#57a824",
  build: "#418d00",
  peak: "#327100",
};

const PHASE_LABELS: Record<Phase, string> = {
  diagnose: "Diagnose", build: "Build", peak: "Peak", taper: "Taper",
};

const TYPE_LABELS: Record<TaskType, string> = {
  listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking", vocab: "Vocab",
};
const SKILL_ORDER: Skill[] = ["listening", "reading", "writing", "speaking"];
/** Luxon weekday numbers, Monday first — the order a week is read in. */
const WEEKDAYS: { n: number; label: string }[] = [
  { n: 1, label: "Mon" },
  { n: 2, label: "Tue" },
  { n: 3, label: "Wed" },
  { n: 4, label: "Thu" },
  { n: 5, label: "Fri" },
  { n: 6, label: "Sat" },
  { n: 7, label: "Sun" },
];
// Shared reference for empty days so memoized columns don't re-render on every
// parent render (a fresh `[]` literal would break the memo comparison).
const NO_TASKS: PlanTask[] = [];

function unitWord(t: PlanTask): string {
  if (t.unit === "words") return `${t.count ?? 0} words`;
  if (t.unit === "tasks") return `${t.count ?? 1} task${(t.count ?? 1) !== 1 ? "s" : ""}`;
  return `${t.count ?? 0} questions`;
}

/** "20m" / "1h 30m" → minutes. Falls back to 0 when unparseable. */
function parseMinutes(time: string): number {
  const hours = /(\d+)\s*h/i.exec(time);
  const mins = /(\d+)\s*m/i.exec(time);
  return (hours ? Number(hours[1]) * 60 : 0) + (mins ? Number(mins[1]) : 0);
}

function taskMinutes(t: PlanTask): number {
  return typeof t.minutes === "number" && t.minutes > 0
    ? t.minutes
    : parseMinutes(t.timeEstimate);
}

/** Row/day time label: "20 min", "1h", "1h 30m". */
function timeLabel(minutes: number): string {
  if (minutes <= 0) return "";
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/**
 * The board card's one meta line: "Reading · Full mock · 1h".
 *
 * Shorter than `metaParts` on purpose. Seven columns leave a card about 110px
 * of text, so the kind and the count drop out and ride on the `title`
 * attribute instead — and the mock is "Mock", not "Full mock", because the
 * longer form is the one string here that truncates the time off the end of
 * its own line. Skill and time are the two a reader scans a week for, and the
 * skill is written at all because it is what replaced the colour legend that
 * used to sit at the foot of the board.
 */
function cardMeta(t: PlanTask): string {
  const mins = taskMinutes(t);
  // "40m", not "40 min": three characters, and on a mock card those three are
  // the difference between the line ending in the time and ending in "40…".
  const time = mins <= 0 ? null : mins < 60 ? `${mins}m` : timeLabel(mins);
  const kind = t.isMock ? "Mock" : t.rung === "study" ? "Lesson" : t.rung === "produce" ? "Graded" : null;
  return [TYPE_LABELS[t.type], kind, time].filter(Boolean).join(" · ");
}

/** Breadcrumb under a task title: Reading / Drill / 20 min / 13 questions. */
function metaParts(t: PlanTask): string[] {
  // The rung is the plan's own word for what this task is — Lesson, Drill,
  // Timed section, Full paper, Graded answer — and it is the honest label now
  // that a plan holds all five. Tasks written before the rung existed, and
  // hand-added ones, fall back to the old guess.
  const kind = t.rung
    ? RUNG_LABELS[t.rung]
    : t.isMock
      ? "Full mock"
      : t.type === "vocab"
        ? "Flashcards"
        : t.type === "writing" || t.type === "speaking"
          ? "Practice"
          : "Drill";
  return [TYPE_LABELS[t.type], kind, timeLabel(taskMinutes(t)), unitWord(t)].filter(
    Boolean,
  );
}

// ── Task Modal (add / edit) ───────────────────────────────────────────────────
function TaskModal({ initial, onSave, onDelete, onClose }: {
  initial?: PlanTask;
  onSave: (t: Omit<PlanTask, "id">) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const isEdit = !!initial;
  const [title, setTitle] = useState(initial?.title ?? "");
  const [type, setType]   = useState<TaskType>(initial?.type ?? "reading");
  const [time, setTime]   = useState(initial?.timeEstimate ?? "20m");
  const [count, setCount] = useState<number>(initial?.count ?? 10);
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => { titleRef.current?.focus(); }, []);

  const handleSave = () => {
    if (!title.trim()) return;
    const unit: PlanTask["unit"] = type === "vocab" ? "words" : type === "writing" || type === "speaking" ? "tasks" : "questions";
    onSave({
      title: title.trim(), type, timeEstimate: time, count, unit,
      href: defaultTaskHref(type),
    });
  };

  const s = TASK_STYLES[type];
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/30 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="relative w-full max-w-sm mx-4 rounded-2xl border border-border bg-white shadow-[0_20px_60px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <div className={`w-2.5 h-2.5 rounded-full ${s.dot}`} />
            <span className="text-sm font-bold text-foreground">{isEdit ? "Edit Task" : "Add Task"}</span>
          </div>
          <button onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-xl text-muted hover:bg-surface hover:text-foreground transition-colors"><X size={15} weight="bold" /></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted">Title</label>
            <input ref={titleRef} value={title} onChange={e => setTitle(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") handleSave(); if (e.key === "Escape") onClose(); }}
              placeholder="e.g. Matching Headings drill"
              className="w-full rounded-xl border border-border bg-surface/50 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/50 outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10 transition-all" />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted">Type</label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.entries(TYPE_LABELS) as [TaskType, string][]).map(([t, label]) => (
                <button key={t} onClick={() => setType(t)}
                  className={`flex-1 min-w-[70px] rounded-xl border py-2 text-[11px] font-bold transition-all hover:scale-[1.03] active:scale-[0.97] ${type === t ? `${TASK_STYLES[t].card} ${TASK_STYLES[t].title} border-current` : "border-border bg-surface text-muted hover:text-foreground"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted">{type === "vocab" ? "Words" : type === "writing" || type === "speaking" ? "Tasks" : "Questions"}</label>
              <input type="number" min={1} max={100} value={count} onChange={e => setCount(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-surface/50 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10 transition-all" />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted">Time</label>
              <select value={time} onChange={e => setTime(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface/50 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10 transition-all appearance-none cursor-pointer">
                {["10m","15m","20m","25m","30m","45m","1h"].map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
          </div>
        </div>
        <div className={`flex items-center ${isEdit ? "justify-between" : "justify-end"} border-t border-border px-5 py-4 gap-3`}>
          {isEdit && onDelete && (
            <button onClick={onDelete} className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-500 transition-all hover:bg-red-100 hover:border-red-300 active:scale-[0.97]">
              <Trash size={13} weight="bold" /> Delete
            </button>
          )}
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="btn-ghost btn-ghost-sm inline-flex items-center px-4 text-xs font-bold">Cancel</button>
            <button onClick={handleSave} disabled={!title.trim()}
              className="btn-solid btn-solid-sm flex items-center gap-1.5 px-4 text-xs font-bold">
              <Check size={13} weight="bold" /> {isEdit ? "Save" : "Add Task"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Draggable agenda row ──────────────────────────────────────────────────────
// Memoized: @hello-pangea/dnd re-renders every connected Draggable on each drag
// update, so an unmemoized row would re-render (and re-mount its Phosphor icon
// SVGs) for every task on every pointer move. Handlers must be referentially
// stable for this to hold — see the `*Ref` indirection in CalendarPlanner.
const TaskRow = memo(function TaskRow({ task, index, dateKey, onEdit, onToggle }: {
  task: PlanTask;
  index: number;
  dateKey: string;
  onEdit: (dateKey: string, task: PlanTask) => void;
  onToggle: (dateKey: string, id: string) => void;
}) {
  const s = TASK_STYLES[task.type] ?? TASK_STYLES.reading;
  const done = !!task.done;
  // Tagged here rather than stored on the task: the same task is also drawn by
  // Today's Route on /home, and a baked-in `from` would send that reader to
  // the planner they never opened.
  const startHref = withPlanReturn(task.href ?? "/tests", "/planner");

  return (
    <Draggable draggableId={task.id} index={index}>
      {(provided, snapshot) => (
        <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps}
          className={cn(
            "group relative flex items-center gap-4 bg-white py-4 pl-1 pr-4 sm:pr-5",
            snapshot.isDragging
              // No CSS transition while dragging: the library drives position via
              // inline transform, and animating shadow in parallel makes the row
              // visibly trail the cursor on drag start.
              ? "z-50 cursor-grabbing rounded-xl shadow-[0_12px_32px_-12px_rgba(0,0,0,0.28)] ring-1 ring-primary/25 transition-none"
              : "cursor-grab transition-colors duration-150 hover:bg-surface/50",
          )}>
          <button onClick={(e) => { e.stopPropagation(); onToggle(dateKey, task.id); }}
            className="shrink-0 transition-transform hover:scale-110 active:scale-95"
            title={done ? "Mark as not done" : "Mark as done"}>
            {done
              ? <CheckCircle size={22} weight="fill" className="text-primary" />
              : <Circle size={22} className="text-border hover:text-primary" />}
          </button>

          <div className="min-w-0 flex-1">
            <p className={cn(
              "flex items-start gap-2 text-[15px] font-semibold leading-snug text-foreground max-md:text-[14px]",
              done && "text-muted-foreground line-through decoration-1",
            )}>
              {/* Wraps on phones (room is scarce), single line on desktop. */}
              <span className="line-clamp-2 md:truncate">{task.title}</span>
              {task.isMock && (
                <span className="mt-0.5 inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-white">
                  <Target size={9} weight="fill" /> Mock
                </span>
              )}
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 truncate text-[12.5px] font-normal text-muted-foreground">
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", s.dot)} />
              {metaParts(task).map((part, i) => (
                <span
                  key={part}
                  // Only skill + time survive on phones; the full breadcrumb needs a desktop row.
                  className={cn("shrink-0", (i === 1 || i === 3) && "max-md:hidden")}
                >
                  {i > 0 && <span className="mr-1.5 text-border max-md:hidden">/</span>}
                  {i > 1 && <span className="mr-1.5 hidden text-border max-md:inline">·</span>}
                  {part}
                </span>
              ))}
            </p>
            {/* Phone action row — the desktop button has no room next to the title. */}
            <Link href={startHref} onClick={e => e.stopPropagation()}
              className="mt-2.5 hidden w-fit items-center gap-1 rounded-lg bg-surface px-3 py-1.5 text-[12.5px] font-semibold text-muted-foreground transition-colors active:bg-secondary/60 max-md:inline-flex">
              {done ? "Redo" : "Start"}
              <CaretRight size={11} />
            </Link>
          </div>

          <button onClick={(e) => { e.stopPropagation(); onEdit(dateKey, task); }}
            className="flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-lg text-muted opacity-0 transition-all hover:bg-surface hover:text-foreground group-hover:opacity-100 max-md:opacity-100 md:self-auto"
            title="Edit task">
            <PencilSimple size={14} weight="bold" />
          </button>

          {/* Quiet by default — the single green CTA on the page is "Up next". */}
          <Link href={startHref} onClick={e => e.stopPropagation()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-surface px-4 py-2 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground max-md:hidden">
            {done ? "Redo" : "Start"}
            <CaretRight size={12} />
          </Link>
        </div>
      )}
    </Draggable>
  );
});

// ── One day group in the week agenda (date rail + rows + add) ────────────────
const DayGroup = memo(function DayGroup({ day, dateKey, dayTasks, isToday, isFirst, onAdd, onEdit, onToggle }: {
  day: DateTime;
  dateKey: string;
  dayTasks: PlanTask[];
  isToday: boolean;
  isFirst: boolean;
  onAdd: (dateKey: string) => void;
  onEdit: (dateKey: string, task: PlanTask) => void;
  onToggle: (dateKey: string, id: string) => void;
}) {
  const isWeekend = day.weekday >= 6;

  return (
    <div className={cn("group/day flex", !isFirst && "border-t border-border/60")}>
      {/* Date rail — plain text, no chrome; today is marked in brand green. */}
      <div className="w-[104px] shrink-0 py-5 text-center max-md:w-[60px] max-md:py-4">
        <p className={cn(
          "text-[12.5px] font-medium",
          isToday ? "text-primary" : "text-muted-foreground",
        )}>
          {day.toFormat("ccc")}
        </p>
        <p className={cn(
          "mt-0.5 text-[26px] font-semibold leading-none tabular-nums max-md:text-[22px]",
          isToday ? "text-primary" : isWeekend ? "text-muted-foreground/70" : "text-foreground",
        )}>
          {day.toFormat("d")}
        </p>
        <p className={cn(
          "mt-1 text-[12.5px] font-medium",
          isToday ? "text-primary/80" : "text-muted-foreground",
        )}>
          {day.toFormat("MMM")}
        </p>
      </div>

      {/* Tasks — the whole column is the drop zone for this day */}
      <Droppable droppableId={dateKey}>
        {(provided, snapshot) => (
          <div ref={provided.innerRef} {...provided.droppableProps}
            className={cn(
              "min-w-0 flex-1 divide-y divide-border/40 transition-colors duration-150",
              snapshot.isDraggingOver && "bg-primary/[0.06]",
            )}>
            {dayTasks.length === 0 && (
              // Kept mounted (not unmounted on drag-over) so the drop zone never
              // changes height mid-drag — the library caches dimensions at drag
              // start, and a reflow here makes drops land in the wrong slot.
              <div className={cn(
                "flex items-center gap-2 py-6 pr-4 transition-opacity duration-150 sm:pr-5",
                snapshot.isDraggingOver && "opacity-0",
              )}>
                <span className="text-[13px] text-muted-foreground/70">
                  {isWeekend ? "Rest day" : "Nothing scheduled"}
                </span>
                <button onClick={() => onAdd(dateKey)}
                  className="ml-auto inline-flex cursor-pointer items-center gap-1 text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground">
                  <Plus size={12} /> Add a task
                </button>
              </div>
            )}
            {dayTasks.map((task, index) => (
              <TaskRow key={task.id} task={task} index={index} dateKey={dateKey} onEdit={onEdit} onToggle={onToggle} />
            ))}
            {provided.placeholder}
            {dayTasks.length > 0 && (
              // Hidden (not just transparent) on desktop so it costs no height
              // until the day is hovered; always visible on touch.
              <div className="hidden py-2 pr-4 sm:pr-5 max-md:flex md:group-hover/day:flex">
                <button onClick={() => onAdd(dateKey)}
                  className="inline-flex cursor-pointer items-center gap-1 text-[12.5px] font-medium text-muted-foreground/70 transition-colors hover:text-foreground">
                  <Plus size={12} /> Add a task
                </button>
              </div>
            )}
          </div>
        )}
      </Droppable>
    </div>
  );
});

// ── Data hooks ────────────────────────────────────────────────────────────────
interface PlanPath {
  headline?: string;
  topSkill?: Skill | null;
  overallCurrent?: number | null;
  target?: number | null;
  gaps?: Partial<Record<Skill, number>>;
}

interface PlannerData {
  config: PlanConfig | null;
  tasks: TaskMap;
  weakSkills: Skill[];
  path?: PlanPath | null;
  profile: { targetBand: number | null; examDate: string | null };
}

function emptyPlanner(): PlannerData {
  return {
    config: null,
    tasks: {},
    weakSkills: [],
    path: null,
    profile: { targetBand: null, examDate: null },
  };
}

/** Normalize partial cache seeds (e.g. from /home) into a full PlannerData. */
function normalizePlanner(raw: Partial<PlannerData> | null | undefined): PlannerData {
  const base = emptyPlanner();
  if (!raw || typeof raw !== "object") return base;
  return {
    config: (raw.config as PlanConfig | null) ?? null,
    tasks: (raw.tasks as TaskMap) ?? {},
    weakSkills: Array.isArray(raw.weakSkills) ? (raw.weakSkills as Skill[]) : [],
    path: raw.path && typeof raw.path === "object" ? (raw.path as PlanPath) : null,
    profile: {
      targetBand:
        typeof raw.profile?.targetBand === "number" ? raw.profile.targetBand : null,
      examDate:
        typeof raw.profile?.examDate === "string" ? raw.profile.examDate : null,
    },
  };
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function CalendarPlanner() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<PlannerData>({
    queryKey: ["planner"],
    queryFn: async () => {
      const res = await fetch("/api/planner");
      if (!res.ok) return emptyPlanner();
      return normalizePlanner(await res.json());
    },
    staleTime: 30_000,
  });
  // Defensive: home may have seeded a partial payload missing `profile`.
  const planner = normalizePlanner(data);

  // Local working copy of tasks (mirrors server; edits persist via debounced PUT).
  const [tasks, setTasks] = useState<TaskMap>({});
  const [config, setConfig] = useState<PlanConfig | null>(null);
  // Seed the working copy once, when server data first arrives. State is
  // adjusted during render (with previous-value tracking) instead of in an
  // effect — see react.dev "You Might Not Need an Effect".
  const [seeded, setSeeded] = useState(false);
  if (data && !seeded) {
    setSeeded(true);
    setTasks(planner.tasks);
    setConfig(planner.config);
  }

  const [activeTab, setActiveTab] = useState<"week" | "kanban" | "canvas">("week");
  // Roadmap & setup is a dialog, not a view: configuring the plan should not
  // cost you sight of it. `activeTab` stays the three real views.
  const [setupOpen, setSetupOpen] = useState(false);
  const { isPro, loading: proLoading } = usePro();
  const canvasLocked = !proLoading && !canUsePlannerCanvas(isPro);
  const [weekStart, setWeekStart] = useState<DateTime>(() => DateTime.now().startOf("week"));
  // Captured once at mount — "today" doesn't need to tick live, and impure
  // clock reads during render break React Compiler memoization.
  const [today] = useState(() => DateTime.now());
  const [modal, setModal] = useState<null | { mode: "add"; dateKey: string } | { mode: "edit"; dateKey: string; task: PlanTask }>(null);

  // Setup controls
  const [includeWeekends, setIncludeWeekends] = useState(false);
  const [intensity, setIntensity] = useState<PlanConfig["intensity"]>("standard");
  // Which days of the week the reader can actually study, and for how long.
  // "Weekdays or all seven" was the entire availability model, and it has no
  // answer for the shape a working week usually has.
  const [studyWeekdays, setStudyWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [dailyMinutes, setDailyMinutes] = useState(30);
  // Mirror the plan config into the setup controls whenever it changes,
  // using the same render-time adjustment pattern as the seed above.
  const [prevConfig, setPrevConfig] = useState<PlanConfig | null>(null);
  if (config !== prevConfig) {
    setPrevConfig(config);
    if (config) {
      setIncludeWeekends(config.includeWeekends);
      setIntensity(config.intensity);
      setStudyWeekdays(studyWeekdaysOf(config));
      if (config.dailyMinutes && config.dailyMinutes > 0) setDailyMinutes(config.dailyMinutes);
    }
  }

  // ── Persist (debounced PUT) ────────────────────────────────────────────────
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persist = useCallback((nextTasks: TaskMap, nextConfig: PlanConfig | null) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      fetch("/api/planner", {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ tasks: nextTasks, config: nextConfig }),
      }).catch(() => {});
    }, 700);
  }, []);
  const commit = useCallback((nextTasks: TaskMap) => {
    setTasks(nextTasks);
    persist(nextTasks, config);
  }, [config, persist]);

  // ── Generate ───────────────────────────────────────────────────────────────
  const generate = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/planner/generate", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({
          includeWeekends,
          studyWeekdays,
          intensity,
          dailyMinutes,
          startDate: DateTime.now().toISODate(),
        }),
      });
      if (!res.ok) throw new Error("generate failed");
      return res.json() as Promise<PlannerData>;
    },
    onSuccess: (res) => {
      const next = normalizePlanner({
        ...(qc.getQueryData<PlannerData>(["planner"]) ?? emptyPlanner()),
        ...res,
      });
      setTasks(next.tasks);
      setConfig(next.config);
      setSeeded(true);
      qc.setQueryData(["planner"], next);
      // Today's Route reads the plan from the home cache — keep it in lockstep.
      qc.setQueriesData<{ planner?: { tasks?: TaskMap; config?: unknown } }>(
        { queryKey: ["home"] },
        (old) =>
          old
            ? { ...old, planner: { tasks: next.tasks, config: next.config } }
            : old,
      );
      setWeekStart(DateTime.now().startOf("week"));
      setActiveTab("week");
      setSetupOpen(false);
      const n = Object.values(next.tasks).reduce((a, t) => a + t.length, 0);
      const w = next.config?.weeks;
      const head = next.path?.headline;
      toast.success(
        head
          ? `${head} · ${n} tasks ready`
          : `Your ${w != null ? `${w}-week ` : ""}path is ready — ${n} tasks. Let's go! 🚀`,
      );
    },
    onError: () => toast.error("Couldn't build your plan. Try again."),
  });

  // ── CRUD ───────────────────────────────────────────────────────────────────
  const handleDragEnd = useCallback((r: DropResult) => {
    const { source: src, destination: dst } = r;
    if (!dst || (src.droppableId === dst.droppableId && src.index === dst.index)) return;
    const srcList = Array.from(tasks[src.droppableId] ?? []);
    const dstList = src.droppableId === dst.droppableId ? srcList : Array.from(tasks[dst.droppableId] ?? []);
    const [moved] = srcList.splice(src.index, 1);
    dstList.splice(dst.index, 0, moved);
    commit({ ...tasks, [src.droppableId]: srcList, [dst.droppableId]: dstList });
  }, [tasks, commit]);
  const addTask = (dateKey: string, p: Omit<PlanTask, "id">) => {
    commit({ ...tasks, [dateKey]: [...(tasks[dateKey] ?? []), { ...p, id: `task-${Date.now()}` }] });
    setModal(null);
  };
  const editTask = (dateKey: string, id: string, p: Omit<PlanTask, "id">) => {
    commit({ ...tasks, [dateKey]: (tasks[dateKey] ?? []).map(t => t.id === id ? { ...p, id } : t) });
    setModal(null);
  };
  const deleteTask = (dateKey: string, id: string) => {
    commit({ ...tasks, [dateKey]: (tasks[dateKey] ?? []).filter(t => t.id !== id) });
    setModal(null);
  };
  const toggleDone = (dateKey: string, id: string) => {
    commit({ ...tasks, [dateKey]: (tasks[dateKey] ?? []).map(t => t.id === id ? { ...t, done: !t.done } : t) });
  };

  // Row/day handlers must keep the same identity across renders or the memoized
  // DayGroup/TaskRow would re-render on every drag update. The ref holds the
  // latest closure; the exposed callbacks never change.
  const latest = useRef({ toggleDone });
  useEffect(() => { latest.current = { toggleDone }; });
  const onToggle = useCallback((dateKey: string, id: string) => latest.current.toggleDone(dateKey, id), []);
  const onEdit = useCallback((dateKey: string, task: PlanTask) => setModal({ mode: "edit", dateKey, task }), [setModal]);
  const onAdd = useCallback((dateKey: string) => setModal({ mode: "add", dateKey }), [setModal]);

  // ── Derived ────────────────────────────────────────────────────────────────
  // Memoized so the DateTime instances stay referentially stable for DayGroup.
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => weekStart.plus({ days: i })), [weekStart]);
  const todayISO = today.toISODate() as string;
  // "August 3 to 9" — spelled out, and only repeats the month when it changes.
  const weekLabel = (() => {
    const s = days[0], e = days[6];
    return s.month === e.month
      ? `${s.toFormat("MMMM d")} to ${e.toFormat("d")}`
      : `${s.toFormat("MMMM d")} to ${e.toFormat("MMMM d")}`;
  })();
  const hasPlan = Object.values(tasks).some((t) => t.length > 0);
  const totalTasks = Object.values(tasks).reduce((a, t) => a + t.length, 0);
  const skillLoad = SKILL_ORDER.map((s) => ({ skill: s, n: Object.values(tasks).flat().filter((t) => t.type === s).length }));
  // Optional-chain profile: home may seed a partial ["planner"] cache without it.
  const examDate = planner.profile?.examDate ?? config?.examDate ?? null;
  const targetBand = planner.profile?.targetBand ?? config?.targetBand ?? null;
  const daysToExam = examDate ? Math.max(0, Math.ceil((new Date(examDate).getTime() - today.toMillis()) / 86_400_000)) : null;

  // Same blocks the route fallback draws, so the swap into the real planner
  // moves nothing — see components/planner/planner-skeleton.tsx.
  if (isLoading) return <PlannerSkeleton />;

  return (
    <>
      <div className="w-full flex flex-col gap-5 select-none">
        {/* ── HEADER ── */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Your path to target</h1>
        </div>

        {/* ── VIEW TABS + SETUP ──
            Roadmap & setup is not a third way to look at the plan, it is where
            the plan is configured — so it sits outside the segmented control
            as its own button, and opens in a dialog over the plan rather than
            replacing it. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex w-fit flex-wrap gap-1 rounded-lg border border-border p-1">
            {(["week", "kanban", "canvas"] as const).map((t) => {
              const isActive = activeTab === t;
              const Icon = t === "week" ? SquaresFour : t === "kanban" ? Columns : NotePencil;
              const label = t === "week" ? "Week View" : t === "kanban" ? "Kanban Board" : "Canvas";
              return (
                <button key={t} onClick={() => setActiveTab(t)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold tracking-tight outline-none transition-all",
                    isActive
                      ? "bg-card text-foreground shadow-2xs ring-1 ring-black/[0.03]"
                      : "text-foreground hover:bg-surface",
                  )}>
                  <Icon size={16} className="shrink-0" />
                  <span>{label}</span>
                  {t === "canvas" && canvasLocked && (
                    <Crown size={13} weight="fill" className="shrink-0 text-amber-500" />
                  )}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setSetupOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={setupOpen}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium tracking-tight outline-none transition-colors",
              setupOpen
                ? "border-border bg-surface text-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-surface hover:text-foreground",
            )}
          >
            <Sliders size={16} className="shrink-0" />
            <span>Roadmap &amp; setup</span>
          </button>
        </div>

        {/* ── WEEK VIEW ── */}
        {activeTab === "week" ? (
          !hasPlan ? (
            <EmptyState onGo={() => setSetupOpen(true)} />
          ) : (
          <div className="flex flex-col gap-4 animate-[fadeIn_0.2s_ease-out]">
            {/* Week header + nav */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">{weekLabel}</h2>
              </div>

              <div className="flex items-center gap-2">
                <button onClick={() => setWeekStart(DateTime.now().startOf("week"))}
                  className="cursor-pointer px-1 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground">
                  Go to this week
                </button>
                <button onClick={() => setWeekStart(p => p.minus({ days: 7 }))} aria-label="Previous week"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-surface hover:text-foreground">
                  <CaretLeft size={14} />
                </button>
                <button onClick={() => setWeekStart(p => p.plus({ days: 7 }))} aria-label="Next week"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-surface hover:text-foreground">
                  <CaretRight size={14} />
                </button>
              </div>
            </div>



            {/* Agenda */}
            <DragDropContext onDragEnd={handleDragEnd}>
              <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_12px_32px_-18px_rgba(0,0,0,0.16)]">
                {days.map((day, i) => {
                  const dateKey = day.toISODate() as string;
                  return (
                    <DayGroup
                      key={dateKey}
                      day={day}
                      dateKey={dateKey}
                      dayTasks={tasks[dateKey] ?? NO_TASKS}
                      isToday={dateKey === todayISO}
                      isFirst={i === 0}
                      onAdd={onAdd}
                      onEdit={onEdit}
                      onToggle={onToggle}
                    />
                  );
                })}
              </div>
            </DragDropContext>

            <p className="text-[11.5px] text-muted-foreground/60">
              Drag a task to another day to reschedule · pencil to edit
            </p>
          </div>
          )
        ) : activeTab === "kanban" ? (
          !hasPlan ? (
            <EmptyState onGo={() => setSetupOpen(true)} />
          ) : (
          /* ── KANBAN BOARD ──

             Seven quiet columns, in the Week View's language rather than a
             second one of its own. The board used to be the view nobody had
             come back to: five pastel card fills with matching borders,
             titles, chips and buttons, a gradient "FULL MOCK" pill, an amber
             ring, a green glow on today and a colour legend at the foot to
             explain it all. A legend is the tell — it says the colour is
             carrying meaning the card never writes down.

             So the colour left the card and became a 3px spine down its left
             edge. A week still sorts by skill at a glance, as a row of
             ribbons, but each card is white with one hairline and its skill is
             now written in words underneath the title — which is what let the
             legend go.

             Everything else followed from the column being 180px wide: a
             title, one meta line, and nothing else. The count chip, the clock
             chip and the Start pill were three rows of chrome around a title
             that was already wrapping to five lines; the card itself is the
             link now.

             The row scrolls sideways below `xl` instead of cramming seven
             columns into 768px (~95px each, unreadable) or stacking them into
             one tall list on a phone. */
          <div className="flex flex-col gap-4 animate-[fadeIn_0.2s_ease-out]">
            {/* Week header + nav */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">{weekLabel}</h2>
              </div>

              <div className="flex items-center gap-2">
                <button onClick={() => setWeekStart(DateTime.now().startOf("week"))}
                  className="cursor-pointer px-1 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground">
                  Go to this week
                </button>
                <button onClick={() => setWeekStart(p => p.minus({ days: 7 }))} aria-label="Previous week"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-surface hover:text-foreground">
                  <CaretLeft size={14} />
                </button>
                <button onClick={() => setWeekStart(p => p.plus({ days: 7 }))} aria-label="Next week"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-surface hover:text-foreground">
                  <CaretRight size={14} />
                </button>
              </div>
            </div>

            <DragDropContext onDragEnd={handleDragEnd}>
              {/* The negative margin lets a card's focus ring and shadow clear
                  the scroll container's edge instead of being clipped by it. */}
              <div className="-mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
                {days.map((day) => {
                  const dateKey = day.toISODate() as string;
                  const dayTasks = tasks[dateKey] ?? NO_TASKS;
                  const isToday = dateKey === todayISO;
                  const isWeekend = day.weekday >= 6;

                  return (
                    <div
                      key={dateKey}
                      // `flex-1` with a floor rather than a fixed width: the
                      // columns share the space when there is enough of it and
                      // the row scrolls sideways when there is not. A viewport
                      // breakpoint cannot decide this — the rail takes ~165px,
                      // so a 1550px window leaves the board 950px and seven
                      // 135px columns, which is narrower than a two-line title
                      // can survive.
                      className="flex min-w-[168px] flex-1 flex-col"
                    >
                      {/* Day header — a ruled strip, not a glowing medallion.
                          Today is the one rule on the board that is not a
                          hairline, which is enough to find it.

                          No `2/5` counter: every card on the column already
                          carries a filled tick or an empty circle, so the
                          count was the same fact a third time and it put a
                          number in the corner of all seven days. */}
                      <div
                        className={cn(
                          "flex items-baseline gap-1.5 border-b pb-1.5",
                          isToday ? "border-primary" : "border-border",
                        )}
                      >
                        <span
                          className={cn(
                            "text-[11px] font-semibold uppercase",
                            isToday ? "text-primary" : isWeekend ? "text-muted/70" : "text-muted",
                          )}
                        >
                          {day.toFormat("ccc")}
                        </span>
                        <span
                          className={cn(
                            "text-[14px] font-bold tabular-nums",
                            isToday ? "text-primary" : isWeekend ? "text-muted/70" : "text-foreground",
                          )}
                        >
                          {day.toFormat("d")}
                        </span>
                      </div>

                      {/* The tray. A quiet fill reads as a column without the
                          2px dashed outline the empty days used to wear —
                          seven of those was the loudest thing on the board.
                          The literal is the score report's header-strip tint:
                          `--theme-surface` is #f7f7fb, which on white is not a
                          column, it is nothing. */}
                      <div className="mt-1.5 flex flex-1 flex-col rounded-lg bg-[#f4f5f9] p-1.5">
                        <Droppable droppableId={dateKey}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.droppableProps}
                              className={cn(
                                "flex min-h-[120px] flex-1 flex-col gap-1.5 rounded-md transition-colors",
                                snapshot.isDraggingOver && "bg-primary/10 ring-1 ring-primary/30",
                              )}
                            >
                              {dayTasks.length === 0 && !snapshot.isDraggingOver && (
                                <p className="py-7 text-center text-[11px] text-muted/60">
                                  {isWeekend ? "Rest day" : "Nothing planned"}
                                </p>
                              )}

                              {dayTasks.map((task, index) => {
                                const s = TASK_STYLES[task.type] ?? TASK_STYLES.reading;
                                const isTaskDone = !!task.done;
                                return (
                                  <Draggable key={task.id} draggableId={task.id} index={index}>
                                    {(provided, snapshot) => (
                                      <div
                                        ref={provided.innerRef}
                                        {...provided.draggableProps}
                                        {...provided.dragHandleProps}
                                        style={provided.draggableProps.style}
                                        className={cn(
                                          // Every horizontal pixel here comes off the text: at seven
                                          // columns the card has ~130px for a
                                          // title, and "Listening · Mock · 40m"
                                          // is the line that decides the trim.
                                          "group relative flex gap-1.5 overflow-hidden rounded-md border border-border bg-white py-2 pl-2.5 pr-1.5 transition-shadow",
                                          snapshot.isDragging
                                            ? "cursor-grabbing shadow-lg"
                                            : "cursor-grab hover:shadow-sm",
                                          isTaskDone && "opacity-65",
                                        )}
                                      >
                                        {/* The spine. The whole of the card's
                                            colour, and the reason a done card
                                            can simply go grey. */}
                                        <span
                                          aria-hidden
                                          className={cn(
                                            "absolute inset-y-0 left-0 w-[3px]",
                                            isTaskDone ? "bg-border" : s.dot,
                                          )}
                                        />

                                        <button
                                          onClick={(e) => { e.stopPropagation(); onToggle(dateKey, task.id); }}
                                          className="mt-px shrink-0 self-start transition-transform active:scale-95"
                                          title={isTaskDone ? "Mark as not done" : "Mark as done"}
                                          aria-label={isTaskDone ? "Mark as not done" : "Mark as done"}
                                        >
                                          {isTaskDone
                                            ? <CheckCircle size={15} weight="fill" className="text-primary" />
                                            : <Circle size={15} weight="bold" className="text-muted/40 transition-colors hover:text-muted" />}
                                        </button>

                                        {/* The card is the link — there is no
                                            room beside a wrapping title for a
                                            Start pill, and a kanban card that
                                            opens on click is what a reader
                                            already expects. `pr-4` keeps the
                                            title clear of the pencil. */}
                                        <Link
                                          href={withPlanReturn(
                                            task.href ?? defaultTaskHref(task.type),
                                            "/planner",
                                          )}
                                          onClick={(e) => e.stopPropagation()}
                                          className="min-w-0 flex-1"
                                        >
                                          <p
                                            title={task.title}
                                            className={cn(
                                              "line-clamp-2 text-[12px] font-semibold leading-snug text-foreground",
                                              isTaskDone && "line-through decoration-1",
                                            )}
                                          >
                                            {task.title}
                                          </p>
                                          <p
                                            title={metaParts(task).join(" · ")}
                                            className="mt-0.5 truncate text-[11px] text-muted"
                                          >
                                            {cardMeta(task)}
                                          </p>
                                        </Link>

                                        {/* The pencil floats over the title
                                            rather than reserving a lane beside
                                            it. Sixteen permanent pixels is a
                                            seventh of the text column here, and
                                            it cost every card its second line —
                                            "IELTS Actual Tests Reading · Test 2"
                                            clipped to "…Reading ·". It only
                                            covers anything while the pointer is
                                            on the card. */}
                                        <button
                                          onClick={(e) => { e.stopPropagation(); onEdit(dateKey, task); }}
                                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-white text-muted opacity-0 shadow-sm transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                                          title="Edit task"
                                          aria-label="Edit task"
                                        >
                                          <PencilSimple size={12} weight="bold" />
                                        </button>
                                      </div>
                                    )}
                                  </Draggable>
                                );
                              })}
                              {provided.placeholder}
                            </div>
                          )}
                        </Droppable>

                        <button
                          onClick={() => onAdd(dateKey)}
                          className="mt-1.5 flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold text-muted/70 transition-colors hover:bg-white hover:text-foreground"
                        >
                          <Plus size={11} weight="bold" />
                          Add
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </DragDropContext>

            {/* No legend: every card names its own skill now. */}
            <p className="text-[11.5px] text-muted-foreground/60">
              Drag a card to another day to reschedule · pencil to edit
            </p>
          </div>
          )
        ) : activeTab === "canvas" ? (
          /* ── CANVAS — a scratchpad, deliberately not gated on hasPlan ──
             Pro, unlike the plan beside it. The structured plan has to stay
             free: `lib/home-data.ts` and the Telegram daily reminder both read
             `study_plans`, so locking it would quietly take the dashboard and
             the reminder off every free account. A bag of shapes feeds
             neither, which is exactly what makes it the half that can be
             sold. */
          canvasLocked ? (
            <ProPaywall
              variant="page"
              title="The canvas is a Pro feature"
              description="A freeform scratchpad beside your plan — outline an essay, sketch a task 1 chart, map a speaking answer. Your week, your board and your roadmap stay free."
              freeHint="Free: the full study plan · Pro: the canvas"
              secondaryHref="/planner"
              secondaryLabel="Back to the plan"
            />
          ) : (
            <PlannerCanvas />
          )
        ) : null}
      </div>

      {/* ── ROADMAP & SETUP — a dialog over the plan, not a view of it ── */}
      {setupOpen && (
        <SetupModal onClose={() => setSetupOpen(false)}>
          <RoadmapSetup
            hasPlan={hasPlan}
            totalTasks={totalTasks}
            skillLoad={skillLoad}
            weakSkills={planner.weakSkills ?? []}
            targetBand={targetBand}
            examDate={examDate}
            daysToExam={daysToExam}
            weeks={config?.weeks ?? null}
            headline={planner.path?.headline ?? null}
            overallCurrent={planner.path?.overallCurrent ?? null}
            gaps={planner.path?.gaps ?? null}
            includeWeekends={includeWeekends}
            setIncludeWeekends={setIncludeWeekends}
            studyWeekdays={studyWeekdays}
            setStudyWeekdays={setStudyWeekdays}
            dailyMinutes={dailyMinutes}
            setDailyMinutes={setDailyMinutes}
            intensity={intensity}
            setIntensity={setIntensity}
            generating={generate.isPending}
            onGenerate={() => generate.mutate()}
            tasks={tasks}
          />
        </SetupModal>
      )}

      {modal?.mode === "add" && <TaskModal onSave={(p) => addTask(modal.dateKey, p)} onClose={() => setModal(null)} />}
      {modal?.mode === "edit" && <TaskModal initial={modal.task} onSave={(p) => editTask(modal.dateKey, modal.task.id, p)} onDelete={() => deleteTask(modal.dateKey, modal.task.id)} onClose={() => setModal(null)} />}
    </>
  );
}

// ── Empty state for Week View when no plan exists ────────────────────────────
function EmptyState({ onGo }: { onGo: () => void }) {
  return (
    <div className="rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_10px_28px_-14px_rgba(0,0,0,0.12)]">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <PathIcon size={22} weight="duotone" />
      </div>
      <p className="mt-4 text-sm font-bold text-foreground">No plan yet</p>
      <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">
        Generate a path weighted to your target band and weak skills.
      </p>
      <button
        onClick={onGo}
        className="btn-solid btn-solid-sm mt-5 inline-flex items-center gap-1.5 px-4 text-xs font-bold"
      >
        Build my plan <ArrowRight size={14} weight="bold" />
      </button>
    </div>
  );
}

// ── Setup dialog shell ───────────────────────────────────────────────────────
// The panel it wraps is tall (setup + skill focus + agenda), so the body
// scrolls inside the dialog and the header stays put. Body is `bg-background`,
// not white: the panel's sections are `bg-card`, and they only read as cards
// against the same ground the page gives them.
function SetupModal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    // Lock the page behind the dialog so a scroll gesture moves the panel,
    // not the plan underneath it.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center overflow-y-auto bg-black/30 p-4 backdrop-blur-[2px] animate-in fade-in duration-150 sm:p-6"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="planner-setup-title"
        className="relative my-auto flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-[0_20px_60px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-150"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border bg-card px-5 py-4">
          <div className="flex items-center gap-2">
            <Sliders size={16} className="shrink-0 text-muted-foreground" />
            <h2 id="planner-setup-title" className="text-sm font-bold text-foreground">
              Roadmap &amp; setup
            </h2>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close setup"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl text-muted outline-none transition-colors hover:bg-surface hover:text-foreground"
          >
            <X size={15} weight="bold" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

// ── Horizon calendar ─────────────────────────────────────────────────────────
// Cell edge and the gutter between cells, in px. Twelve weeks — the longest
// plan `MAX_WEEKS` allows — is 260px at these numbers, which is what lets the
// legend sit beside the calendar instead of under it.
const CELL = 18;
const GAP = 4;
const LABEL_H = 12;

/**
 * The plan these settings would build, day by day and week by week.
 *
 * This replaces a `flex-wrap` strip of day cells whose rows were however many
 * happened to fit the panel. A row was not a week, so the one question a
 * calendar exists to answer — *which days of the week is this actually asking
 * me for* — was the one it could not. Weeks are columns and weekdays are rows,
 * and the run is padded back to its first Monday so a row is one weekday all
 * the way across.
 *
 * The first cell is always today, because the preview starts there, so there is
 * no "today" marker to draw. Two days are singled out: a rehearsal, the darkest
 * step hollowed by an inset white ring, and the exam, the one cell that leaves
 * the ramp for near-black. Both also say which they are in their tooltip, so
 * neither is carried by colour alone.
 */
function HorizonCalendar({
  days,
  examDate,
  weeks,
  studyDays,
  rehearsals,
}: {
  days: PlanPreviewDay[];
  examDate: string | null;
  weeks: number;
  studyDays: number;
  rehearsals: number;
}) {
  if (days.length === 0) return null;
  // Pad back to the Monday of the opening week so every row is one weekday.
  const cells: (PlanPreviewDay | null)[] = [
    ...(Array(days[0].weekday - 1).fill(null) as null[]),
    ...days,
  ];
  const columns = Math.ceil(cells.length / 7);
  const examInView = examDate != null && days.some((d) => d.key === examDate);

  // A month label sits over the first column that opens a new month — the same
  // time axis GitHub draws, and the only thing that dates the grid.
  const months: (string | null)[] = [];
  let lastMonth = "";
  for (let c = 0; c < columns; c++) {
    const first = cells.slice(c * 7, c * 7 + 7).find(Boolean);
    const m = first ? DateTime.fromISO(first.key).toFormat("LLL") : "";
    months.push(m && m !== lastMonth ? m : null);
    if (m) lastMonth = m;
  }

  const span = `${DateTime.fromISO(days[0].key).toFormat("d LLL")} to ${DateTime.fromISO(days[days.length - 1].key).toFormat("d LLL")}`;

  return (
    <div className="flex w-full flex-wrap items-start gap-x-6 gap-y-3">
      {/* Twelve weeks is 286px with its weekday gutter, and the dialog's box is
          narrower than that on a phone. It scrolls there rather than shrinking
          the cells: an 11px cell is not a target and not a colour you can read
          a step off. `px-1` keeps a rehearsal's ring off the scroll edge. */}
      <div
        role="img"
        aria-label={`Plan horizon, ${span}: ${weeks} week${weeks === 1 ? "" : "s"}, ${studyDays} study days and ${rehearsals} timed rehearsal${rehearsals === 1 ? "" : "s"}.`}
        className="-mx-1 flex max-w-full gap-1.5 overflow-x-auto px-1 pb-1"
      >
        {/* Mon / Wed / Fri only — seven labels beside 18px rows is more ink
            than axis, and three is enough to count the rest off. */}
        <div className="flex shrink-0 flex-col" style={{ gap: GAP }} aria-hidden>
          <span style={{ height: LABEL_H }} />
          {WEEKDAYS.map(({ n, label }) => (
            <span
              key={n}
              style={{ height: CELL, lineHeight: `${CELL}px` }}
              className="text-[9px] text-muted-foreground"
            >
              {n % 2 === 1 && n <= 5 ? label.charAt(0) : ""}
            </span>
          ))}
        </div>

        <div className="shrink-0">
          <div
            className="grid"
            style={{
              gridTemplateColumns: `repeat(${columns}, ${CELL}px)`,
              gap: GAP,
              height: LABEL_H,
              marginBottom: GAP,
            }}
            aria-hidden
          >
            {months.map((m, i) => (
              <span
                key={i}
                className="whitespace-nowrap text-[9px] font-medium leading-none text-muted-foreground"
              >
                {m}
              </span>
            ))}
          </div>

          <div
            className="grid grid-flow-col"
            style={{
              gridTemplateRows: `repeat(7, ${CELL}px)`,
              gridAutoColumns: `${CELL}px`,
              gap: GAP,
            }}
          >
            {cells.map((d, i) =>
              d == null ? (
                <span key={`pad-${i}`} />
              ) : (
                <HorizonCell key={d.key} day={d} isExam={d.key === examDate} />
              ),
            )}
          </div>
        </div>
      </div>

      <HorizonLegend showExam={examInView} />
    </div>
  );
}

function HorizonCell({ day, isExam }: { day: PlanPreviewDay; isExam: boolean }) {
  const when = DateTime.fromISO(day.key).toFormat("ccc d LLL");
  const note = isExam
    ? "Exam day"
    : day.study
      ? `${PHASE_LABELS[day.phase ?? "build"]} · ${day.minutes} min${day.rehearsal ? " · timed rehearsal" : ""}`
      : "Rest day";
  return (
    <span
      title={`${when} — ${note}`}
      className={cn(
        "rounded-[3px]",
        isExam ? "bg-foreground" : !day.study && "bg-foreground/[0.07]",
      )}
      style={
        isExam || !day.study
          ? undefined
          : {
              backgroundColor: HORIZON_RAMP[day.phase ?? "build"],
              // A rehearsal is the darkest day hollowed out, not a fifth hue.
              boxShadow: day.rehearsal ? "inset 0 0 0 3px #fff" : undefined,
            }
      }
    />
  );
}

/** Reading key. A ramp with no "less → more" anchor is a decoration. */
function HorizonLegend({ showExam }: { showExam: boolean }) {
  const swatch = "h-2.5 w-2.5 shrink-0 rounded-[2px]";
  return (
    <div className="flex flex-col gap-1.5 text-[10px] text-muted-foreground">
      <span className="flex items-center gap-1.5">
        Lighter
        {(["taper", "diagnose", "build", "peak"] as Phase[]).map((p) => (
          <span key={p} className={swatch} style={{ backgroundColor: HORIZON_RAMP[p] }} />
        ))}
        Heavier
      </span>
      <span className="flex items-center gap-1.5">
        <span className={cn(swatch, "bg-foreground/[0.07]")} /> Rest day
      </span>
      <span className="flex items-center gap-1.5">
        <span
          className={cn(swatch, "shadow-[inset_0_0_0_2px_#fff]")}
          style={{ backgroundColor: HORIZON_RAMP.peak }}
        />{" "}
        Timed rehearsal
      </span>
      {showExam && (
        <span className="flex items-center gap-1.5">
          <span className={cn(swatch, "bg-foreground")} /> Exam day
        </span>
      )}
    </div>
  );
}

// ── Roadmap & Setup — plain surfaces, one accent (the generate action) ───────
function RoadmapSetup({
  hasPlan,
  totalTasks,
  skillLoad,
  weakSkills,
  targetBand,
  examDate,
  daysToExam,
  weeks,
  headline,
  overallCurrent,
  gaps,
  includeWeekends,
  setIncludeWeekends,
  studyWeekdays,
  setStudyWeekdays,
  dailyMinutes,
  setDailyMinutes,
  intensity,
  setIntensity,
  generating,
  onGenerate,
  tasks,
}: {
  hasPlan: boolean;
  totalTasks: number;
  skillLoad: { skill: Skill; n: number }[];
  weakSkills: Skill[];
  targetBand: number | null;
  examDate: string | null;
  daysToExam: number | null;
  weeks: number | null;
  headline: string | null;
  overallCurrent: number | null;
  gaps: Partial<Record<Skill, number>> | null;
  includeWeekends: boolean;
  setIncludeWeekends: (v: boolean) => void;
  studyWeekdays: number[];
  setStudyWeekdays: (v: number[]) => void;
  dailyMinutes: number;
  setDailyMinutes: (v: number) => void;
  intensity: PlanConfig["intensity"];
  setIntensity: (v: PlanConfig["intensity"]) => void;
  generating: boolean;
  onGenerate: () => void;
  tasks: TaskMap;
}) {
  // What pressing the button would build, recomputed as the controls move.
  // `planPreview` was written for exactly this and had no caller: the reader
  // could only find out what "Intense" meant by pressing a button that
  // rewrote their plan.
  const preview = useMemo<PlanPreview>(
    () =>
      planPreview({
        startDate: DateTime.now().toISODate() as string,
        examDate,
        includeWeekends,
        studyWeekdays,
        intensity,
        dailyMinutes,
        gaps: gaps
          ? ({
              reading: gaps.reading ?? 1,
              listening: gaps.listening ?? 1,
              writing: gaps.writing ?? 1,
              speaking: gaps.speaking ?? 1,
            } as Record<Skill, number>)
          : undefined,
      }),
    [examDate, includeWeekends, studyWeekdays, intensity, dailyMinutes, gaps],
  );
  const maxLoad = Math.max(1, ...skillLoad.map((s) => s.n));
  const flatTasks = Object.values(tasks).flat();
  const doneTotal = flatTasks.filter((t) => t.done).length;
  const donePct = totalTasks > 0 ? Math.round((doneTotal / totalTasks) * 100) : 0;
  const bySkill = skillLoad.map(({ skill, n }) => ({
    skill,
    n,
    done: flatTasks.filter((t) => t.type === skill && t.done).length,
  }));
  const agendaDays = Object.keys(tasks)
    .filter((k) => (tasks[k] ?? []).length > 0)
    .sort();
  const weeksLabel = weeks != null ? `${weeks}-week` : "personalised";
  const from = overallCurrent;
  const to = targetBand;

  return (
    <div className="flex flex-col gap-4 animate-[fadeIn_0.25s_ease-out]">
      {/* ── Setup — the one screen where the plan is configured ── */}
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              {to != null ? (
                <>
                  Band <span className="tabular-nums">{from != null ? from.toFixed(1) : "—"}</span>
                  <span className="mx-1.5 text-muted-foreground">→</span>
                  <span className="tabular-nums">{to.toFixed(1)}</span>
                </>
              ) : (
                "Your personalised plan"
              )}
            </h2>
            <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-muted-foreground">
              {headline ?? "Drills and Cambridge practice weighted to close your biggest skill gaps."}
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {hasPlan && totalTasks > 0 && (
                <span className="rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground">
                  {doneTotal}/{totalTasks} done · {donePct}%
                </span>
              )}
              {daysToExam != null && (
                <span className="rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground">
                  {daysToExam === 0 ? "Exam today" : `${daysToExam} days left`}
                </span>
              )}
              {weeks != null && (
                <span className="rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground">
                  {weeks} week{weeks === 1 ? "" : "s"}
                </span>
              )}
              {weakSkills.length > 0 && (
                <span className="rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground">
                  Boosting {weakSkills.map((s) => TYPE_LABELS[s]).join(" · ")}
                </span>
              )}
            </div>
          </div>

          {/* The only accent on this screen — the primary action. */}
          <button
            onClick={onGenerate}
            disabled={generating}
            className="btn-solid inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 px-4 text-sm font-bold lg:self-center"
          >
            <Sparkle size={15} weight="fill" />
            {generating ? "Building…" : hasPlan ? "Regenerate" : "Generate plan"}
          </button>
        </div>

        {/* ── Settings ──
            Three controls, and a preview of what they buy. The preview is the
            point: "Regenerate" is the only destructive button on the screen,
            and the reader used to have to press it to find out what a setting
            did. `planPreview` shares its horizon, budget and rehearsal rules
            with the generator, so what it draws is what gets built. */}
        <div className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Intensity</p>
            <div className="flex gap-1 rounded-lg border border-border p-1">
              {(["light", "standard", "intense"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setIntensity(v)}
                  className={cn(
                    "flex-1 cursor-pointer rounded-md px-2 py-1.5 text-center transition-all",
                    intensity === v
                      ? "bg-surface text-foreground shadow-2xs ring-1 ring-black/[0.03]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className="block text-xs font-semibold">{INTENSITY_LABELS[v].label}</span>
                  <span className="block text-[10px] text-muted-foreground">{INTENSITY_LABELS[v].sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="planner-daily-minutes" className="mb-2 block text-xs font-medium text-muted-foreground">
              Minutes a day ·{" "}
              <span className="font-semibold tabular-nums text-foreground">{preview.dailyMinutes}</span>
              <span className="text-muted-foreground"> after intensity</span>
            </label>
            <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
              <input
                id="planner-daily-minutes"
                type="range"
                min={10}
                max={120}
                step={5}
                value={dailyMinutes}
                onChange={(e) => setDailyMinutes(Number(e.target.value))}
                className="h-1 w-full cursor-pointer appearance-none rounded-full bg-surface accent-primary"
              />
              <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-foreground">
                {dailyMinutes}m
              </span>
            </div>
          </div>

          <div className="sm:col-span-2">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Days you can study
            </p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map(({ n, label }) => {
                const on = studyWeekdays.includes(n);
                return (
                  <button
                    key={n}
                    aria-pressed={on}
                    onClick={() => {
                      const next = on
                        ? studyWeekdays.filter((d) => d !== n)
                        : [...studyWeekdays, n].sort((a, b) => a - b);
                      // A plan needs at least one day. Refusing the last
                      // un-tick is kinder than building an empty week.
                      if (next.length === 0) return;
                      setStudyWeekdays(next);
                      setIncludeWeekends(next.includes(6) || next.includes(7));
                    }}
                    className={cn(
                      "h-9 w-11 cursor-pointer rounded-lg border text-xs font-semibold transition-colors",
                      on
                        ? "border-foreground/15 bg-surface text-foreground"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* What this would build — recomputed as the controls move. */}
        <div className="mt-4 rounded-lg border border-border bg-surface/60 p-3.5">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              <span className="font-semibold tabular-nums text-foreground">{preview.weeks}</span> week
              {preview.weeks === 1 ? "" : "s"}
            </span>
            <span>
              <span className="font-semibold tabular-nums text-foreground">{preview.studyDays}</span> study days
            </span>
            <span>
              <span className="font-semibold tabular-nums text-foreground">
                {Math.round(preview.minutesPerWeek / 6) / 10}h
              </span>{" "}
              a week
            </span>
            <span>
              <span className="font-semibold tabular-nums text-foreground">{preview.rehearsals}</span> timed
              rehearsal{preview.rehearsals === 1 ? "" : "s"}
            </span>
          </div>

          {/* The horizon: one cell per day, weeks running left to right. */}
          <div className="mt-3.5">
            <HorizonCalendar
              days={preview.days}
              examDate={examDate}
              weeks={preview.weeks}
              studyDays={preview.studyDays}
              rehearsals={preview.rehearsals}
            />
          </div>

          <p className="mt-2.5 text-[11px] text-muted-foreground">
            {hasPlan
              ? "Regenerating keeps every task you have ticked, everything you added by hand, and every day already behind you."
              : examDate
                ? "Plans through to your exam date."
                : "Set an exam date on your profile and the plan will run to it."}
          </p>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          {hasPlan
            ? `Current path: ${weeksLabel} · ${totalTasks} tasks · ${agendaDays.length} days`
            : daysToExam != null
              ? `Will plan through your exam (${weeksLabel}).`
              : "Set an exam date on your profile for a custom horizon."}
        </p>
      </section>

      {hasPlan && (
        /* ── Skill focus — where the plan puts its weight, and how much of each
             skill is already behind you. Every bar carries its own name, so the
             hue reinforces identity instead of being the only thing encoding it;
             fill strength (solid vs tint) is the done/remaining split. ── */
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold text-foreground">Skill focus</h3>
            <div className="flex shrink-0 items-center gap-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px] bg-foreground/70" />
                Done
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px] bg-foreground/15" />
                Remaining
              </span>
            </div>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            <span className="tabular-nums">{doneTotal}</span> of{" "}
            <span className="tabular-nums">{totalTasks}</span> tasks done ·{" "}
            <span className="tabular-nums">{donePct}%</span>
          </p>

          <div className="mt-4 flex flex-col gap-3.5">
            {bySkill.map(({ skill, n, done }) => {
              const hue = SKILL_CHART[skill];
              // Bars are scaled against the heaviest skill, so the longest bar
              // fills the track and the rest read as a share of it.
              const share = (n / maxLoad) * 100;
              const donePart = n > 0 ? (done / n) * 100 : 0;
              return (
                <div
                  key={skill}
                  className="flex h-5 items-center gap-3"
                  title={`${TYPE_LABELS[skill]}: ${done} of ${n} tasks done`}
                >
                  <span className="flex w-[104px] shrink-0 items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: hue }} />
                    <span className="truncate text-xs font-medium text-foreground">
                      {TYPE_LABELS[skill]}
                    </span>
                  </span>

                  <div className="h-2 min-w-0 flex-1 rounded-full bg-surface">
                    {/* 2px gap between the two segments, per the mark spec —
                        `flex-1` on the remainder absorbs it, so the pair never
                        overflows the share width. */}
                    <div className="flex h-full gap-[2px]" style={{ width: `${share}%` }}>
                      {done > 0 && (
                        <div
                          className="h-full shrink-0 rounded-full transition-all duration-500"
                          style={{ width: `${donePart}%`, backgroundColor: hue }}
                        />
                      )}
                      {done < n && (
                        <div
                          className="h-full min-w-0 flex-1 rounded-full transition-all duration-500"
                          style={{ backgroundColor: hue, opacity: 0.2 }}
                        />
                      )}
                    </div>
                  </div>

                  <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    <span className="font-semibold text-foreground">{done}</span>/{n}
                  </span>
                  <span className="w-12 shrink-0 text-right">
                    {weakSkills.includes(skill) && (
                      <span className="rounded border border-border px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide text-muted-foreground">
                        Focus
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
