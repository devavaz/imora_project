"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { DateTime } from "luxon";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import {
  CaretLeft, CaretRight, Clock, SquaresFour, Circle,
  Plus, X, PencilSimple, Trash, Check, Sparkle, Target, CalendarBlank,
  Lightning, ArrowRight, Confetti,
} from "@phosphor-icons/react";
import Link from "next/link";
import { toast } from "@/lib/toast";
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

function unitWord(t: PlanTask): string {
  if (t.unit === "words") return `${t.count ?? 0} words`;
  if (t.unit === "tasks") return `${t.count ?? 1} task${(t.count ?? 1) !== 1 ? "s" : ""}`;
  return `${t.count ?? 0} questions`;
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

// ── Data hooks ────────────────────────────────────────────────────────────────
interface PlannerData {
  config: PlanConfig | null;
  tasks: TaskMap;
  weakSkills: Skill[];
  profile: { targetBand: number | null; examDate: string | null };
}

function emptyPlanner(): PlannerData {
  return {
    config: null,
    tasks: {},
    weakSkills: [],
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

  const [activeTab, setActiveTab] = useState<"week" | "roadmap">("week");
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
      toast.success(`Your plan is ready — ${n} tasks lined up. Let's go! 🚀`);
    },
    onError: () => toast.error("Couldn't build your plan. Try again."),
  });

  // ── CRUD ───────────────────────────────────────────────────────────────────
  const handleDragEnd = (r: DropResult) => {
    const { source: src, destination: dst } = r;
    if (!dst || (src.droppableId === dst.droppableId && src.index === dst.index)) return;
    const srcList = Array.from(tasks[src.droppableId] ?? []);
    const dstList = src.droppableId === dst.droppableId ? srcList : Array.from(tasks[dst.droppableId] ?? []);
    const [moved] = srcList.splice(src.index, 1);
    dstList.splice(dst.index, 0, moved);
    commit({ ...tasks, [src.droppableId]: srcList, [dst.droppableId]: dstList });
  };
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

  // ── Derived ────────────────────────────────────────────────────────────────
  const days = Array.from({ length: 7 }, (_, i) => weekStart.plus({ days: i }));
  const todayISO = today.toISODate() as string;
  const weekLabel = (() => {
    const s = days[0], e = days[6];
    return s.month === e.month ? `${s.toFormat("MMM d")} – ${e.toFormat("d, yyyy")}` : `${s.toFormat("MMM d")} – ${e.toFormat("MMM d, yyyy")}`;
  })();
  const hasPlan = Object.values(tasks).some((t) => t.length > 0);
  const totalTasks = Object.values(tasks).reduce((a, t) => a + t.length, 0);
  const skillLoad = SKILL_ORDER.map((s) => ({ skill: s, n: Object.values(tasks).flat().filter((t) => t.type === s).length }));
  // Optional-chain profile: home may seed a partial ["planner"] cache without it.
  const examDate = planner.profile?.examDate ?? config?.examDate ?? null;
  const targetBand = planner.profile?.targetBand ?? config?.targetBand ?? null;
  const daysToExam = examDate ? Math.max(0, Math.ceil((new Date(examDate).getTime() - today.toMillis()) / 86_400_000)) : null;

  if (isLoading) {
    return (
      <div className="w-full">
        <div className="h-10 rounded-2xl skeleton mb-4 w-72" />
        <div className="grid grid-cols-7 gap-2">{Array.from({ length: 7 }).map((_, i) => <div key={i} className="h-56 rounded-2xl skeleton" />)}</div>
      </div>
    );
  }

  return (
    <>
      <div className="w-full flex flex-col gap-5 select-none">
        {/* ── HEADER ── */}
        <div>
          <div className="mb-1 flex items-center gap-2 text-violet-500">
            <CalendarBlank size={15} weight="duotone" />
            <span className="text-[10px] font-semibold uppercase tracking-widest">Study Planner</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Your IELTS plan</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">A personalised 2-week roadmap — built around your target band and weak skills.</p>
        </div>

        {/* ── TAB BAR + WEEK NAV ── */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface p-1">
            {(["week", "roadmap"] as const).map((t) => (
              <button key={t} onClick={() => setActiveTab(t)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${activeTab === t ? "bg-white text-primary shadow-sm" : "text-muted hover:text-foreground"}`}>
                {t === "week" ? <SquaresFour size={13} weight="fill" className={activeTab === t ? "text-primary" : "text-muted-foreground/60"} /> : <Sparkle size={13} weight="fill" className={activeTab === t ? "text-primary" : "text-muted-foreground/60"} />}
                <span>{t === "week" ? "Week View" : "Roadmap & Setup"}</span>
              </button>
            ))}
          </div>
          {activeTab === "week" && (
            <div className="flex items-center gap-2">
              <button onClick={() => setWeekStart(p => p.minus({ days: 7 }))} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-white text-muted shadow-sm transition-all hover:bg-surface hover:text-foreground"><CaretLeft size={14} weight="bold" /></button>
              <span className="min-w-[9.5rem] text-center text-xs font-bold text-foreground">{weekLabel}</span>
              <button onClick={() => setWeekStart(p => p.plus({ days: 7 }))} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-white text-muted shadow-sm transition-all hover:bg-surface hover:text-foreground"><CaretRight size={14} weight="bold" /></button>
              <button onClick={() => setWeekStart(DateTime.now().startOf("week"))} className="h-8 rounded-lg border border-border bg-white px-3 text-xs font-bold text-muted shadow-sm transition-all hover:bg-surface hover:text-foreground">Today</button>
            </div>
          )}
        </div>

        {/* ── WEEK VIEW ── */}
        {activeTab === "week" ? (
          !hasPlan ? (
            <EmptyState onGo={() => setActiveTab("roadmap")} />
          ) : (
          <div className="flex flex-col gap-5 animate-[fadeIn_0.2s_ease-out]">
            <DragDropContext onDragEnd={handleDragEnd}>
              <div className="grid grid-cols-7 gap-2.5 max-md:grid-cols-1">
                {days.map((day) => {
                  const dateKey = day.toISODate() as string;
                  const dayTasks = tasks[dateKey] ?? [];
                  const isToday = dateKey === todayISO;
                  const isWeekend = day.weekday >= 6;
                  return (
                    <div key={dateKey} className="flex flex-col gap-2">
                      <div className={`flex flex-col items-center gap-0.5 pb-2 border-b max-md:flex-row max-md:gap-2 ${isToday ? "border-primary/40" : "border-border/60"}`}>
                        <span className={`text-[10px] font-bold uppercase tracking-wider ${isToday ? "text-primary" : "text-muted"}`}>{day.toFormat("ccc")}</span>
                        <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-black ${isToday ? "bg-primary text-white shadow-[0_0_12px_rgba(46,204,113,0.35)]" : isWeekend ? "text-muted/60" : "text-foreground"}`}>{day.toFormat("d")}</span>
                      </div>
                      <Droppable droppableId={dateKey}>
                        {(provided, snapshot) => (
                          <div ref={provided.innerRef} {...provided.droppableProps}
                            className={`flex flex-col gap-2 min-h-[200px] rounded-xl p-1.5 transition-all duration-150 ${snapshot.isDraggingOver ? "bg-primary/5 border-2 border-dashed border-primary/40" : dayTasks.length === 0 ? "border-2 border-dashed border-border/50" : "border-2 border-transparent"}`}>
                            {dayTasks.length === 0 && !snapshot.isDraggingOver && (
                              <div className="flex flex-1 items-center justify-center py-4"><span className="text-[10px] font-semibold text-muted/50">{isWeekend ? "Rest day" : "No tasks"}</span></div>
                            )}
                            {dayTasks.map((task, index) => {
                              const s = TASK_STYLES[task.type] ?? TASK_STYLES.reading;
                              return (
                                <Draggable key={task.id} draggableId={task.id} index={index}>
                                  {(provided, snapshot) => (
                                    <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps} style={provided.draggableProps.style}
                                      className={`group relative rounded-xl border p-2.5 flex flex-col gap-2 transition-all duration-150 ${s.card} ${snapshot.isDragging ? "shadow-xl rotate-1 opacity-95 scale-[1.03] z-50 cursor-grabbing ring-2 ring-primary/20" : "shadow-sm hover:shadow-md cursor-grab"}`}>
                                      <button onClick={(e) => { e.stopPropagation(); setModal({ mode: "edit", dateKey, task }); }}
                                        className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-md bg-white/70 opacity-0 group-hover:opacity-100 transition-opacity text-muted hover:text-foreground shadow-sm" title="Edit task"><PencilSimple size={11} weight="bold" /></button>
                                      <div className="flex items-start gap-1.5 pr-5">
                                        <Circle size={7} weight="fill" className={`${s.time} shrink-0 mt-1.5`} />
                                        <p className={`text-[11px] font-bold leading-tight ${s.title}`}>{task.title}</p>
                                      </div>
                                      <span className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${s.badge}`}>{unitWord(task)}</span>
                                      <div className="flex items-center justify-between mt-0.5">
                                        <div className={`flex items-center gap-1 text-[10px] font-semibold ${s.time}`}><Clock size={10} weight="duotone" />{task.timeEstimate}</div>
                                        <Link href={task.href ?? "/tests"} onClick={e => e.stopPropagation()} className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold bg-white/80 transition-all hover:scale-105 active:scale-95 ${s.btn}`}>Start</Link>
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
                      <button onClick={() => setModal({ mode: "add", dateKey })}
                        className="flex items-center justify-center gap-1 rounded-xl border border-dashed border-border/60 py-1.5 text-[11px] font-semibold text-muted/50 transition-all hover:border-primary/40 hover:text-primary hover:bg-primary/5 active:scale-[0.97]"><Plus size={12} weight="bold" />Add</button>
                    </div>
                  );
                })}
              </div>
            </DragDropContext>
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted">Legend</span>
              {SKILL_ORDER.map((type) => (
                <div key={type} className="flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${TASK_STYLES[type].dot}`} /><span className="text-[10px] font-semibold capitalize text-muted">{type}</span></div>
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
    <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Sparkle size={22} weight="fill" /></div>
      <p className="mt-3 text-sm font-bold text-foreground">No plan yet</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Build a personalised 2-week study plan in a couple of taps.</p>
      <button onClick={onGo} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white transition-all hover:bg-primary-hover hover:scale-[1.02] active:scale-95">
        Build my plan <ArrowRight size={14} weight="bold" />
      </button>
    </div>
  );
}

// ── Roadmap & Setup tab ──────────────────────────────────────────────────────
function RoadmapSetup({
  hasPlan, totalTasks, skillLoad, weakSkills, targetBand, daysToExam,
  includeWeekends, setIncludeWeekends, intensity, setIntensity, generating, onGenerate, tasks,
}: {
  hasPlan: boolean;
  totalTasks: number;
  skillLoad: { skill: Skill; n: number }[];
  weakSkills: Skill[];
  targetBand: number | null;
  daysToExam: number | null;
  includeWeekends: boolean;
  setIncludeWeekends: (v: boolean) => void;
  intensity: PlanConfig["intensity"];
  setIntensity: (v: PlanConfig["intensity"]) => void;
  generating: boolean;
  onGenerate: () => void;
  tasks: TaskMap;
}) {
  const maxLoad = Math.max(1, ...skillLoad.map((s) => s.n));
  const agendaDays = Object.keys(tasks).filter((k) => (tasks[k] ?? []).length > 0).sort();

  return (
    <div className="flex flex-col gap-6 animate-[fadeIn_0.3s_ease-out]">
      {/* Setup / hero */}
      <div className="rounded-2xl border border-primary/20 bg-emerald-50/30 p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl space-y-1">
            <h2 className="flex items-center gap-2 text-sm font-black text-foreground"><Sparkle size={18} weight="fill" className="text-primary" />Personalised 2-week roadmap</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              We&apos;ll pack your calendar with drills, Cambridge tests and a final mock —
              weighted toward your weaker skills. {hasPlan ? "Tweak the settings and regenerate any time." : "Set it up below."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-[11px] font-bold text-foreground"><Target size={13} weight="duotone" className="text-primary" />Target {targetBand != null ? `Band ${targetBand.toFixed(1)}` : "— set on profile"}</span>
            {daysToExam != null && <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-[11px] font-bold text-foreground"><CalendarBlank size={13} weight="duotone" className="text-coral" />{daysToExam} days to exam</span>}
          </div>
        </div>

        {/* Controls */}
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {/* Intensity */}
          <div className="rounded-xl border border-border bg-white p-3">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted"><Lightning size={12} weight="duotone" className="text-amber-500" />Daily intensity</p>
            <div className="flex gap-1.5">
              {(["light","standard","intense"] as const).map((v) => (
                <button key={v} onClick={() => setIntensity(v)}
                  className={`flex-1 rounded-lg border px-2 py-2 text-center transition-all ${intensity === v ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-surface text-muted hover:text-foreground"}`}>
                  <span className="block text-[11px] font-bold">{INTENSITY_LABELS[v].label}</span>
                  <span className="block text-[9px] opacity-70">{INTENSITY_LABELS[v].sub}</span>
                </button>
              ))}
            </div>
          </div>
          {/* Weekend question */}
          <div className="rounded-xl border border-border bg-white p-3">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">Study on weekends too?</p>
            <div className="flex gap-1.5">
              <button onClick={() => setIncludeWeekends(false)} className={`flex-1 rounded-lg border px-2 py-2 text-[11px] font-bold transition-all ${!includeWeekends ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-surface text-muted hover:text-foreground"}`}>Weekdays only</button>
              <button onClick={() => setIncludeWeekends(true)} className={`flex-1 rounded-lg border px-2 py-2 text-[11px] font-bold transition-all ${includeWeekends ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-surface text-muted hover:text-foreground"}`}>Include weekends</button>
            </div>
            <p className="mt-2 text-[10px] text-muted-foreground">{includeWeekends ? "All 14 days will be scheduled." : "Saturdays & Sundays kept free."}</p>
          </div>
          {/* Generate */}
          <div className="flex flex-col justify-center rounded-xl border border-primary/20 bg-primary/5 p-3">
            <button onClick={onGenerate} disabled={generating}
              className="flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-xs font-bold text-white shadow-sm transition-all hover:bg-primary-hover hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60">
              {generating ? "Building…" : <>{hasPlan ? <><Confetti size={15} weight="fill" />Regenerate plan</> : <><Sparkle size={15} weight="fill" />Generate my plan</>}</>}
            </button>
            <p className="mt-2 text-center text-[10px] text-muted-foreground">{hasPlan ? "Overwrites the current 2 weeks." : "Fills the next 2 weeks."}</p>
          </div>
        </div>
      </div>

      {hasPlan && (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-3 text-center"><p className="text-xl font-bold tabular-nums text-foreground">{totalTasks}</p><p className="text-[10px] text-muted-foreground">tasks scheduled</p></div>
            <div className="rounded-xl border border-border bg-card p-3 text-center"><p className="text-xl font-bold tabular-nums text-foreground">{agendaDays.length}</p><p className="text-[10px] text-muted-foreground">study days</p></div>
            <div className="rounded-xl border border-border bg-card p-3 text-center"><p className="text-xl font-bold tabular-nums text-foreground">{targetBand != null ? targetBand.toFixed(1) : "—"}</p><p className="text-[10px] text-muted-foreground">target band</p></div>
            <div className="rounded-xl border border-border bg-card p-3 text-center"><p className="text-xl font-bold tabular-nums text-foreground">{daysToExam ?? "—"}</p><p className="text-[10px] text-muted-foreground">days to exam</p></div>
          </div>

          {/* Skill load + weak-skill callout */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">Focus this fortnight</h3>
              {weakSkills.length > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">Boosting: {weakSkills.map((s) => TYPE_LABELS[s]).join(" · ")}</span>}
            </div>
            <div className="space-y-2.5">
              {skillLoad.map(({ skill, n }) => (
                <div key={skill} className="flex items-center gap-3">
                  <span className="w-16 text-[11px] font-bold capitalize text-foreground">{skill}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary"><div className={`h-full rounded-full ${TASK_STYLES[skill].bar}`} style={{ width: `${(n / maxLoad) * 100}%` }} /></div>
                  <span className="w-8 text-right font-mono text-[11px] text-muted-foreground">{n}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Agenda */}
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="border-b border-border/50 px-5 py-3"><span className="text-sm font-bold text-foreground">2-week agenda</span></div>
            <div className="divide-y divide-border/50">
              {agendaDays.map((k) => {
                const d = DateTime.fromISO(k);
                return (
                  <div key={k} className="flex items-start gap-3 px-5 py-3">
                    <div className="w-12 shrink-0 text-center">
                      <p className="text-[10px] font-bold uppercase text-muted">{d.toFormat("ccc")}</p>
                      <p className="text-sm font-black text-foreground">{d.toFormat("d")}</p>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                      {(tasks[k] ?? []).map((t) => {
                        const s = TASK_STYLES[t.type] ?? TASK_STYLES.reading;
                        return (
                        <Link key={t.id} href={t.href || "/tests"} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-transform hover:scale-105 ${s.card} ${s.title}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />{t.title}
                        </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
