"use client";

import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import { DateTime } from "luxon";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import {
  CaretLeft, CaretRight, SquaresFour, Circle, CheckCircle,
  Plus, X, PencilSimple, Trash, Check, Sparkle, Target, CalendarBlank,
  Lightning, ArrowRight, Confetti, Path as PathIcon, Columns, Clock,
} from "@phosphor-icons/react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { PlanTask, TaskType, TaskMap, PlanConfig, Skill } from "@/lib/planner/plan";
import { INTENSITY_LABELS } from "@/lib/planner/plan";

// Re-exported alias so existing imports keep working.
export type StudyTask = PlanTask;

// ── Colour palette — matches the app-wide per-skill hues ─────────────────────
const TASK_STYLES: Record<TaskType, { card: string; title: string; badge: string; time: string; btn: string; dot: string; bar: string }> = {
  listening: { card: "bg-violet-50 border-violet-200/70",  title: "text-violet-800",  badge: "bg-violet-100 text-violet-700", time: "text-violet-500", btn: "border-violet-400 text-violet-600 hover:bg-violet-100", dot: "bg-violet-500", bar: "bg-violet-500" },
  reading:   { card: "bg-blue-50 border-blue-200/70",      title: "text-blue-800",    badge: "bg-blue-100 text-blue-700",     time: "text-blue-500",   btn: "border-blue-400 text-blue-600 hover:bg-blue-100",     dot: "bg-blue-500",   bar: "bg-blue-500" },
  writing:   { card: "bg-rose-50 border-rose-200/70",      title: "text-rose-800",    badge: "bg-rose-100 text-rose-700",     time: "text-rose-500",   btn: "border-rose-400 text-rose-600 hover:bg-rose-100",     dot: "bg-coral",      bar: "bg-coral" },
  speaking:  { card: "bg-emerald-50 border-emerald-200/70",title: "text-emerald-800", badge: "bg-emerald-100 text-emerald-700",time: "text-emerald-500",btn: "border-emerald-400 text-emerald-600 hover:bg-emerald-100",dot: "bg-emerald-500",bar: "bg-emerald-500" },
  vocab:     { card: "bg-amber-50 border-amber-200/70",    title: "text-amber-800",   badge: "bg-amber-100 text-amber-700",   time: "text-amber-500",  btn: "border-amber-400 text-amber-600 hover:bg-amber-100",  dot: "bg-amber-500",  bar: "bg-amber-500" },
};

const TYPE_LABELS: Record<TaskType, string> = {
  listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking", vocab: "Vocab",
};
const SKILL_ORDER: Skill[] = ["listening", "reading", "writing", "speaking"];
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

/** Breadcrumb under a task title: Reading / Drill / 20 min / 13 questions. */
function metaParts(t: PlanTask): string[] {
  const kind = t.isMock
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
      href: type === "vocab" ? "/drills" : type === "speaking" ? "/tests/speaking" : "/tests",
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
          <button onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-foreground transition-colors"><X size={15} weight="bold" /></button>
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
            <button onClick={onClose} className="rounded-xl border border-border px-4 py-2 text-xs font-bold text-muted hover:bg-surface transition-all">Cancel</button>
            <button onClick={handleSave} disabled={!title.trim()}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_16px_rgba(46,204,113,0.3)] active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed">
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
            {task.reason && (
              <p className="mt-1 line-clamp-1 text-[11px] leading-snug text-muted-foreground/80 max-md:hidden">
                {task.reason}
              </p>
            )}

            {/* Phone action row — the desktop button has no room next to the title. */}
            <Link href={task.href ?? "/tests"} onClick={e => e.stopPropagation()}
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
          <Link href={task.href ?? "/tests"} onClick={e => e.stopPropagation()}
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

  const [activeTab, setActiveTab] = useState<"week" | "kanban" | "roadmap">("week");
  const [weekStart, setWeekStart] = useState<DateTime>(() => DateTime.now().startOf("week"));
  // Captured once at mount — "today" doesn't need to tick live, and impure
  // clock reads during render break React Compiler memoization.
  const [today] = useState(() => DateTime.now());
  const [modal, setModal] = useState<null | { mode: "add"; dateKey: string } | { mode: "edit"; dateKey: string; task: PlanTask }>(null);

  // Setup controls
  const [includeWeekends, setIncludeWeekends] = useState(false);
  const [intensity, setIntensity] = useState<PlanConfig["intensity"]>("standard");
  // Mirror the plan config into the setup controls whenever it changes,
  // using the same render-time adjustment pattern as the seed above.
  const [prevConfig, setPrevConfig] = useState<PlanConfig | null>(null);
  if (config !== prevConfig) {
    setPrevConfig(config);
    if (config) { setIncludeWeekends(config.includeWeekends); setIntensity(config.intensity); }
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
        body: JSON.stringify({ includeWeekends, intensity, startDate: DateTime.now().toISODate() }),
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
      setWeekStart(DateTime.now().startOf("week"));
      setActiveTab("week");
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

  // "Week 3 of 12" — index of the shown week within the generated plan.
  const weekOfLabel = (() => {
    if (!config?.startDate || !config.weeks) return null;
    const planStart = DateTime.fromISO(config.startDate).startOf("week");
    const index = Math.round(weekStart.diff(planStart, "weeks").weeks) + 1;
    if (index < 1 || index > config.weeks) return null;
    return `Week ${index} of ${config.weeks}`;
  })();

  // This week's load, for the header line + progress bar.
  const weekTasks = days.flatMap((d) => tasks[d.toISODate() as string] ?? []);
  const weekDone = weekTasks.filter((t) => t.done).length;
  const weekPct = weekTasks.length ? Math.round((weekDone / weekTasks.length) * 100) : 0;
  const weekMinutes = weekTasks
    .filter((t) => !t.done)
    .reduce((sum, t) => sum + taskMinutes(t), 0);

  // Earliest unfinished task in the whole plan — always actionable, even while
  // looking at another week. Overdue work surfaces first (and says so) rather
  // than being skipped for something scheduled later.
  const upNext = (() => {
    const dateKey = Object.keys(tasks)
      .filter((k) => (tasks[k] ?? []).some((t) => !t.done))
      .sort()[0];
    if (!dateKey) return null;
    const task = (tasks[dateKey] ?? []).find((t) => !t.done);
    if (!task) return null;
    return {
      task,
      dateKey,
      day: DateTime.fromISO(dateKey),
      overdue: dateKey < todayISO,
    };
  })();

  if (isLoading) {
    return (
      <div className="w-full">
        <div className="mb-4 h-10 w-72 rounded-2xl skeleton" />
        <div className="h-[520px] rounded-2xl skeleton" />
      </div>
    );
  }

  return (
    <>
      <div className="w-full flex flex-col gap-5 select-none">
        {/* ── HEADER ── */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Your path to target</h1>
        </div>

        {/* ── TAB BAR — same segmented control as the Practice Exams hub ── */}
        <div className="flex w-fit flex-wrap gap-1 rounded-lg border border-border p-1">
          {(["week", "kanban", "roadmap"] as const).map((t) => {
            const isActive = activeTab === t;
            const Icon = t === "week" ? SquaresFour : t === "kanban" ? Columns : Sparkle;
            const label = t === "week" ? "Week View" : t === "kanban" ? "Kanban Board" : "Roadmap & Setup";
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
              </button>
            );
          })}
        </div>

        {/* ── WEEK VIEW ── */}
        {activeTab === "week" ? (
          !hasPlan ? (
            <EmptyState onGo={() => setActiveTab("roadmap")} />
          ) : (
          <div className="flex flex-col gap-4 animate-[fadeIn_0.2s_ease-out]">
            {/* Week header + nav */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                {weekOfLabel && (
                  <p className="text-[13px] font-medium text-muted-foreground">{weekOfLabel}</p>
                )}
                <h2 className="mt-0.5 text-2xl font-semibold tracking-tight text-foreground">{weekLabel}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {weekTasks.length === 0
                    ? "Nothing scheduled this week"
                    : weekDone === weekTasks.length
                      ? `All ${weekTasks.length} tasks done — nice week 🎉`
                      : `${weekDone} of ${weekTasks.length} done · ${weekPct}% · ~${timeLabel(weekMinutes)} left`}
                </p>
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

            {/* Up next — the one thing to do right now */}
            {upNext && (
              <div className={cn(
                "flex items-center gap-3 rounded-2xl bg-card px-4 py-3.5 ring-1 sm:px-5",
                upNext.overdue ? "ring-amber-200" : "ring-primary/20",
              )}>
                <div className="min-w-0 flex-1">
                  <p className={cn(
                    "text-[11px] font-bold uppercase tracking-wider",
                    upNext.overdue ? "text-amber-600" : "text-primary",
                  )}>
                    {upNext.overdue
                      ? `Overdue · ${upNext.day.toFormat("ccc d MMM")}`
                      : upNext.dateKey === todayISO
                        ? "Up next · today"
                        : `Up next · ${upNext.day.toFormat("ccc d MMM")}`}
                  </p>
                  <p className="mt-1 truncate text-[15px] font-semibold text-foreground">{upNext.task.title}</p>
                  <p className="mt-1 truncate text-[12.5px] text-muted-foreground">
                    {metaParts(upNext.task).join(" · ")}
                  </p>
                </div>
                <Link href={upNext.task.href ?? "/tests"}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-primary-hover">
                  Start session <ArrowRight size={13} />
                </Link>
              </div>
            )}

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
            <EmptyState onGo={() => setActiveTab("roadmap")} />
          ) : (
          /* ── KANBAN BOARD VIEW (ORIGINAL LAYOUT & STYLING) ── */
          <div className="flex flex-col gap-4 animate-[fadeIn_0.2s_ease-out]">
            {/* Week header + nav */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                {weekOfLabel && (
                  <p className="text-[13px] font-medium text-muted-foreground">{weekOfLabel}</p>
                )}
                <h2 className="mt-0.5 text-2xl font-semibold tracking-tight text-foreground">{weekLabel}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {weekTasks.length === 0
                    ? "Nothing scheduled this week"
                    : weekDone === weekTasks.length
                      ? `All ${weekTasks.length} tasks done — nice week 🎉`
                      : `${weekDone} of ${weekTasks.length} done · ${weekPct}% · ~${timeLabel(weekMinutes)} left`}
                </p>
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

            {/* Kanban Columns */}
            <DragDropContext onDragEnd={handleDragEnd}>
              <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                {days.map((day) => {
                  const dateKey = day.toISODate() as string;
                  const dayTasks = tasks[dateKey] ?? NO_TASKS;
                  const isToday = dateKey === todayISO;
                  const isWeekend = day.weekday >= 6;
                  const doneCount = dayTasks.filter((t) => t.done).length;
                  const allDone = dayTasks.length > 0 && doneCount === dayTasks.length;

                  return (
                    <div key={dateKey} className="flex flex-col gap-2">
                      {/* Day header */}
                      <div className={`flex items-center justify-between pb-2 border-b ${isToday ? "border-primary/40" : "border-border/60"}`}>
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[10px] font-bold uppercase tracking-wider ${isToday ? "text-primary" : "text-muted"}`}>
                            {day.toFormat("ccc")}
                          </span>
                          <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-black ${
                            isToday ? "bg-primary text-white shadow-[0_0_12px_rgba(46,204,113,0.35)]"
                                    : isWeekend ? "text-muted/60" : "text-foreground"
                          }`}>
                            {day.toFormat("d")}
                          </span>
                        </div>
                        {dayTasks.length > 0 && (
                          <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold tabular-nums ${allDone ? "text-primary" : "text-muted/70"}`}>
                            {allDone ? <><CheckCircle size={10} weight="fill" /> Done</> : `${doneCount}/${dayTasks.length}`}
                          </span>
                        )}
                      </div>

                      {/* Droppable zone */}
                      <Droppable droppableId={dateKey}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.droppableProps}
                            className={`flex flex-col gap-2 min-h-[200px] rounded-xl p-1.5 transition-all duration-150 ${
                              snapshot.isDraggingOver
                                ? "bg-primary/5 border-2 border-dashed border-primary/40"
                                : dayTasks.length === 0
                                ? "border-2 border-dashed border-border/50"
                                : "border-2 border-transparent"
                            }`}
                          >
                            {dayTasks.length === 0 && !snapshot.isDraggingOver && (
                              <div className="flex flex-1 items-center justify-center py-4">
                                <span className="text-[10px] font-semibold text-muted/50">
                                  {isWeekend ? "Rest day" : "No tasks"}
                                </span>
                              </div>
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
                                      className={`group relative rounded-xl border p-2.5 flex flex-col gap-2 transition-all duration-150 ${s.card} ${
                                        task.isMock ? "ring-2 ring-amber-400/70 ring-offset-1" : ""
                                      } ${isTaskDone ? "opacity-60 saturate-50" : ""} ${
                                        snapshot.isDragging
                                          ? "shadow-xl rotate-1 opacity-95 scale-[1.03] z-50 cursor-grabbing ring-2 ring-primary/20"
                                          : "shadow-sm hover:shadow-md cursor-grab"
                                      }`}
                                    >
                                      {/* Edit button — appears on hover */}
                                      <button
                                        onClick={(e) => { e.stopPropagation(); onEdit(dateKey, task); }}
                                        className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-md bg-white/70 opacity-0 group-hover:opacity-100 transition-opacity text-muted hover:text-foreground shadow-sm"
                                        title="Edit task"
                                      >
                                        <PencilSimple size={11} weight="bold" />
                                      </button>

                                      {/* Title with checkbox */}
                                      <div className="flex items-start gap-1.5 pr-5">
                                        <button
                                          onClick={(e) => { e.stopPropagation(); onToggle(dateKey, task.id); }}
                                          className="shrink-0 -mt-0.5 -ml-0.5 flex h-4 w-4 items-center justify-center transition-transform hover:scale-110 active:scale-95"
                                          title={isTaskDone ? "Mark as not done" : "Mark as done"}
                                        >
                                          {isTaskDone
                                            ? <CheckCircle size={16} weight="fill" className="text-primary" />
                                            : <Circle size={14} weight="bold" className={`${s.time} opacity-40 hover:opacity-90`} />}
                                        </button>
                                        <div className="min-w-0">
                                          <p className={`text-[11px] font-bold leading-tight ${s.title} ${isTaskDone ? "line-through decoration-1" : ""}`}>{task.title}</p>
                                          {task.reason && (
                                            <p className="mt-0.5 text-[9px] leading-snug text-muted-foreground/90 line-clamp-2">{task.reason}</p>
                                          )}
                                        </div>
                                      </div>

                                      {/* Badges */}
                                      <div className="flex flex-wrap items-center gap-1">
                                        {task.isMock && (
                                          <span className="inline-flex w-fit items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-white shadow-sm">
                                            <Target size={9} weight="fill" /> Full Mock
                                          </span>
                                        )}
                                        <span className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${s.badge}`}>{unitWord(task)}</span>
                                      </div>

                                      {/* Footer */}
                                      <div className="flex items-center justify-between mt-0.5">
                                        <div className={`flex items-center gap-1 text-[10px] font-semibold ${s.time}`}>
                                          <Clock size={10} weight="duotone" />
                                          {task.timeEstimate}
                                        </div>
                                        <Link
                                          href={task.href ?? "/tests"}
                                          onClick={e => e.stopPropagation()}
                                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold bg-white/80 transition-all hover:scale-105 active:scale-95 ${s.btn}`}
                                        >
                                          {isTaskDone ? "Redo" : "Start"}
                                        </Link>
                                      </div>
                                    </div>
                                  )}
                                </Draggable>
                              );
                            })}
                            {provided.placeholder}
                          </div>
                        )}
                      </Droppable>

                      {/* Add task button */}
                      <button
                        onClick={() => onAdd(dateKey)}
                        className="flex items-center justify-center gap-1 rounded-xl border border-dashed border-border/60 py-1.5 text-[11px] font-semibold text-muted/50 transition-all hover:border-primary/40 hover:text-primary hover:bg-primary/5 active:scale-[0.97]"
                      >
                        <Plus size={12} weight="bold" />
                        Add
                      </button>
                    </div>
                  );
                })}
              </div>
            </DragDropContext>

            {/* Legend & hints */}
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted">Legend</span>
              {(Object.entries(TASK_STYLES) as [TaskType, typeof TASK_STYLES[TaskType]][]).map(([type, s]) => (
                <div key={type} className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${s.dot}`} />
                  <span className="text-[10px] font-semibold capitalize text-muted">{type}</span>
                </div>
              ))}
              <span className="ml-auto text-[10px] text-muted/50">Drag cards to reschedule · click the pencil to edit</span>
            </div>
          </div>
          )
        ) : (
          /* ── ROADMAP & SETUP ── */
          <RoadmapSetup
            hasPlan={hasPlan}
            totalTasks={totalTasks}
            skillLoad={skillLoad}
            weakSkills={planner.weakSkills ?? []}
            targetBand={targetBand}
            daysToExam={daysToExam}
            weeks={config?.weeks ?? null}
            headline={planner.path?.headline ?? null}
            overallCurrent={planner.path?.overallCurrent ?? null}
            includeWeekends={includeWeekends}
            setIncludeWeekends={setIncludeWeekends}
            intensity={intensity}
            setIntensity={setIntensity}
            generating={generate.isPending}
            onGenerate={() => generate.mutate()}
            tasks={tasks}
          />
        )}
      </div>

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
        className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white transition-all hover:bg-primary-hover active:scale-[0.98]"
      >
        Build my plan <ArrowRight size={14} weight="bold" />
      </button>
    </div>
  );
}

// ── Roadmap & Setup — simple premium layout ──────────────────────────────────
function RoadmapSetup({
  hasPlan,
  totalTasks,
  skillLoad,
  weakSkills,
  targetBand,
  daysToExam,
  weeks,
  headline,
  overallCurrent,
  includeWeekends,
  setIncludeWeekends,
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
  daysToExam: number | null;
  weeks: number | null;
  headline: string | null;
  overallCurrent: number | null;
  includeWeekends: boolean;
  setIncludeWeekends: (v: boolean) => void;
  intensity: PlanConfig["intensity"];
  setIntensity: (v: PlanConfig["intensity"]) => void;
  generating: boolean;
  onGenerate: () => void;
  tasks: TaskMap;
}) {
  const maxLoad = Math.max(1, ...skillLoad.map((s) => s.n));
  const doneTotal = Object.values(tasks).flat().filter((t) => t.done).length;
  const donePct = totalTasks > 0 ? Math.round((doneTotal / totalTasks) * 100) : 0;
  const agendaDays = Object.keys(tasks)
    .filter((k) => (tasks[k] ?? []).length > 0)
    .sort();
  const weeksLabel = weeks != null ? `${weeks}-week` : "personalised";
  const from = overallCurrent;
  const to = targetBand;

  return (
    <div className="flex flex-col gap-4 animate-[fadeIn_0.25s_ease-out]">
      {/* Hero + controls */}
      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_12px_32px_-16px_rgba(0,0,0,0.14)] sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">Study path</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
              {to != null ? (
                <>
                  Band{" "}
                  <span className="tabular-nums text-muted-foreground">
                    {from != null ? from.toFixed(1) : "—"}
                  </span>
                  <span className="mx-1.5 text-primary/50">→</span>
                  <span className="tabular-nums text-primary">{to.toFixed(1)}</span>
                </>
              ) : (
                "Your personalised plan"
              )}
            </h2>
            <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-muted-foreground">
              {headline ??
                "Drills and Cambridge practice weighted to close your biggest skill gaps."}
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {hasPlan && totalTasks > 0 && (
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${donePct === 100 ? "bg-primary/10 text-primary ring-primary/30" : "bg-surface text-foreground ring-border"}`}>
                  <CheckCircle size={12} weight="fill" className="text-primary" />
                  {doneTotal}/{totalTasks} done · {donePct}%
                </span>
              )}
              {daysToExam != null && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-[11px] font-semibold text-foreground ring-1 ring-border">
                  <CalendarBlank size={12} weight="duotone" className="text-coral" />
                  {daysToExam === 0 ? "Exam today" : `${daysToExam} days left`}
                </span>
              )}
              {weeks != null && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-[11px] font-semibold text-foreground ring-1 ring-border">
                  {weeks} week{weeks === 1 ? "" : "s"}
                </span>
              )}
              {weakSkills.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200/70">
                  Boosting {weakSkills.map((s) => TYPE_LABELS[s]).join(" · ")}
                </span>
              )}
            </div>
          </div>

          <button
            onClick={onGenerate}
            disabled={generating}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-bold text-white shadow-[0_4px_16px_rgba(46,204,113,0.28)] transition-all hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60 lg:self-center"
          >
            {generating ? (
              "Building…"
            ) : hasPlan ? (
              <>
                <Confetti size={15} weight="fill" />
                Regenerate
              </>
            ) : (
              <>
                <Sparkle size={15} weight="fill" />
                Generate plan
              </>
            )}
          </button>
        </div>

        {/* Settings row */}
        <div className="mt-5 grid gap-3 border-t border-border/60 pt-5 sm:grid-cols-2">
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
              <Lightning size={12} weight="duotone" className="text-amber-500" />
              Intensity
            </p>
            <div className="flex gap-1 rounded-xl bg-surface p-1 ring-1 ring-border/80">
              {(["light", "standard", "intense"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setIntensity(v)}
                  className={`flex-1 rounded-lg px-2 py-2 text-center transition-all ${
                    intensity === v
                      ? "bg-white text-primary shadow-sm ring-1 ring-black/[0.04]"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  <span className="block text-[11px] font-bold">{INTENSITY_LABELS[v].label}</span>
                  <span className="block text-[9px] opacity-70">{INTENSITY_LABELS[v].sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
              <CalendarBlank size={12} weight="duotone" className="text-coral" />
              Schedule
            </p>
            <div className="flex gap-1 rounded-xl bg-surface p-1 ring-1 ring-border/80">
              <button
                onClick={() => setIncludeWeekends(false)}
                className={`flex-1 rounded-lg px-2 py-2 text-center transition-all ${
                  !includeWeekends
                    ? "bg-white text-primary shadow-sm ring-1 ring-black/[0.04]"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <span className="block text-[11px] font-bold">Weekdays</span>
                <span className="block text-[9px] opacity-70">Mon–Fri</span>
              </button>
              <button
                onClick={() => setIncludeWeekends(true)}
                className={`flex-1 rounded-lg px-2 py-2 text-center transition-all ${
                  includeWeekends
                    ? "bg-white text-primary shadow-sm ring-1 ring-black/[0.04]"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <span className="block text-[11px] font-bold">+ Weekends</span>
                <span className="block text-[9px] opacity-70">All 7 days</span>
              </button>
            </div>
            <p className="mt-2 text-[10px] text-muted-foreground">
              {hasPlan
                ? `Current path: ${weeksLabel} · ${totalTasks} tasks · ${agendaDays.length} days`
                : daysToExam != null
                  ? `Will plan through your exam (${weeksLabel}).`
                  : "Set an exam date on your profile for a custom horizon."}
            </p>
          </div>
        </div>
      </section>

      {hasPlan && (
        <>
          {/* Skill mix — compact */}
          <section className="rounded-2xl bg-white p-5 ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_24px_-14px_rgba(0,0,0,0.1)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">Skill focus</h3>
              <span className="text-[10px] font-medium text-muted-foreground">tasks scheduled</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {skillLoad.map(({ skill, n }) => (
                <div key={skill} className="flex items-center gap-3">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${TASK_STYLES[skill].dot}`} />
                  <span className="w-16 text-[12px] font-semibold capitalize text-foreground">{skill}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border/70">
                    <div
                      className={`h-full rounded-full ${TASK_STYLES[skill].bar} transition-all duration-500`}
                      style={{ width: `${(n / maxLoad) * 100}%` }}
                    />
                  </div>
                  <span className="w-6 text-right font-mono text-[11px] tabular-nums text-muted-foreground">{n}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Agenda — clean list */}
          <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_24px_-14px_rgba(0,0,0,0.1)]">
            <div className="flex items-center justify-between border-b border-border/50 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-foreground">Agenda</h3>
                <p className="text-[10px] text-muted-foreground">{agendaDays.length} study days</p>
              </div>
              <span className="text-[10px] font-medium text-muted-foreground">
                Reschedule in Week View
              </span>
            </div>
            <div className="max-h-[min(480px,55vh)] divide-y divide-border/40 overflow-y-auto">
              {agendaDays.map((k) => {
                const d = DateTime.fromISO(k);
                const dayTasks = tasks[k] ?? [];
                return (
                  <div key={k} className="flex items-start gap-3 px-5 py-3">
                    <div className="w-10 shrink-0 pt-0.5 text-center">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-muted">{d.toFormat("ccc")}</p>
                      <p className="text-sm font-bold tabular-nums text-foreground">{d.toFormat("d")}</p>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                      {dayTasks.map((t) => {
                        const s = TASK_STYLES[t.type] ?? TASK_STYLES.reading;
                        return (
                          <Link
                            key={t.id}
                            href={t.href || "/tests"}
                            title={t.reason ?? t.title}
                            className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-transform hover:scale-[1.02] ${s.card} ${s.title} ${t.done ? "opacity-55 saturate-50" : ""}`}
                          >
                            {t.done ? (
                              <CheckCircle size={11} weight="fill" className="shrink-0 text-primary" />
                            ) : t.isMock ? (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-1.5 py-px text-[8px] font-black uppercase leading-none tracking-wide text-white">
                                <Target size={8} weight="fill" /> Mock
                              </span>
                            ) : (
                              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.dot}`} />
                            )}
                            <span className={`truncate ${t.done ? "line-through decoration-1" : ""}`}>{t.title}</span>
                            <span className={`shrink-0 opacity-60 ${s.time}`}>{t.timeEstimate}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
