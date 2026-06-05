"use client";

import { useState, useEffect, useRef } from "react";
import { DateTime } from "luxon";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import {
  CaretLeft, CaretRight, Clock, SquaresFour, Circle,
  Plus, X, PencilSimple, Trash, Check,
} from "@phosphor-icons/react";
import Link from "next/link";

// ── Types ─────────────────────────────────────────────────────────────────────
export type TaskType = "reading" | "math" | "writing" | "vocab";

export interface StudyTask {
  id: string;
  title: string;
  type: TaskType;
  questionsCount?: number;
  wordsCount?: number;
  timeEstimate: string;
  href?: string;
}

// ── Colour palette ────────────────────────────────────────────────────────────
const TASK_STYLES: Record<TaskType, { card: string; title: string; badge: string; time: string; btn: string; dot: string }> = {
  math:    { card: "bg-blue-50 border-blue-200/70",     title: "text-blue-800",    badge: "bg-blue-100 text-blue-700",    time: "text-blue-500",   btn: "border-blue-400 text-blue-600 hover:bg-blue-100",    dot: "bg-blue-400" },
  reading: { card: "bg-indigo-50 border-indigo-200/70", title: "text-indigo-800",  badge: "bg-indigo-100 text-indigo-700",time: "text-indigo-500", btn: "border-indigo-400 text-indigo-600 hover:bg-indigo-100",dot: "bg-indigo-400" },
  writing: { card: "bg-rose-50 border-rose-200/70",     title: "text-rose-800",    badge: "bg-rose-100 text-rose-700",    time: "text-rose-500",   btn: "border-rose-400 text-rose-600 hover:bg-rose-100",    dot: "bg-rose-400" },
  vocab:   { card: "bg-amber-50 border-amber-200/70",   title: "text-amber-800",   badge: "bg-amber-100 text-amber-700",  time: "text-amber-500",  btn: "border-amber-400 text-amber-600 hover:bg-amber-100",  dot: "bg-amber-400" },
};

const TYPE_LABELS: Record<TaskType, string> = {
  math: "Math", reading: "Reading", writing: "Writing", vocab: "Vocab",
};

// ── Mock data ─────────────────────────────────────────────────────────────────
const buildInitialData = (): Record<string, StudyTask[]> => ({
  "2026-03-29": [
    { id: "t1",  title: "Inferences",                       type: "reading", questionsCount: 12, timeEstimate: "20m", href: "/practice/questions" },
    { id: "t2",  title: "Vocab",                            type: "vocab",   wordsCount: 20,     timeEstimate: "15m", href: "/practice/vocab" },
  ],
  "2026-03-30": [
    { id: "t3",  title: "Linear equations in one variable", type: "math",    questionsCount: 12, timeEstimate: "20m", href: "/practice/questions" },
  ],
  "2026-03-31": [
    { id: "t4",  title: "Inferences",                       type: "reading", questionsCount: 8,  timeEstimate: "20m", href: "/practice/questions" },
    { id: "t5",  title: "Linear equations in one variable", type: "math",    questionsCount: 8,  timeEstimate: "20m", href: "/practice/questions" },
    { id: "t6",  title: "Vocab",                            type: "vocab",   wordsCount: 20,     timeEstimate: "15m", href: "/practice/vocab" },
  ],
  "2026-04-01": [
    { id: "t7",  title: "Linear functions",                 type: "math",    questionsCount: 12, timeEstimate: "20m", href: "/practice/questions" },
    { id: "t8",  title: "Central Ideas and Details",        type: "reading", questionsCount: 12, timeEstimate: "20m", href: "/practice/questions" },
    { id: "t9",  title: "Vocab",                            type: "vocab",   wordsCount: 20,     timeEstimate: "15m", href: "/practice/vocab" },
  ],
  "2026-04-02": [
    { id: "t10", title: "Central Ideas and Details",        type: "reading", questionsCount: 8,  timeEstimate: "20m", href: "/practice/questions" },
    { id: "t11", title: "Linear functions",                 type: "math",    questionsCount: 8,  timeEstimate: "20m", href: "/practice/questions" },
    { id: "t12", title: "Vocab",                            type: "vocab",   wordsCount: 20,     timeEstimate: "15m", href: "/practice/vocab" },
  ],
  "2026-04-03": [
    { id: "t13", title: "Linear equations in two variables",type: "math",    questionsCount: 12, timeEstimate: "20m", href: "/practice/questions" },
    { id: "t14", title: "Command of Evidence",              type: "reading", questionsCount: 12, timeEstimate: "20m", href: "/practice/questions" },
    { id: "t15", title: "Vocab",                            type: "vocab",   wordsCount: 20,     timeEstimate: "15m", href: "/practice/vocab" },
  ],
  "2026-04-04": [],
});

// ── Task Modal (add / edit) ───────────────────────────────────────────────────
function TaskModal({
  initial,
  onSave,
  onDelete,
  onClose,
}: {
  initial?: StudyTask;
  onSave: (t: Omit<StudyTask, "id">) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const isEdit = !!initial;
  const [title, setTitle]   = useState(initial?.title ?? "");
  const [type, setType]     = useState<TaskType>(initial?.type ?? "math");
  const [time, setTime]     = useState(initial?.timeEstimate ?? "20m");
  const [count, setCount]   = useState<number>(
    initial?.questionsCount ?? initial?.wordsCount ?? 10
  );
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => { titleRef.current?.focus(); }, []);

  const handleSave = () => {
    if (!title.trim()) return;
    const payload: Omit<StudyTask, "id"> = {
      title: title.trim(),
      type,
      timeEstimate: time,
      href: type === "vocab" ? "/practice/vocab" : "/practice/questions",
      ...(type === "vocab" ? { wordsCount: count } : { questionsCount: count }),
    };
    onSave(payload);
  };

  const s = TASK_STYLES[type];

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/30 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative w-full max-w-sm mx-4 rounded-2xl border border-border bg-white shadow-[0_20px_60px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <div className={`w-2.5 h-2.5 rounded-full ${s.dot}`} />
            <span className="text-sm font-bold text-foreground">
              {isEdit ? "Edit Task" : "Add Task"}
            </span>
          </div>
          <button onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-foreground transition-colors">
            <X size={15} weight="bold" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Title */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted">Title</label>
            <input
              ref={titleRef}
              value={title}
              onChange={e => setTitle(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") handleSave(); if (e.key === "Escape") onClose(); }}
              placeholder="e.g. Linear Functions"
              className="w-full rounded-xl border border-border bg-surface/50 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/50 outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10 transition-all"
            />
          </div>

          {/* Type */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted">Type</label>
            <div className="grid grid-cols-4 gap-1.5">
              {(Object.entries(TYPE_LABELS) as [TaskType, string][]).map(([t, label]) => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={`rounded-xl border py-2 text-[11px] font-bold transition-all hover:scale-[1.03] active:scale-[0.97] ${
                    type === t
                      ? `${TASK_STYLES[t].card} ${TASK_STYLES[t].title} border-current` 
                      : "border-border bg-surface text-muted hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Count + Time row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted">
                {type === "vocab" ? "Words" : "Questions"}
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={count}
                onChange={e => setCount(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-surface/50 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10 transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted">Time</label>
              <select
                value={time}
                onChange={e => setTime(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface/50 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10 transition-all appearance-none cursor-pointer"
              >
                {["10m","15m","20m","25m","30m","45m","1h"].map(v => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className={`flex items-center ${isEdit ? "justify-between" : "justify-end"} border-t border-border px-5 py-4 gap-3`}>
          {isEdit && onDelete && (
            <button
              onClick={onDelete}
              className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-500 transition-all hover:bg-red-100 hover:border-red-300 active:scale-[0.97]"
            >
              <Trash size={13} weight="bold" />
              Delete
            </button>
          )}
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2 text-xs font-bold text-muted hover:bg-surface transition-all"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!title.trim()}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_16px_rgba(46,204,113,0.3)] active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Check size={13} weight="bold" />
              {isEdit ? "Save" : "Add Task"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── localStorage helpers (zero-cost persistence) ─────────────────────────────
const STORAGE_KEY = "study-planner-tasks";
const WEEK_KEY    = "study-planner-week";

function loadTasks(): Record<string, StudyTask[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return buildInitialData();
}

function saveTasks(tasks: Record<string, StudyTask[]>) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); } catch {}
}

function loadWeekStart(): DateTime {
  try {
    const raw = localStorage.getItem(WEEK_KEY);
    if (raw) return DateTime.fromISO(raw);
  } catch {}
  // Default: start of current week (Sunday)
  const now = DateTime.now();
  return now.startOf("week").minus({ days: 1 }); // luxon weeks start Mon, shift to Sun
}

function saveWeekStart(dt: DateTime) {
  try { localStorage.setItem(WEEK_KEY, dt.toISODate()!); } catch {}
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function CalendarPlanner() {
  const [isMounted, setIsMounted] = useState(false);
  const [tasks, setTasks]         = useState<Record<string, StudyTask[]>>(() => loadTasks());
  const [weekStart, setWeekStart] = useState<DateTime>(() => loadWeekStart());

  useEffect(() => { setIsMounted(true); }, []);

  // Modal state
  const [modal, setModal] = useState<
    | null
    | { mode: "add"; dateKey: string }
    | { mode: "edit"; dateKey: string; task: StudyTask }
  >(null);

  // ── Persist tasks to localStorage whenever they change ─────────────────────
  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  // ── Persist week position ──────────────────────────────────────────────────
  useEffect(() => {
    saveWeekStart(weekStart);
  }, [weekStart]);

  // ── Wrapped setWeekStart so we don't need to import saveWeekStart elsewhere ─
  const changeWeek = (dir: -1 | 1) => setWeekStart(prev => prev.plus({ days: dir * 7 }));
  const goToday = () => {
    const now = DateTime.now();
    setWeekStart(now.startOf("week").minus({ days: 1 }));
  };

  // ── DnD ────────────────────────────────────────────────────────────────────
  const handleDragEnd = (result: DropResult) => {
    const { source: src, destination: dst } = result;
    if (!dst) return;
    if (src.droppableId === dst.droppableId && src.index === dst.index) return;

    const srcList = Array.from(tasks[src.droppableId] ?? []);
    const dstList = src.droppableId === dst.droppableId ? srcList : Array.from(tasks[dst.droppableId] ?? []);
    const [moved] = srcList.splice(src.index, 1);
    dstList.splice(dst.index, 0, moved);

    setTasks(prev => ({ ...prev, [src.droppableId]: srcList, [dst.droppableId]: dstList }));
  };

  // ── CRUD helpers (all writes go to state → useEffect persists to localStorage)
  const handleAddTask = (dateKey: string, payload: Omit<StudyTask, "id">) => {
    const newTask: StudyTask = { ...payload, id: `task-${Date.now()}` };
    setTasks(prev => ({ ...prev, [dateKey]: [...(prev[dateKey] ?? []), newTask] }));
    setModal(null);
  };

  const handleEditTask = (dateKey: string, taskId: string, payload: Omit<StudyTask, "id">) => {
    setTasks(prev => ({
      ...prev,
      [dateKey]: (prev[dateKey] ?? []).map(t => t.id === taskId ? { ...payload, id: taskId } : t),
    }));
    setModal(null);
  };

  const handleDeleteTask = (dateKey: string, taskId: string) => {
    setTasks(prev => ({ ...prev, [dateKey]: (prev[dateKey] ?? []).filter(t => t.id !== taskId) }));
    setModal(null);
  };

  // ── Week helpers ───────────────────────────────────────────────────────────
  const days     = Array.from({ length: 7 }, (_, i) => weekStart.plus({ days: i }));
  const todayISO = DateTime.now().toISODate() as string;

  const weekLabel = (() => {
    const s = days[0], e = days[6];
    return s.month === e.month
      ? `${s.toFormat("MMM d")} – ${e.toFormat("d, yyyy")}`
      : `${s.toFormat("MMM d")} – ${e.toFormat("MMM d, yyyy")}`;
  })();

  if (!isMounted) {
    return (
      <div className="w-full animate-pulse">
        <div className="h-10 rounded-2xl bg-surface mb-4 w-72" />
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, i) => <div key={i} className="h-56 rounded-2xl bg-surface" />)}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="w-full flex flex-col gap-5 select-none">

        {/* ── HEADER ─────────────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Week pill */}
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5">
            <SquaresFour size={13} weight="fill" className="text-primary" />
            <span className="text-xs font-bold text-foreground">Week View</span>
          </div>

          {/* Navigation */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => changeWeek(-1)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-white text-muted shadow-sm transition-all hover:bg-surface hover:text-foreground"
            >
              <CaretLeft size={14} weight="bold" />
            </button>
            <span className="min-w-[9.5rem] text-center text-xs font-bold text-foreground">
              {weekLabel}
            </span>
            <button
              onClick={() => changeWeek(1)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-white text-muted shadow-sm transition-all hover:bg-surface hover:text-foreground"
            >
              <CaretRight size={14} weight="bold" />
            </button>
            <button
              onClick={goToday}
              className="h-8 rounded-lg border border-border bg-white px-3 text-xs font-bold text-muted shadow-sm transition-all hover:bg-surface hover:text-foreground"
            >
              Today
            </button>
          </div>
        </div>

        {/* ── CALENDAR GRID ──────────────────────────────────────────────── */}
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="grid grid-cols-7 gap-2.5">
            {days.map((day) => {
              const dateKey  = day.toISODate() as string;
              const dayTasks = tasks[dateKey] ?? [];
              const isToday  = dateKey === todayISO;
              const isWeekend = day.weekday >= 6;

              return (
                <div key={dateKey} className="flex flex-col gap-2">

                  {/* Day header */}
                  <div className={`flex flex-col items-center gap-0.5 pb-2 border-b ${isToday ? "border-primary/40" : "border-border/60"}`}>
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
                          const s = TASK_STYLES[task.type];
                          return (
                            <Draggable key={task.id} draggableId={task.id} index={index}>
                              {(provided, snapshot) => (
                                <div
                                  ref={provided.innerRef}
                                  {...provided.draggableProps}
                                  {...provided.dragHandleProps}
                                  style={provided.draggableProps.style}
                                  className={`group relative rounded-xl border p-2.5 flex flex-col gap-2 transition-all duration-150 ${s.card} ${
                                    snapshot.isDragging
                                      ? "shadow-xl rotate-1 opacity-95 scale-[1.03] z-50 cursor-grabbing ring-2 ring-primary/20"
                                      : "shadow-sm hover:shadow-md cursor-grab"
                                  }`}
                                >
                                  {/* Edit button — appears on hover */}
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setModal({ mode: "edit", dateKey, task }); }}
                                    className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-md bg-white/70 opacity-0 group-hover:opacity-100 transition-opacity text-muted hover:text-foreground shadow-sm"
                                    title="Edit task"
                                  >
                                    <PencilSimple size={11} weight="bold" />
                                  </button>

                                  {/* Title */}
                                  <div className="flex items-start gap-1.5 pr-5">
                                    <Circle size={7} weight="fill" className={`${s.time} shrink-0 mt-1.5`} />
                                    <p className={`text-[11px] font-bold leading-tight ${s.title}`}>{task.title}</p>
                                  </div>

                                  {/* Count badge */}
                                  <span className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${s.badge}`}>
                                    {task.questionsCount ? `${task.questionsCount}q` : task.wordsCount ? `${task.wordsCount} words` : ""}
                                  </span>

                                  {/* Footer */}
                                  <div className="flex items-center justify-between mt-0.5">
                                    <div className={`flex items-center gap-1 text-[10px] font-semibold ${s.time}`}>
                                      <Clock size={10} weight="duotone" />
                                      {task.timeEstimate}
                                    </div>
                                    <Link
                                      href={task.href ?? "/practice/questions"}
                                      onClick={e => e.stopPropagation()}
                                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold bg-white/80 transition-all hover:scale-105 active:scale-95 ${s.btn}`}
                                    >
                                      Start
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
                    onClick={() => setModal({ mode: "add", dateKey })}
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

        {/* ── LEGEND ─────────────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border/60">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted">Legend</span>
          {(Object.entries(TASK_STYLES) as [TaskType, typeof TASK_STYLES[TaskType]][]).map(([type, s]) => (
            <div key={type} className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${s.dot}`} />
              <span className="text-[10px] font-semibold capitalize text-muted">{type}</span>
            </div>
          ))}
          <span className="ml-auto text-[10px] text-muted/50">Drag cards to reschedule · click pencil to edit</span>
        </div>
      </div>

      {/* ── MODAL ──────────────────────────────────────────────────────────── */}
      {modal?.mode === "add" && (
        <TaskModal
          onSave={(payload) => handleAddTask(modal.dateKey, payload)}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.mode === "edit" && (
        <TaskModal
          initial={modal.task}
          onSave={(payload) => handleEditTask(modal.dateKey, modal.task.id, payload)}
          onDelete={() => handleDeleteTask(modal.dateKey, modal.task.id)}
          onClose={() => setModal(null)}
        />
      )}
    </>
  );
}
