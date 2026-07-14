"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { Dialog } from "@base-ui/react/dialog";
import { toast } from "@/lib/toast";
import {
  AlertTriangle,
  ChevronLeft,
  Clock,
  GripVertical,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Settings,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { useTestsHubHref } from "@/lib/tests-hub";
import { recordPracticeSession } from "@/lib/activity/record";
import { markTestDone } from "@/lib/completed-tests";
import type { GradeResult } from "@/lib/grade";
import type { GradeStatus } from "@/hooks/useGrade";
import type { CambridgeTest, WritingTask } from "@/data/cambridge/types";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { slotId } from "@/data/cambridge/asset-slots";
import { AdminImageSlot } from "@/components/AdminImageSlot";
import type { TipTapEditorHandle } from "./tiptap-editor";

// TipTap + GradePanel are heavy — only needed once the user opens rich text / results.
const TipTapEditor = dynamic(
  () => import("./tiptap-editor").then((m) => m.TipTapEditor),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 w-full min-h-[200px] animate-pulse rounded-md bg-muted/30" />
    ),
  },
);
const GradePanel = dynamic(() => import("@/components/GradePanel"), {
  ssr: false,
});

type EditorMode = "plain" | "rich";
const EDITOR_MODE_STORAGE_KEY = "ielts:writing:editor-mode";

function subscribeEditorMode(notify: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === EDITOR_MODE_STORAGE_KEY) notify();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
function readEditorMode(): EditorMode {
  if (typeof window === "undefined") return "plain";
  const v = window.localStorage.getItem(EDITOR_MODE_STORAGE_KEY);
  return v === "rich" ? "rich" : "plain";
}
function useEditorMode(): [EditorMode, (mode: EditorMode) => void] {
  const mode = useSyncExternalStore(
    subscribeEditorMode,
    readEditorMode,
    () => "plain" as const,
  );
  const setMode = useCallback((next: EditorMode) => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(EDITOR_MODE_STORAGE_KEY, next);
    window.dispatchEvent(
      new StorageEvent("storage", { key: EDITOR_MODE_STORAGE_KEY, newValue: next }),
    );
  }, []);
  return [mode, setMode];
}

interface WritingExamProps {
  test: CambridgeTest;
  restrictToTask?: 1 | 2;
}

type TaskNumber = 1 | 2;

const WORD_TARGET: Record<TaskNumber, number> = { 1: 150, 2: 250 };

function countWords(text: string): number {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  return trimmed.split(/\s+/).length;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

function TaskImage({ src }: { src: string }) {
  const [errored, setErrored] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  if (errored) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-[11px] text-slate-500">
        [Task 1 image not available — please refresh or check your connection]
      </div>
    );
  }

  return (
    <>
      <figure className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <figcaption className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Task 1 visual
          </span>
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="text-[10px] font-semibold text-blue-600 hover:underline cursor-pointer"
          >
            Click to enlarge
          </button>
        </figcaption>
        <Image
          src={src}
          alt="Task 1 visual"
          width={1400}
          height={900}
          sizes="(max-width: 768px) 100vw, 50vw"
          priority
          onClick={() => setZoomed(true)}
          onError={() => setErrored(true)}
          className="w-full h-auto block cursor-zoom-in bg-white"
          unoptimized
        />
      </figure>

      {zoomed && (
        <div
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-6 cursor-zoom-out"
          role="dialog"
          aria-label="Enlarged Task 1 visual"
        >
          <Image
            src={src}
            alt="Task 1 visual — enlarged"
            width={1800}
            height={1200}
            sizes="100vw"
            className="max-w-full max-h-full object-contain rounded-lg shadow-2xl bg-white w-auto h-auto"
            onClick={(e) => e.stopPropagation()}
            unoptimized
          />
          <button
            type="button"
            onClick={() => setZoomed(false)}
            className="absolute top-4 right-4 rounded-full p-2 bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
            aria-label="Close enlarged view"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}

function SampleAnswerBlock({ answer }: { answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition-colors text-left"
      >
        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Sample answer
        </span>
        <span className="text-[10px] font-semibold text-slate-500">
          {open ? "Hide" : "Show"}
        </span>
      </button>
      {open && (
        <div className="px-4 py-4 border-t border-slate-200 bg-slate-50">
          <p className="font-serif text-base leading-[1.85] text-slate-900 whitespace-pre-wrap">
            {answer}
          </p>
        </div>
      )}
    </div>
  );
}

export function WritingExam({ test, restrictToTask }: WritingExamProps) {
  const testsHubHref = useTestsHubHref();
  const tasks = test.writing;

  const totalTime = useMemo(() => {
    if (restrictToTask === 1) return 1200;
    if (restrictToTask === 2) return 2400;
    return 3600;
  }, [restrictToTask]);

  const [activeTask, setActiveTask] = useState<TaskNumber>(restrictToTask ?? 1);
  const [responses, setResponses] = useState<Record<TaskNumber, string>>({ 1: "", 2: "" });

  useEffect(() => {
    if (restrictToTask) setActiveTask(restrictToTask);
  }, [restrictToTask]);

  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [isPaused, setIsPaused] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [grades, setGrades] = useState<Record<number, { status: GradeStatus; grade: GradeResult | null; error?: string }>>({});
  const [overallBand, setOverallBand] = useState<number | null>(null);

  const [fontFamily, setFontFamily] = useState<"sans" | "serif">("sans");
  const [fontSize, setFontSize] = useState<"sm" | "base" | "lg">("base");
  const [editorMode, updateEditorMode] = useEditorMode();
  const [leftPercent, setLeftPercent] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const panesContainerRef = useRef<HTMLDivElement>(null);

  const { isFullscreen, toggleFullscreen } = useExamFocus({ active: !isPaused });

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const tiptapRef = useRef<TipTapEditorHandle>(null);
  const gradedTextRef = useRef<Record<number, string>>({});

  useEffect(() => {
    if (isPaused || submitted) return;
    const id = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isPaused, submitted]);

  useEffect(() => {
    if (timeLeft === 0 && !submitted) {
      setSubmitted(true);
      setIsPaused(true);
      setConfirmOpen(false);
      toast.warning("Time's up — your writing has been auto-submitted.");
    }
  }, [timeLeft, submitted]);

  useEffect(() => {
    if (!isDragging) return;
    const container = panesContainerRef.current;
    if (!container) return;
    const update = (clientX: number) => {
      const rect = container.getBoundingClientRect();
      const raw = ((clientX - rect.left) / rect.width) * 100;
      setLeftPercent(Math.min(75, Math.max(25, raw)));
    };
    const onMove = (e: MouseEvent) => update(e.clientX);
    const onTouchMove = (e: TouchEvent) => { if (e.touches[0]) update(e.touches[0].clientX); };
    const stop = () => setIsDragging(false);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", stop);
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", stop);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", stop);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", stop);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isDragging]);

  const visibleTasks: WritingTask[] = useMemo(() => {
    if (restrictToTask) {
      const t = tasks.find((task) => task.number === restrictToTask);
      return t ? [t] : [];
    }
    return tasks;
  }, [restrictToTask, tasks]);

  const currentTask: WritingTask | undefined = useMemo(() => {
    return visibleTasks.find((t) => t.number === activeTask) ?? visibleTasks[0];
  }, [visibleTasks, activeTask]);

  const setCurrentResponse = useCallback(
    (value: string) => {
      if (!currentTask) return;
      setResponses((prev) => ({ ...prev, [currentTask.number]: value }));
    },
    [currentTask],
  );

  const handleResponseChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setCurrentResponse(e.target.value);
    },
    [setCurrentResponse],
  );

  const currentResponse = currentTask ? responses[currentTask.number] : "";
  const currentWords = countWords(currentResponse);
  const currentChars = currentResponse.length;
  const currentTarget = currentTask ? WORD_TARGET[currentTask.number] : 0;

  const tasksForSummary: WritingTask[] = restrictToTask ? visibleTasks : tasks;

  const allUnderTarget = tasksForSummary.some(
    (t) => countWords(responses[t.number]) < WORD_TARGET[t.number],
  );

  const gradingActive = tasksForSummary.some((t) => grades[t.number]?.status === "loading");

  const fontSizeClass = fontSize === "sm" ? "text-sm" : "text-base";
  const fontFamilyClass = fontFamily === "serif" ? "font-serif" : "font-sans";

  const bookTitle = test.bookId.replace("-", " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const gradeAndRecord = async () => {
    setReportOpen(true);
    const results = await Promise.all(
      tasksForSummary.map(async (t) => {
        const text = (responses[t.number] ?? "").trim();
        if (text.length < 20) {
          setGrades((g) => ({ ...g, [t.number]: { status: "error", grade: null, error: "Too short to grade." } }));
          return null;
        }
        const existing = grades[t.number];
        if (gradedTextRef.current[t.number] === text && existing?.status === "done" && existing.grade) {
          return { number: t.number, band: existing.grade.band, criteria: existing.grade.criteria };
        }
        setGrades((g) => ({ ...g, [t.number]: { status: "loading", grade: null } }));
        try {
          const res = await fetch("/api/grade", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
              module: "writing",
              taskType: `Academic Writing Task ${t.number}`,
              prompt: t.prompt,
              text,
            }),
          });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error || "Grading failed");
          gradedTextRef.current[t.number] = text;
          setGrades((g) => ({ ...g, [t.number]: { status: "done", grade: json.grade } }));
          return { number: t.number, band: json.grade.band as number, criteria: json.grade.criteria as GradeResult["criteria"] };
        } catch (e) {
          setGrades((g) => ({ ...g, [t.number]: { status: "error", grade: null, error: (e as Error).message } }));
          return null;
        }
      }),
    );

    const valid = results.filter(Boolean) as { number: number; band: number; criteria?: GradeResult["criteria"] }[];
    let overall: number | null = null;
    if (valid.length === 1) {
      overall = valid[0].band;
    } else if (valid.length >= 2) {
      const t1 = valid.find((v) => v.number === 1)?.band;
      const t2 = valid.find((v) => v.number === 2)?.band;
      overall = t1 != null && t2 != null ? Math.round(((t1 + 2 * t2) / 3) * 2) / 2 : valid[0].band;
    }
    setOverallBand(overall);

    const criterionAcc = new Map<string, { sum: number; n: number }>();
    for (const v of valid) {
      for (const c of v.criteria ?? []) {
        if (!c || typeof c.band !== "number") continue;
        const cur = criterionAcc.get(c.name) ?? { sum: 0, n: 0 };
        cur.sum += c.band;
        cur.n += 1;
        criterionAcc.set(c.name, cur);
      }
    }
    const avgCriteria = Array.from(criterionAcc, ([name, { sum, n }]) => ({
      name,
      band: Math.round((sum / n) * 2) / 2,
    }));

    void recordPracticeSession({
      module: "writing",
      activityType: restrictToTask ? `academic-task-${restrictToTask}` : "full",
      source: `${test.bookId}/test-${test.testNumber}`,
      label: restrictToTask ? `Writing · Task ${restrictToTask}` : "Writing test",
      bandEstimate: overall,
      durationSeconds: totalTime - timeLeft,
      criteria: avgCriteria.length > 0 ? avgCriteria : undefined,
      details: {
        tasks: tasksForSummary.map((t) => ({
          number: t.number,
          words: countWords(responses[t.number]),
          target: WORD_TARGET[t.number],
          text: responses[t.number] ?? "",
        })),
      },
    });
    // Optimistic completion so the /tests checkmark shows immediately on return.
    markTestDone(`writing:${test.bookId}/test-${test.testNumber}:${restrictToTask ? `academic-task-${restrictToTask}` : "full"}`);
  };

  const handleSubmit = () => {
    setConfirmOpen(false);
    setSubmitted(true);
    setIsPaused(true);
    void gradeAndRecord();
    toast.success("Submitted — an AI examiner is grading your writing…");
  };

  if (!currentTask) {
    return (
      <div className="flex items-center justify-center h-screen text-sm text-slate-500">
        No writing tasks available for this test.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden font-sans bg-white text-slate-900">

      {/* TOP BAR */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-2 flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-3">
          <Link
            href={testsHubHref}
            className="text-slate-600 hover:text-slate-900 text-xs font-medium flex items-center gap-1 transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Exit
          </Link>
          <span className="h-4 w-px bg-slate-200" />
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] uppercase tracking-widest font-semibold text-slate-500">
              IELTS Academic Writing
            </span>
            <h2 className="text-xs font-semibold tracking-tight text-slate-900">
              {bookTitle} · Test {test.testNumber}
              {restrictToTask && (
                <span className="ml-1.5 font-mono font-normal text-[10px] uppercase tracking-widest text-slate-600">
                  · Task {restrictToTask}
                </span>
              )}
            </h2>
          </div>
        </div>

        {/* TIMER */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsPaused((p) => !p)}
            disabled={submitted}
            className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors disabled:opacity-40"
            title={isPaused ? "Resume" : "Pause"}
          >
            {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 px-4 py-1.5 rounded-md font-mono font-semibold tracking-wider text-slate-900">
            <Clock className="h-3.5 w-3.5 text-slate-500" />
            <span className="text-sm">{formatTime(timeLeft)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => setSettingsOpen(true)}
            className="h-7 w-7"
            title="Display settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={toggleFullscreen}
            className="h-7 w-7"
            title="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </header>

      {/* TASK TABS */}
      {!restrictToTask && (
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 flex items-center gap-2 shrink-0">
          {tasks.map((t) => {
            const isActive = t.number === activeTask;
            const wc = countWords(responses[t.number]);
            const target = WORD_TARGET[t.number];
            return (
              <button
                key={t.number}
                onClick={() => setActiveTask(t.number)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all whitespace-nowrap flex items-center gap-2 ${
                  isActive
                    ? "bg-slate-800 text-white"
                    : "bg-white border border-slate-300 text-slate-500 hover:border-slate-400 hover:text-slate-900"
                }`}
              >
                <span>Task {t.number}</span>
                <span className={`font-mono text-[10px] font-medium ${isActive ? "opacity-80" : "opacity-70"}`}>
                  {target} words · {t.recommendedTime}
                </span>
                {!isActive && wc > 0 && (
                  <span className="font-mono text-[10px] font-semibold text-emerald-600">
                    · {wc}w
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* MAIN — two panes with draggable divider */}
      <div ref={panesContainerRef} className="flex-1 flex overflow-hidden relative">

        {/* PROMPT PANE */}
        <div
          style={{ width: `${leftPercent}%` }}
          className={cn(
            "flex flex-col h-full relative overflow-y-auto bg-slate-50 border-r border-slate-200",
            !isDragging && "transition-[width] duration-150",
          )}
        >
          <div className="px-6 md:px-10 py-6 space-y-5 max-w-2xl mx-auto w-full">
            <header className="border-b border-slate-200 pb-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  Task {currentTask.number}
                </span>
                <span className="font-mono text-[10px] text-slate-500 uppercase tracking-wider">
                  {currentTask.recommendedTime} · {currentTask.wordCount}
                </span>
              </div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">
                {currentTask.number === 1 ? "Academic Writing Task 1" : "Academic Writing Task 2"}
              </h1>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {currentTask.number === 1
                  ? "Summarise the information by selecting and reporting the main features, and make comparisons where relevant."
                  : "Write at least 250 words. Give reasons for your answer and include any relevant examples from your own knowledge or experience."}
              </p>
            </header>

            {currentTask.number === 1 && currentTask.imageUrl && (
              <AdminImageSlot slotId={slotId(test.bookId, test.testNumber, "writing", currentTask.number)}>
                <TaskImage src={resolveCambridgeAsset(currentTask.imageUrl)} />
              </AdminImageSlot>
            )}

            <div className="space-y-3">
              <p className="font-serif text-base leading-[1.85] text-slate-900 whitespace-pre-wrap">
                {currentTask.prompt}
              </p>
            </div>

            {submitted && currentTask.sampleAnswer && (
              <SampleAnswerBlock answer={currentTask.sampleAnswer} />
            )}
          </div>
        </div>

        {/* DIVIDER */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-valuenow={Math.round(leftPercent)}
          aria-valuemin={25}
          aria-valuemax={75}
          tabIndex={0}
          onMouseDown={(e) => { e.preventDefault(); setIsDragging(true); }}
          onTouchStart={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDoubleClick={() => setLeftPercent(50)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setLeftPercent((p) => Math.max(25, p - 2));
            else if (e.key === "ArrowRight") setLeftPercent((p) => Math.min(75, p + 2));
            else if (e.key === "Home") setLeftPercent(25);
            else if (e.key === "End") setLeftPercent(75);
          }}
          className={cn(
            "relative w-px bg-slate-200 group cursor-col-resize select-none shrink-0 focus:outline-none focus:bg-rose-400",
            isDragging && "bg-rose-400",
          )}
          title="Drag to resize · double-click to reset · arrow keys to nudge"
        >
          <div className="absolute inset-y-0 -left-1.5 -right-1.5" />
          <span
            className={cn(
              "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex items-center justify-center w-4 h-8 rounded-sm bg-white border text-slate-400 transition-colors",
              isDragging
                ? "border-rose-400 text-rose-500"
                : "border-slate-300 group-hover:text-slate-700 group-hover:border-slate-400",
            )}
          >
            <GripVertical className="w-3 h-3" />
          </span>
        </div>

        {/* RESPONSE PANE */}
        <div
          style={{ width: `${100 - leftPercent}%` }}
          className={cn(
            "flex flex-col h-full bg-white",
            !isDragging && "transition-[width] duration-150",
          )}
        >
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="px-6 py-3 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                Your response
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                Task {currentTask.number}
              </span>
            </div>

            {editorMode === "rich" ? (
              <TipTapEditor
                ref={tiptapRef}
                value={currentResponse}
                onChange={setCurrentResponse}
                disabled={submitted}
                placeholder={
                  currentTask.number === 1
                    ? "Begin writing your Task 1 report here…"
                    : "Begin writing your Task 2 essay here…"
                }
                className={`text-slate-900 ${fontFamilyClass} ${fontSizeClass}`}
              />
            ) : (
              <textarea
                ref={textareaRef}
                value={currentResponse}
                onChange={handleResponseChange}
                disabled={submitted}
                placeholder={
                  currentTask.number === 1
                    ? "Begin writing your Task 1 report here…"
                    : "Begin writing your Task 2 essay here…"
                }
                className={`flex-1 w-full px-6 py-5 bg-white resize-none border-0 outline-none text-slate-900 leading-[1.85] placeholder:text-slate-400 focus:outline-none focus:ring-0 ${fontFamilyClass} ${fontSizeClass} disabled:opacity-80 disabled:cursor-not-allowed`}
                spellCheck={false}
              />
            )}

            {/* WORD COUNT BAR */}
            <div className="px-6 py-2.5 border-t border-slate-200 bg-white flex items-center justify-between shrink-0">
              <div className="font-mono flex items-center gap-2 text-[11px]">
                <span className={currentWords >= currentTarget ? "text-emerald-600 font-semibold" : "text-slate-500"}>
                  {currentWords} / {currentTarget} words
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-500">{currentChars} chars</span>
                {currentWords < currentTarget && currentWords > 0 && (
                  <span className="text-slate-500">
                    · {currentTarget - currentWords} to target
                  </span>
                )}
              </div>
              {!submitted ? (
                <button
                  onClick={() => setConfirmOpen(true)}
                  className="h-8 px-4 text-xs font-semibold rounded-lg bg-rose-500 text-white hover:bg-rose-600 transition-colors"
                >
                  Submit
                </button>
              ) : (
                <span className="font-mono text-[11px] font-semibold text-emerald-600">
                  Submitted
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* PAUSE OVERLAY */}
      {isPaused && !submitted && (
        <div className="absolute inset-0 bg-white/80 backdrop-blur-xl z-40 flex flex-col justify-center items-center p-6 text-center">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-2xl space-y-5">
            <div className="flex justify-center">
              <div className="w-12 h-12 bg-slate-100 border border-slate-300 rounded-full flex items-center justify-center text-slate-700">
                <Pause className="w-5 h-5" />
              </div>
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-semibold tracking-tight">Writing paused</h3>
              <p className="text-xs text-slate-600 font-mono">
                Timer paused: {formatTime(timeLeft)} remaining
              </p>
            </div>
            <Button
              className="w-full bg-slate-800 text-white hover:bg-slate-900"
              onClick={() => setIsPaused(false)}
            >
              Resume
            </Button>
          </div>
        </div>
      )}

      {/* SETTINGS DIALOG */}
      <Dialog.Root open={settingsOpen} onOpenChange={setSettingsOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl outline-none">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <Dialog.Title className="text-base font-semibold tracking-tight">
              Display settings
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-[11px] text-slate-500">
              Customize the writing area for this session.
            </Dialog.Description>

            <div className="mt-5 space-y-4">
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Typeface</label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(["sans", "serif"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFontFamily(f)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        fontFamily === f ? "bg-white shadow-xs text-slate-900" : "text-slate-500 hover:text-slate-900"
                      } ${f === "serif" ? "font-serif" : "font-sans"}`}
                    >
                      {f === "serif" ? "Serif" : "Sans-serif"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Font size</label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(["sm", "base", "lg"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setFontSize(s)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        fontSize === s ? "bg-white shadow-xs text-slate-900" : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {s === "sm" ? "Small" : s === "lg" ? "Large" : "Normal"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Pane split
                  </label>
                  <span className="text-[10px] font-mono text-slate-400">
                    {Math.round(leftPercent)} / {Math.round(100 - leftPercent)}
                  </span>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(
                    [
                      ["40-60", 40],
                      ["50-50", 50],
                      ["60-40", 60],
                    ] as const
                  ).map(([label, value]) => (
                    <button
                      key={label}
                      onClick={() => setLeftPercent(value)}
                      className={`flex-1 py-1 text-xs font-mono rounded-md transition-all ${
                        Math.round(leftPercent) === value
                          ? "bg-white shadow-xs text-slate-900"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Or drag the vertical handle between the panes. Double-click to reset.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Editor</label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(["plain", "rich"] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => updateEditorMode(m)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        editorMode === m ? "bg-white shadow-xs text-slate-900" : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {m === "plain" ? "Plain" : "Rich"}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 leading-snug">
                  {editorMode === "rich"
                    ? "Rich text editor (TipTap): supports bold, italic, headings, lists, and quotes."
                    : "Plain text area — fast and distraction-free. Default."}
                </p>
              </div>
            </div>

            <Button onClick={() => setSettingsOpen(false)} className="mt-5 w-full">
              Done
            </Button>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* SUBMIT CONFIRMATION DIALOG */}
      <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl outline-none">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            <Dialog.Title className="text-base font-semibold tracking-tight">
              Submit writing test?
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-[11px] text-slate-500">
              You won&apos;t be able to edit your response after submitting. One AI examiner
              pass grades each task — no re-grading needed.
            </Dialog.Description>

            <div className="mt-5 space-y-2">
              {tasksForSummary.map((t) => {
                const wc = countWords(responses[t.number]);
                const target = WORD_TARGET[t.number];
                const ok = wc >= target;
                return (
                  <div
                    key={t.number}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <div className="flex flex-col">
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                        Task {t.number}
                      </span>
                      <span className="font-mono text-xs text-slate-900">
                        {wc} / {target} words
                      </span>
                    </div>
                    <span className={`font-mono text-[11px] font-semibold ${ok ? "text-emerald-600" : "text-amber-600"}`}>
                      {ok ? "On target" : "Under target"}
                    </span>
                  </div>
                );
              })}
            </div>

            {allUnderTarget && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span>
                  One or more responses are below the recommended word count. In a real
                  IELTS exam, this affects your Task Achievement / Response score.
                </span>
              </div>
            )}

            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setConfirmOpen(false)}
                className="flex-1 h-10 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Continue writing
              </button>
              <button
                onClick={handleSubmit}
                className="flex-1 h-10 rounded-lg bg-rose-500 text-sm font-semibold text-white hover:bg-rose-600 transition-colors"
              >
                Submit anyway
              </button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* SUBMITTED RESULTS BANNER */}
      {submitted && (
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 text-[11px]">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              Submitted
            </span>
            {gradingActive ? (
              <span className="flex items-center gap-1.5 text-slate-600">
                <Loader2 className="h-3 w-3 animate-spin text-emerald-600" /> AI examiner is grading…
              </span>
            ) : overallBand != null ? (
              <span className="text-slate-600">
                Estimated band <span className="font-mono font-semibold text-emerald-600">{overallBand.toFixed(1)}</span> · open the report for feedback.
              </span>
            ) : (
              <span className="text-slate-600">Your response was saved.</span>
            )}
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <button
              onClick={() => setReportOpen(true)}
              className="h-7 px-3 text-[11px] font-semibold rounded-lg bg-slate-800 text-white hover:bg-slate-900 transition-colors"
            >
              View AI report
            </button>
            <Link href={testsHubHref} className="font-semibold text-slate-600 hover:text-slate-900 hover:underline">
              Back to tests
            </Link>
          </div>
        </div>
      )}

      {/* AI EXAMINER REPORT DIALOG */}
      <Dialog.Root open={reportOpen} onOpenChange={setReportOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-[61] max-h-[86vh] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl outline-none">
            <div className="mb-4 flex items-center justify-between">
              <Dialog.Title className="text-base font-semibold tracking-tight text-slate-900">
                AI Examiner Report
              </Dialog.Title>
              <button
                onClick={() => setReportOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-5">
              {tasksForSummary.map((t) => {
                const entry = grades[t.number];
                return (
                  <div key={t.number}>
                    {tasksForSummary.length > 1 && (
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-1.5">
                        Task {t.number}
                      </p>
                    )}
                    <GradePanel
                      status={entry?.status ?? "idle"}
                      grade={entry?.grade ?? null}
                      error={entry?.error}
                      title={`Academic Task ${t.number}`}
                    />
                  </div>
                );
              })}
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
