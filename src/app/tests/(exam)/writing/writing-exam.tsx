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
import { Dialog } from "@base-ui/react/dialog";
import { toast } from "@/lib/toast";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ImagePlus,
  Loader2,
  Maximize2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { useTestsHubHref } from "@/lib/tests-hub";
import { recordPracticeSession } from "@/lib/activity/record";
import { markTestDone } from "@/lib/completed-tests";
import type { MockHooks } from "@/lib/mock-exam";
import type { GradeResult } from "@/lib/grade";
import type { GradeStatus } from "@/hooks/useGrade";
import type { CambridgeTest, WritingTask } from "@/data/cambridge/types";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { slotId } from "@/data/cambridge/asset-slots";
import { AdminImageSlot } from "@/components/AdminImageSlot";
import { useAuth } from "@/context/AuthContext";
import { ExamChrome, ExamPartBanner, ExamPauseOverlay } from "@/components/exam";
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
  /** Present when running inside a full-mock; advances to Speaking after grading. */
  mock?: MockHooks;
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

/**
 * Task 1 figure.
 *
 * Use the prompt column width so charts are readable; cap height so a short
 * prompt + figure usually fits without a long scroll. Expand for full detail.
 */
function TaskImage({ src }: { src: string }) {
  const [errored, setErrored] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  if (errored) {
    return (
      <div className="bg-surface px-4 py-10 text-center text-[11px] text-muted">
        [Task 1 figure not available]
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setZoomed(true)}
        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-lg border border-border/60 bg-white p-2 text-left shadow-3xs transition-shadow hover:border-border hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        aria-label="Expand Task 1 figure"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- natural aspect ratio; avoid fixed-height letterbox */}
        <img
          src={src}
          alt="Task 1 visual"
          onError={() => setErrored(true)}
          className="mx-auto block h-auto w-full max-h-[min(65vh,680px)] object-contain object-center bg-white"
          draggable={false}
        />
        <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-foreground/80 px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow-sm backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Maximize2 className="h-3 w-3" strokeWidth={2.25} />
          Expand
        </span>
      </button>

      <Dialog.Root open={zoomed} onOpenChange={setZoomed}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-[2px]" />
          <Dialog.Popup className="fixed inset-3 z-[81] flex outline-none sm:inset-6 md:inset-10">
            <div className="relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-white shadow-2xl">
              <div className="flex shrink-0 items-center justify-between border-b border-border/70 px-4 py-2.5">
                <Dialog.Title className="text-sm font-semibold text-foreground">
                  Task 1 figure
                </Dialog.Title>
                <Dialog.Close
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" strokeWidth={2} />
                </Dialog.Close>
              </div>
              <div className="min-h-0 flex-1 overflow-auto bg-[#fafafa] p-3 sm:p-5">
                {/* Fit in the dialog first; scroll only if still larger than viewport */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt="Task 1 visual (expanded)"
                  className="mx-auto block h-auto w-auto max-h-full max-w-full object-contain"
                />
              </div>
              <p className="shrink-0 border-t border-border/60 px-4 py-2 text-center text-[11px] text-muted">
                Click image area to pan/scroll if needed · Esc to close
              </p>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

// Task 1 chart. Learners see the image (or nothing if a test has none). The
// owner also gets Replace/Delete on an existing chart, and an "upload" drop
// zone when the task has no chart yet — so charts can be added and removed
// in place without touching the seed JSON.
function WritingTaskImage({
  task,
  bookId,
  testNumber,
}: {
  task: WritingTask;
  bookId: string;
  testNumber: number;
}) {
  const { loading: authLoading, isAdmin } = useAuth();
  const slot = slotId(bookId, testNumber, "writing", task.number);
  // Placeholder / authoring notes are not real assets.
  const rawUrl = (task.imageUrl ?? "").trim();
  const hasImage =
    !!rawUrl &&
    !/^IMAGE\s+NEEDED/i.test(rawUrl) &&
    !/^TODO/i.test(rawUrl) &&
    !/^PLACEHOLDER/i.test(rawUrl);

  if (hasImage) {
    return (
      <AdminImageSlot slotId={slot}>
        <TaskImage src={resolveCambridgeAsset(rawUrl)} />
      </AdminImageSlot>
    );
  }

  // No chart yet — only admin/owner gets an affordance to add one.
  if (authLoading) {
    return (
      <div className="flex min-h-[120px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-[11px] text-slate-400">
        Loading…
      </div>
    );
  }
  if (!isAdmin) return null;

  return (
    <AdminImageSlot slotId={slot} alwaysShowControls allowDelete={false}>
      <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
        <ImagePlus className="h-6 w-6 text-slate-400" strokeWidth={1.75} />
        <p className="text-[12px] font-medium text-slate-600">
          No Task 1 chart yet
        </p>
        <p className="max-w-[260px] text-[11px] leading-relaxed text-slate-400">
          Click Upload, or drag &amp; drop a PNG/JPG here
          <span className="mt-1 block font-mono text-[10px] text-slate-400">
            slot: {slot}
          </span>
        </p>
      </div>
    </AdminImageSlot>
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

export function WritingExam({ test, restrictToTask, mock }: WritingExamProps) {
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
  const [leftPercent, setLeftPercent] = useState(48);
  const [isDragging, setIsDragging] = useState(false);
  const panesContainerRef = useRef<HTMLDivElement>(null);

  const { isFullscreen, toggleFullscreen } = useExamFocus({ active: !isPaused });

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const tiptapRef = useRef<TipTapEditorHandle>(null);
  const gradedTextRef = useRef<Record<number, string>>({});
  // Guards the full-mock auto-grade so it fires exactly once per run.
  const mockGradedRef = useRef(false);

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
      setLeftPercent(Math.min(70, Math.max(30, raw)));
    };
    const onMove = (e: MouseEvent) => update(e.clientX);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) update(e.touches[0].clientX);
    };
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

    // Full-mock: hand the graded band up so the runner advances to Speaking.
    if (mock) mock.onComplete({ skill: "Writing", band: overall });
  };

  const handleSubmit = () => {
    setConfirmOpen(false);
    setSubmitted(true);
    setIsPaused(true);
    // In a mock, grading is driven by the effect below (also covers time-up
    // auto-submit, which only flips `submitted`) so it runs exactly once.
    if (!mock) void gradeAndRecord();
    toast.success("Submitted — an AI examiner is grading your writing…");
  };

  // Full-mock: grade once as soon as the writing is submitted (manual or time-up),
  // then `gradeAndRecord` reports the band up to advance to Speaking.
  useEffect(() => {
    if (!mock || !submitted || mockGradedRef.current) return;
    mockGradedRef.current = true;
    void gradeAndRecord();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mock, submitted]);

  if (!currentTask) {
    return (
      <div className="flex items-center justify-center h-screen text-sm text-slate-500">
        No writing tasks available for this test.
      </div>
    );
  }

  const taskSpend =
    currentTask.number === 1
      ? "You should spend about 20 minutes on this task. Write at least 150 words."
      : "You should spend about 40 minutes on this task. Write at least 250 words.";

  return (
    <ExamChrome
      backHref={testsHubHref}
      onBack={mock?.onQuit}
      backLabel={mock ? "Quit mock" : "Tests"}
      moduleLabel="IELTS Academic Writing"
      title={`${bookTitle} · Test ${test.testNumber}`}
      titleSuffix={
        restrictToTask ? (
          <span className="ml-1.5 font-mono font-normal text-[10px] uppercase tracking-widest text-slate-600">
            · Task {restrictToTask}
          </span>
        ) : undefined
      }
      timeLeft={timeLeft}
      isPaused={isPaused}
      onTogglePause={() => setIsPaused((p) => !p)}
      pauseDisabled={submitted}
      onSettings={() => setSettingsOpen(true)}
      isFullscreen={isFullscreen}
      onToggleFullscreen={toggleFullscreen}
      primaryAction={
        !submitted
          ? { label: "Submit", onClick: () => setConfirmOpen(true) }
          : { label: "Report", onClick: () => setReportOpen(true), variant: "dark" }
      }
    >
      <ExamPartBanner title={`Task ${currentTask.number}`} description={taskSpend} />

      {/* Split: question | response (CDI-style) */}
      <div ref={panesContainerRef} className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT — prompt */}
        <div
          style={{ width: `${leftPercent}%` }}
          className={cn(
            "flex h-full min-w-0 flex-col overflow-y-auto bg-white",
            !isDragging && "transition-[width] duration-150",
          )}
        >
          <div className="space-y-5 px-5 py-5 sm:px-8 sm:py-6">
            {/*
              Prompt text from the book already includes the standard IELTS
              rubric lines ("Summarise…", "Write about the following topic…").
              Render it once — no extra boilerplate.
            */}
            <p className="text-[15px] font-normal leading-[1.75] text-foreground whitespace-pre-wrap">
              {currentTask.prompt.trim()}
            </p>

            {currentTask.number === 1 && (
              <WritingTaskImage
                task={currentTask}
                bookId={test.bookId}
                testNumber={test.testNumber}
              />
            )}

            {submitted && currentTask.sampleAnswer && (
              <SampleAnswerBlock answer={currentTask.sampleAnswer} />
            )}
          </div>
        </div>

        {/* Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-valuenow={Math.round(leftPercent)}
          tabIndex={0}
          onMouseDown={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDoubleClick={() => setLeftPercent(48)}
          className={cn(
            "relative w-px shrink-0 cursor-col-resize select-none bg-border focus:outline-none",
            isDragging && "bg-primary",
          )}
        >
          <div className="absolute inset-y-0 -left-2 -right-2" />
          <span
            className={cn(
              "absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border border-border bg-white text-muted shadow-sm",
              isDragging && "border-primary text-primary",
            )}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </span>
        </div>

        {/* RIGHT — answer box */}
        <div
          style={{ width: `${100 - leftPercent}%` }}
          className={cn(
            "flex h-full min-w-0 flex-col bg-white",
            !isDragging && "transition-[width] duration-150",
          )}
        >
          <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-foreground/25 bg-white focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/20">
              {editorMode === "rich" ? (
                <TipTapEditor
                  ref={tiptapRef}
                  value={currentResponse}
                  onChange={setCurrentResponse}
                  disabled={submitted}
                  placeholder=""
                  className={`min-h-0 flex-1 text-foreground ${fontFamilyClass} ${fontSizeClass}`}
                />
              ) : (
                <textarea
                  ref={textareaRef}
                  value={currentResponse}
                  onChange={handleResponseChange}
                  disabled={submitted}
                  placeholder=""
                  className={`min-h-0 flex-1 w-full resize-none border-0 bg-transparent px-4 py-3 text-foreground leading-[1.75] outline-none focus:ring-0 disabled:opacity-80 ${fontFamilyClass} ${
                    fontSizeClass === "text-sm"
                      ? "text-sm"
                      : fontSizeClass === "text-base"
                        ? "text-[15px]"
                        : "text-lg"
                  }`}
                  spellCheck={false}
                />
              )}
            </div>
            <p className="mt-2 text-right font-mono text-[12px] text-muted">
              Words:{" "}
              <span
                className={
                  currentWords >= currentTarget ? "font-semibold text-primary" : "text-foreground"
                }
              >
                {currentWords}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Bottom task nav — CDI style */}
      {!restrictToTask && tasks.length > 1 && (
        <footer className="flex shrink-0 items-center justify-between border-t border-border bg-white px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-4">
            {tasks.map((t) => {
              const active = t.number === activeTask;
              const wc = countWords(responses[t.number]);
              return (
                <button
                  key={t.number}
                  type="button"
                  onClick={() => setActiveTask(t.number)}
                  className="flex items-center gap-2 text-xs font-semibold text-muted hover:text-foreground"
                >
                  <span>Task {t.number}</span>
                  <span
                    className={cn(
                      "flex h-7 min-w-7 items-center justify-center rounded-md border px-1.5 font-mono text-[12px]",
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-surface text-muted",
                    )}
                  >
                    {t.number}
                  </span>
                  {wc > 0 && (
                    <span className="font-mono text-[10px] font-medium text-primary/80">{wc}w</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={activeTask <= 1}
              onClick={() => setActiveTask(1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted hover:bg-surface disabled:opacity-30"
              aria-label="Task 1"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={activeTask >= 2}
              onClick={() => setActiveTask(2)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted hover:bg-surface disabled:opacity-30"
              aria-label="Task 2"
            >
              <ArrowLeft className="h-3.5 w-3.5 rotate-180" />
            </button>
          </div>
        </footer>
      )}

      <ExamPauseOverlay
        open={isPaused && !submitted}
        timeLeft={timeLeft}
        title="Writing paused"
        onResume={() => setIsPaused(false)}
      />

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
                className="flex-1 h-10 rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-hover transition-colors"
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
              className="h-7 px-3 text-[11px] font-semibold rounded-lg bg-brand-primary text-white hover:bg-brand-wine transition-colors"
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
    </ExamChrome>
  );
}
