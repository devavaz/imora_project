"use client";

import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import { DateTime } from "luxon";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import {
  CaretLeft, CaretRight, Circle, CheckCircle,
  Plus, X, PencilSimple, Trash, Check, Sparkle, Target,
  CalendarPlus, CalendarDots,
} from "@phosphor-icons/react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { PlanTask, TaskType, TaskMap, PlanConfig, Skill } from "@/lib/planner/plan";
import { RUNG_LABELS, defaultTaskHref } from "@/lib/planner/plan";
import type { WeekSetup } from "@/lib/planner/types";
import {
  DEFAULT_WEEK_SETUP,
  LISTENING_SECTIONS,
  MAX_DRILLS_PER_DAY,
  READING_PASSAGES,
  START_TIME_PRESETS,
  normalizeWeekSetup,
  weekDates,
  weekSummary,
} from "@/lib/planner/week";
import { DayPlannerDialog } from "@/components/planner/DayPlannerDialog";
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

/** A reader's own to-do (`PlanTask.todo`): the day planner's neutral card. */
const TODO_STYLE = { card: "bg-[#E4EDEE] border-[#5A8A90]/25", title: "text-[#3F6A70]", dot: "bg-[#5A8A90]" };

const TYPE_LABELS: Record<TaskType, string> = {
  listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking", vocab: "Vocab",
};
// Shared reference for empty days so memoized columns don't re-render on every
// parent render (a fresh `[]` literal would break the memo comparison).
const NO_TASKS: PlanTask[] = [];

function unitWord(t: PlanTask): string {
  // Hand-added tasks carry no count — "0 questions" under a to-do is noise.
  if (t.count == null) return "";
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

/** Breadcrumb under a task title: Reading / Drill / 20 min / 13 questions. */
function metaParts(t: PlanTask): string[] {
  if (t.todo) return ["To-do", timeLabel(taskMinutes(t))];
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
/** What the dialog edits. Everything else on a task is left as it was. */
type TaskDraft = Pick<PlanTask, "title" | "type" | "timeEstimate" | "minutes">;

function TaskModal({ initial, onSave, onDelete, onClose }: {
  initial?: PlanTask;
  onSave: (t: TaskDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const isEdit = !!initial;
  const [title, setTitle] = useState(initial?.title ?? "");
  const [type, setType]   = useState<TaskType>(initial?.type ?? "reading");
  const [time, setTime]   = useState(initial?.timeEstimate ?? "20m");
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => { titleRef.current?.focus(); }, []);

  const handleSave = () => {
    if (!title.trim()) return;
    onSave({ title: title.trim(), type, timeEstimate: time, minutes: parseMinutes(time) });
  };

  const s = TASK_STYLES[type];
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/30 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="relative w-full max-w-sm mx-4 rounded-2xl border border-border bg-white shadow-[0_20px_60px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <div className={`w-2.5 h-2.5 rounded-full ${s.dot}`} />
            <span className="text-sm font-bold text-foreground">{isEdit ? "Edit task" : "Add your own task"}</span>
          </div>
          <button onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-xl text-muted hover:bg-surface hover:text-foreground transition-colors"><X size={15} weight="bold" /></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted">Title</label>
            <input ref={titleRef} value={title} onChange={e => setTitle(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") handleSave(); if (e.key === "Escape") onClose(); }}
              placeholder="e.g. Read one Guardian article"
              className="w-full rounded-xl border border-border bg-surface/50 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/50 outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10 transition-all" />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted">Skill</label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.entries(TYPE_LABELS) as [TaskType, string][]).map(([t, label]) => (
                <button key={t} onClick={() => setType(t)}
                  className={`flex-1 min-w-[70px] rounded-xl border py-2 text-[11px] font-bold transition-all hover:scale-[1.03] active:scale-[0.97] ${type === t ? `${TASK_STYLES[t].card} ${TASK_STYLES[t].title} border-current` : "border-border bg-surface text-muted hover:text-foreground"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted">Time</label>
            <div className="flex flex-wrap gap-1.5">
              {["10m", "15m", "20m", "30m", "45m", "1h"].map((v) => (
                <button key={v} onClick={() => setTime(v)}
                  className={`flex-1 min-w-[48px] rounded-xl border py-2 text-[11px] font-bold transition-colors ${time === v ? "border-foreground/20 bg-surface text-foreground" : "border-border bg-white text-muted hover:text-foreground"}`}>
                  {v}
                </button>
              ))}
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
              <Check size={13} weight="bold" /> {isEdit ? "Save" : "Add task"}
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
  const s = task.todo ? TODO_STYLE : (TASK_STYLES[task.type] ?? TASK_STYLES.reading);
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
            {/* A to-do has nothing to start — only the tick. */}
            {!task.todo && (
            <Link href={startHref} onClick={e => e.stopPropagation()}
              className="mt-2.5 hidden w-fit items-center gap-1 rounded-lg bg-surface px-3 py-1.5 text-[12.5px] font-semibold text-muted-foreground transition-colors active:bg-secondary/60 max-md:inline-flex">
              {done ? "Redo" : "Start"}
              <CaretRight size={11} />
            </Link>
            )}
          </div>

          <button onClick={(e) => { e.stopPropagation(); onEdit(dateKey, task); }}
            className="flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-lg text-muted opacity-0 transition-all hover:bg-surface hover:text-foreground group-hover:opacity-100 max-md:opacity-100 md:self-auto"
            title="Edit task">
            <PencilSimple size={14} weight="bold" />
          </button>

          {/* Quiet by default — the single green CTA on the page is "Up next". */}
          {!task.todo && (
          <Link href={startHref} onClick={e => e.stopPropagation()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-surface px-4 py-2 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground max-md:hidden">
            {done ? "Redo" : "Start"}
            <CaretRight size={12} />
          </Link>
          )}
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

  // "Plan my week" is a dialog, not a view: configuring the plan should not
  // cost you sight of it.
  const [setupOpen, setSetupOpen] = useState(false);
  // The day planner — today on a clock — opens over the week the same way.
  const [dayOpen, setDayOpen] = useState(false);
  // The panel writes straight into the ["planner"] cache (retime, add, tick,
  // delete), but this page edits a working copy seeded once and PUTs that copy
  // whole — so on close the copy is re-read from the cache. Without it, the
  // next edit here saved the week as it was before the panel, bringing a
  // deleted task back and dropping an added one.
  const closeDay = useCallback(() => {
    setDayOpen(false);
    const fresh = qc.getQueryData<PlannerData>(["planner"]);
    if (fresh) setTasks(normalizePlanner(fresh).tasks);
  }, [qc]);
  const [weekStart, setWeekStart] = useState<DateTime>(() => DateTime.now().startOf("week"));
  // Captured once at mount — "today" doesn't need to tick live, and impure
  // clock reads during render break React Compiler memoization.
  const [today] = useState(() => DateTime.now());
  const [modal, setModal] = useState<null | { mode: "add"; dateKey: string } | { mode: "edit"; dateKey: string; task: PlanTask }>(null);

  // The week setup — a few counts. Mirrors the stored answers whenever the
  // config changes, using the same render-time adjustment as the seed above.
  const [week, setWeek] = useState<WeekSetup>(DEFAULT_WEEK_SETUP);
  const [prevConfig, setPrevConfig] = useState<PlanConfig | null>(null);
  if (config !== prevConfig) {
    setPrevConfig(config);
    if (config?.week) setWeek(normalizeWeekSetup(config.week));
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
          mode: "week",
          week,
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
      setSetupOpen(false);
      toast.success("Your week is planned. Add your own tasks with + on any day.");
    },
    onError: () => toast.error("Couldn't plan your week. Try again."),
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
  const addTask = (dateKey: string, p: TaskDraft) => {
    // `custom` is what keeps a reader's own task through a re-plan — see
    // `mergePlans`. Without it, planning the week deleted every to-do.
    const task: PlanTask = { ...p, id: `task-${Date.now()}`, href: defaultTaskHref(p.type), custom: true };
    commit({ ...tasks, [dateKey]: [...(tasks[dateKey] ?? []), task] });
    setModal(null);
  };
  const editTask = (dateKey: string, id: string, p: TaskDraft) => {
    // Merge, not replace: a planned task keeps its link to the exact drill or
    // test. Only a change of skill sends it to that skill's page instead.
    commit({
      ...tasks,
      [dateKey]: (tasks[dateKey] ?? []).map(t =>
        t.id === id ? { ...t, ...p, ...(p.type !== t.type ? { href: defaultTaskHref(p.type), rung: undefined, isMock: undefined, count: undefined } : {}) } : t),
    });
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

        {/* ── TODAY + SETUP ──
            Both open over the week rather than replacing it: "Today" is the
            day planner (today on a clock, drag to retime, tap to add), and
            "Plan my week" is where the plan is configured. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => setDayOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={dayOpen}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium tracking-tight outline-none transition-colors",
              dayOpen
                ? "border-border bg-surface text-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-surface hover:text-foreground",
            )}
          >
            <CalendarDots size={16} className="shrink-0" />
            <span>Today</span>
          </button>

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
            <CalendarPlus size={16} className="shrink-0" />
            <span>Plan my week</span>
          </button>
        </div>

        {/* ── WEEK VIEW ── */}
        <div className="flex flex-col gap-4 animate-[fadeIn_0.2s_ease-out]">
          {!hasPlan && <EmptyState onGo={() => setSetupOpen(true)} />}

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
      </div>

      {dayOpen ? <DayPlannerDialog onClose={closeDay} /> : null}

      {/* ── PLAN MY WEEK — a dialog over the plan, not a view of it ── */}
      {setupOpen && (
        <SetupModal onClose={() => setSetupOpen(false)}>
          <WeekSetupForm
            week={week}
            setWeek={setWeek}
            startDate={todayISO}
            hasPlan={hasPlan}
            generating={generate.isPending}
            onGenerate={() => generate.mutate()}
            onClose={() => setSetupOpen(false)}
          />
        </SetupModal>
      )}

      {modal?.mode === "add" && <TaskModal onSave={(p) => addTask(modal.dateKey, p)} onClose={() => setModal(null)} />}
      {modal?.mode === "edit" && <TaskModal initial={modal.task} onSave={(p) => editTask(modal.dateKey, modal.task.id, p)} onDelete={() => deleteTask(modal.dateKey, modal.task.id)} onClose={() => setModal(null)} />}
    </>
  );
}

// ── Empty state — sits above an empty week, never instead of it ─────────────
// A new student gets nothing generated. They either answer the week questions
// or write their own tasks straight onto the days below, so the week has to
// stay on screen.
function EmptyState({ onGo }: { onGo: () => void }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-white px-5 py-5 ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_10px_28px_-14px_rgba(0,0,0,0.12)] sm:flex-row sm:items-center">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <CalendarPlus size={22} weight="duotone" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-foreground">Plan your first 7 days</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          Five practice days and two full mocks at the end. Pick your drills and sections, or add your own
          tasks with <span className="font-semibold text-foreground">+ Add a task</span> on any day.
        </p>
      </div>
      <button
        onClick={onGo}
        className="btn-solid btn-solid-sm inline-flex shrink-0 items-center justify-center gap-1.5 px-4 text-xs font-bold"
      >
        Plan my week
      </button>
    </div>
  );
}

// ── Setup dialog shell ───────────────────────────────────────────────────────
// The body scrolls inside the dialog on a short screen and the header stays put.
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
        className="relative my-auto flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_20px_60px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-150"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border bg-card px-5 py-4">
          <div className="flex items-center gap-2">
            <CalendarPlus size={16} className="shrink-0 text-muted-foreground" />
            <h2 id="planner-setup-title" className="text-sm font-bold text-foreground">
              Plan my week
            </h2>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl text-muted outline-none transition-colors hover:bg-surface hover:text-foreground"
          >
            <X size={15} weight="bold" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// ── Plan my week — four questions, one button ────────────────────────────────
//
// This replaced an intensity switch, a minutes slider, a weekday picker, a
// twelve-week horizon heat-map and a skill-focus chart. Every one of them was
// accurate, and together they asked a student to design a training block
// before they had done a single drill. The shape of the week is now fixed —
// five practice days, then a full mock on each of the last two — and the
// student only says how many drills, and which sections and passages.

/** One row of pill buttons — the only control this dialog uses. */
function Pills<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; sub?: string; disabled?: boolean; title?: string }[];
  value: T | T[];
  onChange: (v: T) => void;
  label: string;
}) {
  const selected = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = selected(o.value);
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-w-[52px] flex-1 cursor-pointer rounded-xl border px-2.5 py-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-40",
              on
                ? "border-primary/40 bg-primary/[0.07] text-foreground ring-1 ring-primary/20"
                : "border-border bg-card text-muted-foreground hover:bg-surface hover:text-foreground",
            )}
          >
            <span className="block text-[13px] font-semibold leading-tight">{o.label}</span>
            {o.sub && <span className="mt-0.5 block text-[10.5px] leading-tight text-muted-foreground">{o.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}

function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 flex items-baseline gap-2 text-[13px] font-semibold text-foreground">
        <span className="text-[11px] font-bold tabular-nums text-muted-foreground">{n}</span>
        {title}
      </p>
      {children}
      {hint && <p className="mt-1.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** What each part of the paper is, so "Section 3" means something to pick. */
const SECTION_SUB: Record<number, string> = {
  1: "Conversation",
  2: "Monologue",
  3: "Discussion",
  4: "Lecture",
};
const PASSAGE_SUB: Record<number, string> = {
  1: "Easiest",
  2: "Medium",
  3: "Hardest",
};

function minutesLabel(m: number): string {
  return m < 60 ? `${m} min` : timeLabel(m);
}

function WeekSetupForm({
  week,
  setWeek,
  startDate,
  hasPlan,
  generating,
  onGenerate,
  onClose,
}: {
  week: WeekSetup;
  setWeek: (w: WeekSetup) => void;
  startDate: string;
  hasPlan: boolean;
  generating: boolean;
  onGenerate: () => void;
  onClose: () => void;
}) {
  const set = (patch: Partial<WeekSetup>) => setWeek({ ...week, ...patch });
  const dates = useMemo(() => weekDates(startDate), [startDate]);
  const summary = weekSummary(week);
  const toggle = (list: number[], v: number) =>
    (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]).sort((a, b) => a - b);
  const drillOptions = Array.from({ length: MAX_DRILLS_PER_DAY + 1 }, (_, n) => ({
    value: n,
    label: n === 0 ? "None" : String(n),
  }));
  const dayName = (key: string) => DateTime.fromISO(key).toFormat("ccc");
  const practiceSpan = `${dayName(dates[0].key)}–${dayName(dates[4].key)}`;
  const mockSpan = `${dayName(dates[5].key)} & ${dayName(dates[6].key)}`;

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-5 p-5">
        {/* The week's shape, fixed: five practice days, then two mock days.
            Drawn first so every question below reads as filling it in. */}
        <div aria-label="Your week" className="grid grid-cols-7 gap-1">
          {dates.map((d, i) => (
            <div
              key={d.key}
              className={cn(
                "rounded-lg border px-1 py-1.5 text-center",
                d.mock ? "border-amber-300/70 bg-amber-50" : "border-border bg-surface/60",
              )}
            >
              <p className={cn("text-[11px] font-semibold", i === 0 ? "text-primary" : "text-foreground")}>
                {i === 0 ? "Today" : dayName(d.key)}
              </p>
              <p className={cn("mt-0.5 text-[9.5px] font-bold uppercase tracking-wide", d.mock ? "text-amber-700" : "text-muted-foreground")}>
                {d.mock ? "Mock" : "Practice"}
              </p>
            </div>
          ))}
        </div>

        <Question
          n={1}
          title="What time do you start studying?"
          hint="Tasks follow one after another from this time."
        >
          <div className="flex flex-wrap items-stretch gap-1.5">
            <div className="min-w-0 flex-[4]">
              <Pills
                label="Start time"
                value={week.startTime}
                options={START_TIME_PRESETS.map((p) => ({ value: p.time, label: p.time, sub: p.label }))}
                onChange={(t) => set({ startTime: t })}
              />
            </div>
            <label className="flex min-w-[112px] flex-[1.3] flex-col justify-center rounded-xl border border-border bg-card px-2 py-1 text-center">
              <span className="sr-only">Other start time</span>
              <input
                type="time"
                step={300}
                value={week.startTime}
                onChange={(e) => e.target.value && set({ startTime: e.target.value })}
                className="w-full bg-transparent text-center text-[13px] font-semibold tabular-nums text-foreground outline-none"
              />
              <span className="text-[10.5px] leading-tight text-muted-foreground">Other</span>
            </label>
          </div>
        </Question>

        <Question n={2} title="Listening drills a day">
          <Pills label="Listening drills a day" value={week.listeningDrills} options={drillOptions}
            onChange={(n) => set({ listeningDrills: n })} />
        </Question>

        <Question n={3} title="Reading drills a day" hint="A drill is one question type, about 15 minutes.">
          <Pills label="Reading drills a day" value={week.readingDrills} options={drillOptions}
            onChange={(n) => set({ readingDrills: n })} />
        </Question>

        <Question n={4} title="Which Listening sections do you want to practise?" hint="One section at a time, on the exam clock. Pick none to skip.">
          <Pills
            label="Listening sections"
            value={week.listeningSections}
            options={LISTENING_SECTIONS.map((n) => ({ value: n, label: `Section ${n}`, sub: SECTION_SUB[n] }))}
            onChange={(n) => set({ listeningSections: toggle(week.listeningSections, n) })}
          />
        </Question>

        <Question n={5} title="Which Reading passages do you want to practise?" hint="One passage at a time, 20 minutes each.">
          <Pills
            label="Reading passages"
            value={week.readingPassages}
            options={READING_PASSAGES.map((n) => ({ value: n, label: `Passage ${n}`, sub: PASSAGE_SUB[n] }))}
            onChange={(n) => set({ readingPassages: toggle(week.readingPassages, n) })}
          />
        </Question>

        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-3">
          <span>
            <span className="block text-[13px] font-semibold text-foreground">Vocabulary every day</span>
            <span className="block text-[11px] text-muted-foreground">10 minutes of new and review words.</span>
          </span>
          <input
            type="checkbox"
            checked={week.vocab}
            onChange={(e) => set({ vocab: e.target.checked })}
            className="h-4 w-4 shrink-0 cursor-pointer accent-primary"
          />
        </label>
      </div>

      {/* Sticky footer: what the answers add up to, and the one action. */}
      <div className="sticky bottom-0 border-t border-border bg-card px-5 py-4">
        <div className="grid gap-1 text-xs text-muted-foreground">
          <p>
            <span className="font-semibold text-foreground">{practiceSpan}</span> ·{" "}
            <span className="tabular-nums">{summary.drills}</span> drill{summary.drills === 1 ? "" : "s"}
            {summary.parts > 0 && (
              <> · <span className="tabular-nums">{summary.parts}</span> section{summary.parts === 1 ? "" : "s"} &amp; passages</>
            )}{" "}
            · about {minutesLabel(summary.minutesPerPracticeDay)} a day from {week.startTime}
          </p>
          <p>
            <span className="font-semibold text-foreground">{mockSpan}</span> · full Listening + Reading mock ·
            about {minutesLabel(summary.minutesPerMockDay)} each
          </p>
        </div>
        {hasPlan && (
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Replaces your planned tasks from today on. Ticked tasks and tasks you added yourself stay.
          </p>
        )}
        <div className="mt-3 flex items-center justify-end gap-2">
          <button onClick={onClose} className="btn-ghost btn-ghost-sm inline-flex items-center px-4 text-xs font-bold">
            {hasPlan ? "Cancel" : "I'll add my own"}
          </button>
          <button
            onClick={onGenerate}
            disabled={generating}
            className="btn-solid btn-solid-sm inline-flex cursor-pointer items-center gap-1.5 px-4 text-xs font-bold"
          >
            <Sparkle size={14} weight="fill" />
            {generating ? "Planning…" : "Plan my week"}
          </button>
        </div>
      </div>
    </div>
  );
}
