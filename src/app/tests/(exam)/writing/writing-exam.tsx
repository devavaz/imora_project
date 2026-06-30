"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { Dialog } from "@base-ui/react/dialog";
import { toast } from "@/lib/toast";
import {
  AlertTriangle,
  ChevronLeft,
  Clock,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Settings,
  X,
} from "lucide-react";

import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { recordPracticeSession } from "@/lib/activity/record";
import GradePanel from "@/components/GradePanel";
import type { GradeResult } from "@/lib/grade";
import type { GradeStatus } from "@/hooks/useGrade";
import type { CambridgeTest, WritingTask } from "@/data/cambridge/types";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { TipTapEditor, type TipTapEditorHandle } from "./tiptap-editor";

type EditorMode = "plain" | "rich";
const EDITOR_MODE_STORAGE_KEY = "ielts:writing:editor-mode";

// useSyncExternalStore-backed hook so localStorage hydration doesn't need an
// effect that calls setState (which the react-hooks lint rule forbids).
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
    () => "plain" as const, // SSR snapshot: always default to plain
  );
  const setMode = useCallback((next: EditorMode) => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(EDITOR_MODE_STORAGE_KEY, next);
    // localStorage doesn't fire `storage` in the same tab — dispatch manually.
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
      <div className="rounded-xl border border-dashed border-line bg-paper-2 px-4 py-6 text-center text-[11px] t-faint">
        [Task 1 image not available — please refresh or check your connection]
      </div>
    );
  }

  return (
    <>
      <figure className="rounded-xl border border-line bg-white overflow-hidden">
        <figcaption className="flex items-center justify-between px-3 py-2 bg-paper-2 border-b border-line">
          <span className="eyebrow text-[9px]">
            Task 1 visual
          </span>
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="text-[10px] font-bold t-green hover:underline cursor-pointer"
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
          // Bypass Next's image optimizer for Writing Task 1 images: the
          // optimizer caches its derived output indefinitely, so admin uploads
          // never surface here. Supabase Storage serves no-cache, which lets
          // the browser revalidate and pick up the latest file.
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
    <div className="rounded-xl border border-line bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-paper-2 transition-colors text-left"
      >
        <span className="eyebrow text-[9px]">
          Sample answer
        </span>
        <span className="text-[10px] font-semibold t-faint">
          {open ? "Hide" : "Show"}
        </span>
      </button>
      {open && (
        <div className="px-4 py-4 border-t border-line bg-paper-2">
          <p className="reading-serif text-base leading-[1.85] t-ink whitespace-pre-wrap">
            {answer}
          </p>
        </div>
      )}
    </div>
  );
}

export function WritingExam({ test, restrictToTask }: WritingExamProps) {
  const tasks = test.writing;

  const totalTime = useMemo(() => {
    if (restrictToTask === 1) return 1200;
    if (restrictToTask === 2) return 2400;
    return 3600;
  }, [restrictToTask]);

  const [activeTask, setActiveTask] = useState<TaskNumber>(restrictToTask ?? 1);
  const [responses, setResponses] = useState<Record<TaskNumber, string>>({ 1: "", 2: "" });

  // React Activity preserves state across /writing?task=1 ↔ /writing?task=2,
  // so we re-sync the active task whenever the restrict prop changes.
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

  // Editor mode — defaults to plain, persisted across reloads via localStorage.
  const [editorMode, updateEditorMode] = useEditorMode();

  const { isFullscreen, toggleFullscreen } = useExamFocus({ active: !isPaused });

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const tiptapRef = useRef<TipTapEditorHandle>(null);
  // Task number → text that has already been graded (skip duplicate AI calls).
  const gradedTextRef = useRef<Record<number, string>>({});

  // Timer
  useEffect(() => {
    if (isPaused || submitted) return;
    const id = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isPaused, submitted]);

  // Auto-submit when time reaches zero
  useEffect(() => {
    if (timeLeft === 0 && !submitted) {
      setSubmitted(true);
      setIsPaused(true);
      setConfirmOpen(false);
      toast.warning("Time's up — your writing has been auto-submitted.");
    }
  }, [timeLeft, submitted]);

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

  const tasksForSummary: WritingTask[] = restrictToTask
    ? visibleTasks
    : tasks;

  const allUnderTarget = tasksForSummary.some(
    (t) => countWords(responses[t.number]) < WORD_TARGET[t.number],
  );

  const gradingActive = tasksForSummary.some((t) => grades[t.number]?.status === "loading");

  const fontSizeClass =
    fontSize === "sm" ? "text-sm" : fontSize === "lg" ? "text-base" : "text-base";

  const fontFamilyClass = fontFamily === "serif" ? "reading-serif" : "font-sans";

  const bookTitle = test.bookId.replace("-", " ").replace(/\b\w/g, (c) => c.toUpperCase());

  // Grade each task with Gemini, then record the session with the overall band.
  // gradedTextRef prevents a second Gemini call for text that's already graded.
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

    const valid = results.filter(Boolean) as {
      number: number;
      band: number;
      criteria?: GradeResult["criteria"];
    }[];
    let overall: number | null = null;
    if (valid.length === 1) {
      overall = valid[0].band;
    } else if (valid.length >= 2) {
      const t1 = valid.find((v) => v.number === 1)?.band;
      const t2 = valid.find((v) => v.number === 2)?.band;
      // Official weighting: Task 2 counts double.
      overall = t1 != null && t2 != null ? Math.round(((t1 + 2 * t2) / 3) * 2) / 2 : valid[0].band;
    }
    setOverallBand(overall);

    // Average each band descriptor across the graded tasks so the home accuracy
    // card tracks the four Writing criteria over time, not just the overall band.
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
      <div className="flex items-center justify-center h-screen text-sm text-muted-foreground">
        No writing tasks available for this test.
      </div>
    );
  }

  return (
    <div className="imora-landing flex flex-col h-screen overflow-hidden">
      {/* TOP BAR */}
      <header className="border-b border-line bg-white/70 backdrop-blur px-4 py-2.5 flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-3">
          <Link
            href="/tests"
            className="t-faint hover:text-[var(--ink)] text-xs font-semibold flex items-center gap-1 transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Exit
          </Link>
          <span className="h-4 w-px bg-[var(--line-strong)]" />
          <div className="flex flex-col">
            <span className="eyebrow text-[9px]">IELTS Academic Writing</span>
            <h2 className="text-xs font-bold tracking-tight t-ink">
              {bookTitle} · Test {test.testNumber}
              {restrictToTask && (
                <span className="ml-1.5 text-[10px] font-bold uppercase tracking-widest t-green">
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
            className="p-1.5 rounded-md hover:bg-paper-2 t-faint hover:text-[var(--ink)] transition-colors disabled:opacity-40"
            title={isPaused ? "Resume" : "Pause"}
          >
            {isPaused ? (
              <Play className="w-4 h-4 text-[var(--green-deep)]" />
            ) : (
              <Pause className="w-4 h-4 t-soft" />
            )}
          </button>
          <div className="nums flex items-center gap-2 rounded-full border border-line bg-white px-4 py-1.5 font-bold tracking-wider t-ink">
            <Clock className="h-3.5 w-3.5 t-green" />
            <span className="text-base">{formatTime(timeLeft)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-white t-faint transition-colors hover:border-line-strong hover:text-[var(--green-deep)]"
            title="Display settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={toggleFullscreen}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-white t-faint transition-colors hover:border-line-strong hover:text-[var(--green-deep)]"
            title="Toggle fullscreen"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* TASK TABS — hidden in restricted mode */}
      {!restrictToTask && (
        <div className="border-b border-line bg-paper-2 px-4 py-2 flex items-center gap-2 shrink-0">
          {tasks.map((t) => {
            const isActive = t.number === activeTask;
            const wc = countWords(responses[t.number]);
            const target = WORD_TARGET[t.number];
            return (
              <button
                key={t.number}
                onClick={() => setActiveTask(t.number)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
                  isActive
                    ? "bg-[var(--ink)] text-white"
                    : "bg-white border border-line t-faint hover:border-line-strong hover:text-[var(--ink)]"
                }`}
              >
                <span>Task {t.number}</span>
                <span
                  className={`nums text-[10px] font-semibold ${
                    isActive ? "opacity-90" : "opacity-70"
                  }`}
                >
                  {target} words · {t.recommendedTime}
                </span>
                {!isActive && wc > 0 && (
                  <span className="nums text-[10px] font-bold t-green">
                    · {wc}w
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* MAIN — two panes */}
      <div className="flex-1 flex max-md:flex-col overflow-hidden relative">
        {/* PROMPT PANE */}
        <div className="w-full md:w-1/2 max-md:h-1/2 flex flex-col h-full bg-paper-2 md:border-r max-md:border-b border-line overflow-y-auto">
          <div className="px-6 md:px-10 py-6 space-y-5 max-w-2xl mx-auto w-full">
            <header className="border-b border-line pb-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="eyebrow text-[10px]">
                  Task {currentTask.number}
                </span>
                <span className="nums text-[10px] t-faint uppercase tracking-wider">
                  {currentTask.recommendedTime} · {currentTask.wordCount}
                </span>
              </div>
              <h1 className="display text-lg t-ink">
                {currentTask.number === 1
                  ? "Academic Writing Task 1"
                  : "Academic Writing Task 2"}
              </h1>
              <p className="text-[11px] t-faint leading-relaxed">
                {currentTask.number === 1
                  ? "Summarise the information by selecting and reporting the main features, and make comparisons where relevant."
                  : "Write at least 250 words. Give reasons for your answer and include any relevant examples from your own knowledge or experience."}
              </p>
            </header>

            {currentTask.number === 1 && currentTask.imageUrl && (
              <TaskImage src={resolveCambridgeAsset(currentTask.imageUrl)} />
            )}

            <div className="space-y-3">
              <p className="reading-serif text-base leading-[1.85] t-ink whitespace-pre-wrap">
                {currentTask.prompt}
              </p>
            </div>

            {submitted && currentTask.sampleAnswer && (
              <SampleAnswerBlock answer={currentTask.sampleAnswer} />
            )}
          </div>
        </div>

        {/* RESPONSE PANE */}
        <div className="w-full md:w-1/2 max-md:h-1/2 flex flex-col h-full bg-paper">
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="px-6 py-3 border-b border-line bg-white/60 flex items-center justify-between shrink-0">
              <span className="eyebrow text-[9px]">
                Your response
              </span>
              <span className="nums text-[10px] t-faint">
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
                className={`text-foreground/95 ${fontFamilyClass} ${fontSizeClass}`}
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
                className={`flex-1 w-full px-6 py-5 bg-white resize-none border-0 outline-none t-ink leading-[1.85] placeholder:text-[var(--ink-faint)] focus:outline-none focus:ring-0 ${fontFamilyClass} ${fontSizeClass} disabled:opacity-80 disabled:cursor-not-allowed`}
                spellCheck={false}
              />
            )}
            <div className="px-6 py-2.5 border-t border-line bg-white flex items-center justify-between shrink-0">
              <div className="nums flex items-center gap-2 text-[11px]">
                <span
                  className={
                    currentWords >= currentTarget
                      ? "t-green font-bold"
                      : "t-faint"
                  }
                >
                  {currentWords} / {currentTarget} words
                </span>
                <span className="t-faint">·</span>
                <span className="t-faint">{currentChars} chars</span>
                {currentWords < currentTarget && currentWords > 0 && (
                  <span className="t-faint">
                    · {currentTarget - currentWords} to target
                  </span>
                )}
              </div>
              {!submitted ? (
                <button
                  onClick={() => setConfirmOpen(true)}
                  className="cta-primary h-8 px-4 text-[12px]"
                >
                  Submit
                </button>
              ) : (
                <span className="nums text-[11px] font-bold t-green">
                  Submitted
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Pause overlay */}
      {isPaused && !submitted && (
        <div className="absolute inset-0 bg-[rgba(246,248,246,0.85)] backdrop-blur-xl z-40 flex flex-col justify-center items-center p-6 text-center">
          <div className="surface max-w-md w-full p-8 space-y-5">
            <div className="flex justify-center">
              <div className="w-12 h-12 bg-tint rounded-full flex items-center justify-center t-green">
                <Pause className="w-5 h-5" />
              </div>
            </div>
            <div className="space-y-1">
              <h3 className="display text-xl t-ink">Writing paused</h3>
              <p className="nums text-xs t-faint">
                Timer paused: {formatTime(timeLeft)} remaining
              </p>
            </div>
            <button
              className="cta-primary h-11 w-full text-[14px]"
              onClick={() => setIsPaused(false)}
            >
              Resume
            </button>
          </div>
        </div>
      )}

      {/* Settings dialog */}
      <Dialog.Root open={settingsOpen} onOpenChange={setSettingsOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
          <Dialog.Popup className="imora-landing fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-white p-6 shadow-2xl outline-none">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 t-faint hover:bg-paper-2 hover:text-[var(--ink)]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <Dialog.Title className="display text-base t-ink">
              Display settings
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-[11px] t-faint">
              Customize the writing area for this session.
            </Dialog.Description>

            <div className="mt-5 space-y-4">
              <div className="space-y-2">
                <label className="eyebrow text-[9px]">
                  Typeface
                </label>
                <div className="flex items-center gap-1 bg-paper-2 p-0.5 rounded-lg border border-line">
                  {(["sans", "serif"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFontFamily(f)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        fontFamily === f
                          ? "bg-white shadow-sm t-ink"
                          : "t-faint hover:text-[var(--ink)]"
                      } ${f === "serif" ? "reading-serif" : "font-sans"}`}
                    >
                      {f === "serif" ? "Serif" : "Sans-serif"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="eyebrow text-[9px]">
                  Font size
                </label>
                <div className="flex items-center gap-1 bg-paper-2 p-0.5 rounded-lg border border-line">
                  {(["sm", "base", "lg"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setFontSize(s)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        fontSize === s
                          ? "bg-white shadow-sm t-ink"
                          : "t-faint hover:text-[var(--ink)]"
                      }`}
                    >
                      {s === "sm" ? "Small" : s === "lg" ? "Large" : "Normal"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="eyebrow text-[9px]">
                  Editor
                </label>
                <div className="flex items-center gap-1 bg-paper-2 p-0.5 rounded-lg border border-line">
                  {(["plain", "rich"] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => updateEditorMode(m)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        editorMode === m
                          ? "bg-white shadow-sm t-ink"
                          : "t-faint hover:text-[var(--ink)]"
                      }`}
                    >
                      {m === "plain" ? "Plain" : "Rich"}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] t-faint leading-snug">
                  {editorMode === "rich"
                    ? "Rich text editor (TipTap): supports bold, italic, headings, lists, and quotes. Word count uses plain text."
                    : "Plain text area — fast and distraction-free. Default."}
                </p>
              </div>
            </div>

            <button onClick={() => setSettingsOpen(false)} className="cta-primary mt-5 h-10 w-full text-[13px]">
              Done
            </button>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Submit confirmation dialog */}
      <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
          <Dialog.Popup className="imora-landing fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-white p-6 shadow-2xl outline-none">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 t-faint hover:bg-paper-2 hover:text-[var(--ink)]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            <Dialog.Title className="display text-base t-ink">
              Submit writing test?
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-[11px] t-faint">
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
                    className="flex items-center justify-between rounded-lg border border-line bg-paper-2 px-3 py-2"
                  >
                    <div className="flex flex-col">
                      <span className="eyebrow text-[9px]">
                        Task {t.number}
                      </span>
                      <span className="nums text-xs t-ink">
                        {wc} / {target} words
                      </span>
                    </div>
                    <span
                      className={`nums text-[11px] font-bold ${
                        ok ? "t-green" : "text-amber-600"
                      }`}
                    >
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
                className="cta-ghost h-10 flex-1 text-[13px]"
              >
                Continue writing
              </button>
              <button
                onClick={handleSubmit}
                className="cta-primary h-10 flex-1 text-[13px]"
              >
                Submit anyway
              </button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Submitted results banner */}
      {submitted && (
        <div className="border-t border-line bg-tint px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 text-[11px]">
            <span className="eyebrow text-[9px]">
              Submitted
            </span>
            {gradingActive ? (
              <span className="flex items-center gap-1.5 t-soft">
                <Loader2 className="h-3 w-3 animate-spin t-green" /> AI examiner is grading…
              </span>
            ) : overallBand != null ? (
              <span className="t-soft">
                Estimated band <span className="display nums text-[14px] t-green">{overallBand.toFixed(1)}</span> · open the report for feedback.
              </span>
            ) : (
              <span className="t-soft">Your response was saved.</span>
            )}
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <button
              onClick={() => setReportOpen(true)}
              className="cta-primary h-7 px-3 text-[11px]"
            >
              View AI report
            </button>
            <Link href="/tests" className="font-bold t-green hover:underline">
              Back to tests
            </Link>
          </div>
        </div>
      )}

      {/* AI Examiner Report */}
      <Dialog.Root open={reportOpen} onOpenChange={setReportOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" />
          <Dialog.Popup className="imora-landing fixed left-1/2 top-1/2 z-[61] max-h-[86vh] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-paper p-5 shadow-2xl outline-none">
            <div className="mb-4 flex items-center justify-between">
              <Dialog.Title className="display text-base t-ink">AI Examiner Report</Dialog.Title>
              <button onClick={() => setReportOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-lg t-faint hover:bg-paper-2 hover:text-[var(--ink)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-5">
              {tasksForSummary.map((t) => {
                const entry = grades[t.number];
                return (
                  <div key={t.number}>
                    {tasksForSummary.length > 1 && (
                      <p className="eyebrow mb-1.5 text-[10px]">Task {t.number}</p>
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
