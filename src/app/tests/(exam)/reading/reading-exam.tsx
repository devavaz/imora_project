"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import { toast } from "@/lib/toast";
import { readingRawToBand as rawToBand } from "@/lib/ielts-bands";
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  GripVertical,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Settings,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { useTestsHubHref } from "@/lib/tests-hub";
import { markTestDone } from "@/lib/completed-tests";
import type {
  CambridgeTest,
  ReadingPassage,
} from "@/data/cambridge/types";

import {
  QuestionRenderer,
  isAnswerCorrect,
  type AnswerValue,
} from "./reading-questions";
import { slotId } from "@/data/cambridge/asset-slots";

interface ReadingExamProps {
  test: CambridgeTest;
  restrictToPart?: 1 | 2 | 3;
}

interface Highlight {
  id: string;
  text: string;
  color: "yellow" | "crimson" | "teal";
  paragraphId: string;
  note?: string;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export function ReadingExam({ test, restrictToPart }: ReadingExamProps) {
  const testsHubHref = useTestsHubHref();
  const restrictedPassage: ReadingPassage | null = useMemo(() => {
    if (!restrictToPart) return null;
    return test.reading[restrictToPart - 1] ?? null;
  }, [restrictToPart, test.reading]);

  const inRangeStart = restrictedPassage ? restrictedPassage.questionRange[0] : 1;
  const inRangeEnd = restrictedPassage ? restrictedPassage.questionRange[1] : 40;
  const inRangeCount = inRangeEnd - inRangeStart + 1;
  const totalTime = restrictedPassage ? 1200 : 3600;

  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [isPaused, setIsPaused] = useState(false);
  const { isFullscreen, toggleFullscreen } = useExamFocus({ active: !isPaused });

  const [activeQuestion, setActiveQuestion] = useState(inRangeStart);

  // Real CBT behavior: only ONE passage is on screen at a time. Switching
  // parts is a discrete page swap via the Part tabs at the bottom, not a
  // scroll between stacked passages. `visiblePassages` always returns exactly
  // one passage — either the restricted one (when ?part=N is set) or the one
  // containing `activeQuestion`.
  const visiblePassages: ReadingPassage[] = useMemo(() => {
    if (restrictedPassage) return [restrictedPassage];
    for (const passage of test.reading) {
      const [start, end] = passage.questionRange;
      if (activeQuestion >= start && activeQuestion <= end) return [passage];
    }
    return [test.reading[0]];
  }, [restrictedPassage, test.reading, activeQuestion]);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [markedQuestions, setMarkedQuestions] = useState<Record<number, boolean>>({});

  // React Activity preserves state across /reading?part=2 ↔ /reading?part=3,
  // so we snap the active question to the start of the new restricted range
  // whenever the prop changes.
  useEffect(() => {
    setActiveQuestion(inRangeStart);
  }, [inRangeStart]);

  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [resultsOpen, setResultsOpen] = useState(false);

  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [fontSize, setFontSize] = useState<"sm" | "base" | "lg">("base");
  const [fontFamily, setFontFamily] = useState<"serif" | "sans">("sans");
  // Left pane width as a percentage of the panes container.
  // Driven by the drag handle on the divider; presets in the Settings popover
  // snap it to 50 / 40 / 60. Bounded 25–75 so neither pane can collapse.
  const [leftPercent, setLeftPercent] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const panesContainerRef = useRef<HTMLDivElement>(null);
  const [contrastMode, setContrastMode] = useState<"normal" | "cream" | "contrast">("normal");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [shownWarnings, setShownWarnings] = useState<Set<string>>(new Set());
  const [activeWarning, setActiveWarning] = useState<"yellow" | "red" | null>(null);

  // Highlight selection state
  const [selectedText, setSelectedText] = useState("");
  const [selectedParagraphId, setSelectedParagraphId] = useState("");
  const [selectionCoordinates, setSelectionCoordinates] = useState<{ x: number; y: number } | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const [clickedHighlight, setClickedHighlight] = useState<{
    highlight: Highlight;
    x: number;
    y: number;
  } | null>(null);

  const passageRef = useRef<HTMLDivElement>(null);
  const questionsRef = useRef<HTMLDivElement>(null);
  const questionRefs = useRef<Record<number, HTMLElement | null>>({});
  const passageRefs = useRef<Record<number, HTMLElement | null>>({});

  // Timer
  useEffect(() => {
    if (isPaused || submitted) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isPaused, submitted]);

  // Answer key is empty during the exam (stripped server-side) and filled from
  // POST /api/exams/submit after the server scores the paper.
  const [correctAnswers, setCorrectAnswers] = useState<Record<number, AnswerValue>>({});

  const handleAnswer = useCallback((qNum: number, value: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [qNum]: value }));
  }, []);

  const toggleMark = useCallback((qNum: number) => {
    setMarkedQuestions((prev) => ({ ...prev, [qNum]: !prev[qNum] }));
  }, []);

  const registerQuestionRef = useCallback((qNum: number, el: HTMLElement | null) => {
    questionRefs.current[qNum] = el;
  }, []);

  const scrollToQuestion = useCallback((qNum: number) => {
    const el = questionRefs.current[qNum];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    setActiveQuestion(qNum);

    // Find which passage this question belongs to and scroll passage to it
    for (const passage of test.reading) {
      const [start, end] = passage.questionRange;
      if (qNum >= start && qNum <= end) {
        const pEl = passageRefs.current[passage.number];
        if (pEl) {
          pEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        break;
      }
    }
  }, [test.reading]);

  // Highlights — selection menu
  const handleMouseUp = (e: React.MouseEvent, paragraphId: string) => {
    if (e.detail >= 2) {
      window.getSelection()?.removeAllRanges();
      setSelectionCoordinates(null);
      setSelectedText("");
      setSelectedParagraphId("");
      setClickedHighlight(null);
      return;
    }

    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      const text = selection.toString();
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const container = passageRef.current;
      if (container) {
        const containerRect = container.getBoundingClientRect();
        setSelectedText(text);
        setSelectedParagraphId(paragraphId);
        setNoteMode(false);
        setNoteInput("");
        setClickedHighlight(null);
        setSelectionCoordinates({
          x: Math.max(10, rect.left - containerRect.left + (rect.width / 2) - 80),
          y: rect.top - containerRect.top + container.scrollTop - 48,
        });
      }
    } else {
      setSelectionCoordinates(null);
    }
  };

  const addHighlight = (color: "yellow" | "crimson" | "teal", noteText?: string) => {
    if (!selectedText.trim() || !selectedParagraphId) return;
    const newHl: Highlight = {
      id: Math.random().toString(36).substring(2, 9),
      text: selectedText,
      color,
      paragraphId: selectedParagraphId,
      note: noteText || undefined,
    };
    setHighlights((prev) => [...prev, newHl]);
    setSelectionCoordinates(null);
    setSelectedText("");
    setNoteMode(false);
    setNoteInput("");
    toast.success(noteText ? "Note saved." : "Highlighted.");
  };

  const clearHighlight = (id: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== id));
  };

  const renderTextWithHighlights = (text: string, paragraphId: string) => {
    const pHighlights = highlights.filter((h) => h.paragraphId === paragraphId);
    if (pHighlights.length === 0) return <>{text}</>;

    interface Segment { start: number; end: number; highlight: Highlight }
    const segments: Segment[] = [];
    pHighlights.forEach((hl) => {
      let index = text.indexOf(hl.text);
      while (index !== -1) {
        segments.push({ start: index, end: index + hl.text.length, highlight: hl });
        index = text.indexOf(hl.text, index + 1);
      }
    });
    segments.sort((a, b) => a.start - b.start);
    const nonOverlapping: Segment[] = [];
    let lastEnd = 0;
    for (const seg of segments) {
      if (seg.start >= lastEnd) {
        nonOverlapping.push(seg);
        lastEnd = seg.end;
      }
    }

    // Every pushed entry is wrapped in a keyed Fragment so React 19 doesn't
    // warn about un-keyed children when the array mixes raw strings (between
    // highlights) with keyed <span> elements.
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    let pushed = 0;
    const push = (node: React.ReactNode) => {
      nodes.push(
        <React.Fragment key={`hl-frag-${pushed++}`}>{node}</React.Fragment>,
      );
    };
    nonOverlapping.forEach((seg, idx) => {
      if (seg.start > cursor) push(text.slice(cursor, seg.start));
      let cls = "bg-amber-100 dark:bg-amber-950/30 border-b-2 border-amber-400 cursor-pointer";
      if (seg.highlight.color === "crimson") cls = "bg-rose-100 dark:bg-rose-950/30 border-b-2 border-rose-400 cursor-pointer";
      else if (seg.highlight.color === "teal") cls = "bg-emerald-100 dark:bg-emerald-950/30 border-b-2 border-emerald-400 cursor-pointer";
      push(
        <span
          key={`hl-${seg.highlight.id}-${idx}`}
          className={cls}
          onClick={(e) => {
            e.stopPropagation();
            const spanRect = e.currentTarget.getBoundingClientRect();
            const container = passageRef.current;
            if (container) {
              const containerRect = container.getBoundingClientRect();
              setSelectionCoordinates(null);
              setClickedHighlight({
                highlight: seg.highlight,
                x: Math.max(10, spanRect.left - containerRect.left + spanRect.width / 2 - 100),
                y: spanRect.top - containerRect.top + container.scrollTop - 8,
              });
            }
          }}
        >
          {text.slice(seg.start, seg.end)}
          {seg.highlight.note && (
            <span className="ml-0.5 inline-flex items-center"><StickyNote className="w-3 h-3 text-slate-600" /></span>
          )}
        </span>,
      );
      cursor = seg.end;
    });
    if (cursor < text.length) push(text.slice(cursor));
    return <>{nodes}</>;
  };

  // Stats
  const answeredCount = useMemo(() => {
    let count = 0;
    for (let i = inRangeStart; i <= inRangeEnd; i += 1) {
      const v = answers[i];
      if (v === undefined) continue;
      if (typeof v === "string" && v.trim().length === 0) continue;
      if (Array.isArray(v) && v.length === 0) continue;
      count += 1;
    }
    return count;
  }, [answers, inRangeStart, inRangeEnd]);

  const submitExam = async () => {
    // Server-side scoring against the answer key (keys never ship with the exam payload).
    setIsPaused(true);
    try {
      const res = await fetch("/api/exams/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          module: "reading",
          bookId: test.bookId,
          testNumber: test.testNumber,
          answers,
          restrictToPart: restrictedPassage?.number,
          durationSeconds: totalTime - timeLeft,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Submit failed");

      const keyMap: Record<number, AnswerValue> = {};
      if (data.correctAnswers && typeof data.correctAnswers === "object") {
        for (const [k, v] of Object.entries(data.correctAnswers as Record<string, AnswerValue>)) {
          keyMap[Number(k)] = v;
        }
      }
      setCorrectAnswers(keyMap);
      setScore(typeof data.correct === "number" ? data.correct : 0);
      setSubmitted(true);
      setResultsOpen(true);

      if (typeof data.sessionKey === "string") {
        markTestDone(data.sessionKey);
      } else {
        markTestDone(
          `reading:${test.bookId}/test-${test.testNumber}:${restrictedPassage ? `passage-${restrictedPassage.number}` : "full"}`,
        );
      }

      // Notify home dashboards (session already written server-side).
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("get9:session-recorded"));
      }

      const correct = typeof data.correct === "number" ? data.correct : 0;
      const total = typeof data.total === "number" ? data.total : inRangeCount;
      if (restrictedPassage) {
        const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
        toast.success(`Submitted — ${correct}/${total} correct (${pct}% accuracy)`);
      } else {
        const band =
          typeof data.band === "number" ? data.band : rawToBand(correct);
        toast.success(`Submitted — ${correct}/${total} correct (Band ${band.toFixed(1)})`);
      }
    } catch (e) {
      setIsPaused(false);
      toast.error((e as Error).message || "Could not submit exam");
    }
  };

  // Real drag-to-resize on the divider. We attach mousemove/mouseup to the
  // document while dragging so the cursor doesn't escape the handle. Touch
  // handling is included for tablets used in actual IELTS test centres.
  useEffect(() => {
    if (!isDragging) return;
    const container = panesContainerRef.current;
    if (!container) return;

    const update = (clientX: number) => {
      const rect = container.getBoundingClientRect();
      const raw = ((clientX - rect.left) / rect.width) * 100;
      // Clamp 25–75 so neither pane collapses below a usable width.
      setLeftPercent(Math.min(75, Math.max(25, raw)));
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
    // Lock the cursor + disable text selection globally while dragging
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

  // Time warnings — 15 min and 5 min remaining
  useEffect(() => {
    if (submitted || isPaused) return;
    if (timeLeft <= 300 && !shownWarnings.has("red")) {
      setActiveWarning("red");
      setShownWarnings((prev) => new Set([...prev, "red"]));
    } else if (timeLeft <= 900 && !shownWarnings.has("yellow")) {
      setActiveWarning("yellow");
      setShownWarnings((prev) => new Set([...prev, "yellow"]));
    }
  }, [timeLeft, shownWarnings, submitted, isPaused]);

  const getThemeClasses = () => {
    if (contrastMode === "cream") {
      return "bg-[#faf6ee] text-[#2e2520]";
    }
    if (contrastMode === "contrast") {
      return "bg-[#0b0b0b] text-[#f0f0f0]";
    }
    return "bg-background text-foreground";
  };

  const fontSizeClass =
    fontSize === "sm" ? "text-sm" : fontSize === "lg" ? "text-base" : "text-base";

  const rightPercent = 100 - leftPercent;

  const currentPassage: ReadingPassage = useMemo(() => {
    if (restrictedPassage) return restrictedPassage;
    for (const passage of test.reading) {
      const [start, end] = passage.questionRange;
      if (activeQuestion >= start && activeQuestion <= end) return passage;
    }
    return test.reading[0];
  }, [activeQuestion, test.reading, restrictedPassage]);

  // Which numbers belong to the active passage — needed for the "Part N" tag
  // at the bottom-left of the navigator strip.
  const activePartLabel = `Part ${currentPassage.number}`;

  return (
    <div className={`flex flex-col h-screen overflow-hidden font-sans ${getThemeClasses()}`}>
      {/* TOP BAR — slate-only chrome */}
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
              IELTS Academic Reading
            </span>
            <h2 className="text-xs font-semibold tracking-tight text-slate-900">
              {test.bookId.replace("-", " ").replace(/\b\w/g, (c) => c.toUpperCase())} · Test {test.testNumber}
              {restrictedPassage && (
                <span className="ml-1.5 font-mono font-normal text-[10px] uppercase tracking-widest text-slate-600">
                  · Passage {restrictedPassage.number}
                </span>
              )}
            </h2>
          </div>
        </div>

        {/* TIMER — center */}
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
            <Clock className="h-3.5 w-3.5" />
            <span className="text-sm">{formatTime(timeLeft)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-slate-500">
            {answeredCount}/{inRangeCount} answered
          </span>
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

      {/* PART BANNER — soft cream/gray panel above the two panes */}
      <div className="shrink-0 px-3 pt-3 bg-white">
        <div className="rounded-md bg-[#f4efe6] border border-[#e7dfce] px-5 py-3">
          <div className="flex items-baseline gap-3 flex-wrap">
            <h3 className="text-base font-semibold tracking-tight text-slate-900">
              Part {currentPassage.number}
            </h3>
            <p className="text-sm text-slate-700 leading-snug">
              Read the text and answer questions {currentPassage.questionRange[0]}&ndash;{currentPassage.questionRange[1]}.
            </p>
          </div>
        </div>
      </div>

      {/* Time warning banner */}
      {activeWarning && (
        <div
          className={cn(
            "shrink-0 px-4 py-2 flex items-center gap-2 text-xs font-medium border-b",
            activeWarning === "red"
              ? "bg-rose-50 border-rose-200 text-rose-700"
              : "bg-amber-50 border-amber-200 text-amber-700",
          )}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>
            {activeWarning === "red"
              ? "Less than 5 minutes remaining — complete your answers now."
              : "Less than 15 minutes remaining."}
          </span>
          <button
            onClick={() => setActiveWarning(null)}
            className="ml-auto opacity-60 hover:opacity-100"
            aria-label="Dismiss warning"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MAIN — two panes with a draggable divider */}
      <div
        ref={panesContainerRef}
        className="flex-1 flex overflow-hidden relative bg-white"
      >
        {/* PASSAGE PANE */}
        <div
          ref={passageRef}
          style={{ width: `${leftPercent}%` }}
          className={cn(
            "flex flex-col h-full relative overflow-y-auto",
            !isDragging && "transition-[width] duration-150",
          )}
        >
          {/* Selection menu */}
          {selectionCoordinates && (
            <div
              className="absolute bg-white border border-slate-200 shadow-lg rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 z-40"
              style={{ top: `${selectionCoordinates.y}px`, left: `${selectionCoordinates.x}px` }}
              onMouseDown={(e) => e.preventDefault()}
            >
              {noteMode ? (
                <>
                  <StickyNote className="w-3 h-3 text-slate-500 shrink-0" />
                  <input
                    autoFocus
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") addHighlight("yellow", noteInput || undefined);
                      if (e.key === "Escape") { setNoteMode(false); setNoteInput(""); }
                    }}
                    placeholder="Type a note…"
                    className="text-[11px] w-40 border border-slate-200 rounded px-1.5 py-0.5 outline-none focus:border-slate-400 bg-white"
                  />
                  <span className="w-px h-4 bg-slate-200 shrink-0" />
                  <button onClick={() => addHighlight("yellow", noteInput || undefined)} className="w-4 h-4 rounded-full bg-amber-400 border border-amber-500 hover:scale-125 transition-transform shrink-0" title="Save as yellow" />
                  <button onClick={() => addHighlight("crimson", noteInput || undefined)} className="w-4 h-4 rounded-full bg-rose-400 border border-rose-500 hover:scale-125 transition-transform shrink-0" title="Save as red" />
                  <button onClick={() => addHighlight("teal", noteInput || undefined)} className="w-4 h-4 rounded-full bg-emerald-400 border border-emerald-500 hover:scale-125 transition-transform shrink-0" title="Save as teal" />
                  <button onClick={() => { setNoteMode(false); setNoteInput(""); }} className="ml-0.5 text-slate-400 hover:text-slate-700 transition-colors" title="Cancel">
                    <X className="w-3 h-3" />
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => addHighlight("yellow")} className="w-4 h-4 rounded-full bg-amber-400 border border-amber-500 hover:scale-125 transition-transform" title="Yellow highlight" />
                  <button onClick={() => addHighlight("crimson")} className="w-4 h-4 rounded-full bg-rose-400 border border-rose-500 hover:scale-125 transition-transform" title="Red highlight" />
                  <button onClick={() => addHighlight("teal")} className="w-4 h-4 rounded-full bg-emerald-400 border border-emerald-500 hover:scale-125 transition-transform" title="Teal highlight" />
                  <span className="w-px h-4 bg-slate-200" />
                  <button
                    onClick={() => setNoteMode(true)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900 transition-colors"
                  >
                    <StickyNote className="w-3 h-3" />
                    Note
                  </button>
                </>
              )}
            </div>
          )}

          {/* Clicked-highlight popover */}
          {clickedHighlight && (
            <div
              className="absolute bg-white border border-slate-200 shadow-lg rounded-lg z-40 min-w-[160px] max-w-[240px]"
              style={{ top: `${clickedHighlight.y}px`, left: `${clickedHighlight.x}px` }}
              onMouseDown={(e) => e.preventDefault()}
            >
              {clickedHighlight.highlight.note && (
                <div className="px-3 pt-2.5 pb-2 border-b border-slate-100">
                  <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wider mb-1">Note</p>
                  <p className="text-xs text-slate-800 leading-snug">{clickedHighlight.highlight.note}</p>
                </div>
              )}
              <div className="flex items-center gap-1 px-2 py-1.5">
                <button
                  onClick={() => { clearHighlight(clickedHighlight.highlight.id); setClickedHighlight(null); }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 rounded-md px-2 py-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
                <span className="w-px h-4 bg-slate-200 shrink-0" />
                <button
                  onClick={() => setClickedHighlight(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-md transition-colors"
                  title="Close"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          <div className={`px-8 md:px-12 py-6 ${fontSizeClass} ${fontFamily === "serif" ? "font-serif" : "font-sans"}`}>
            {visiblePassages.map((passage) => (
              <section
                key={passage.number}
                ref={(el) => { passageRefs.current[passage.number] = el; }}
                className="space-y-5 max-w-2xl mx-auto"
              >
                <header className="space-y-1.5">
                  <h1 className="font-serif text-xl font-bold tracking-tight text-slate-900 leading-tight">
                    {passage.title}
                  </h1>
                  {passage.subtitle && (
                    <p className="text-sm italic text-slate-500 leading-relaxed">
                      {passage.subtitle}
                    </p>
                  )}
                </header>

                <div className="space-y-4">
                  {passage.paragraphs.length === 0 ? (
                    <p className="text-sm text-slate-400 italic">
                      Passage text is not available for this section.
                    </p>
                  ) : (
                    passage.paragraphs.filter((para) => {
                      const t = para.text?.trim() ?? "";
                      // Strip OCR artifacts that leak into passage content from the PDF:
                      // exam-time instructions ("You should spend about…") and short
                      // page-header debris ("Test4", "READING", etc.).
                      if (/^(you|yoi)\s+shou[/l]?d?\s+spend\s+about/i.test(t)) return false;
                      if (t.length <= 8 && /^(test\s*\d+|reading|r\s*e\s*[a-z])/i.test(t)) return false;
                      return true;
                    }).map((para, idx) => {
                      const paraId = `p${passage.number}-${idx}`;
                      const isHeading = para.label && para.label.length > 2;
                      return (
                        <div
                          key={paraId}
                          id={paraId}
                          onMouseUp={(e) => handleMouseUp(e, paraId)}
                          className={isHeading ? "flex flex-col gap-0.5" : "flex gap-3"}
                        >
                          {isHeading ? (
                            <p className="font-bold text-slate-900 leading-snug">
                              {para.label}
                            </p>
                          ) : para.label ? (
                            <span className="shrink-0 w-6 h-6 flex items-center justify-center font-serif font-bold text-slate-900 text-sm">
                              {para.label}
                            </span>
                          ) : null}
                          <p className="flex-1 leading-[1.85] text-justify text-slate-900/95">
                            {renderTextWithHighlights(para.text, paraId)}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>

        {/* DIVIDER — actually draggable */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-valuenow={Math.round(leftPercent)}
          aria-valuemin={25}
          aria-valuemax={75}
          tabIndex={0}
          onMouseDown={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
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
          {/* Wider invisible hit area on either side of the 1px divider line */}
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

        {/* QUESTIONS PANE */}
        <div
          ref={questionsRef}
          style={{ width: `${rightPercent}%` }}
          className={cn(
            "flex flex-col h-full relative overflow-y-auto",
            !isDragging && "transition-[width] duration-150",
          )}
        >
          <div className="flex-1 overflow-y-auto px-8 md:px-10 py-6 space-y-8 pb-24">
            {/* Question groups per passage */}
            {visiblePassages.map((passage) => {
              const paraLabels = passage.paragraphs
                .map((p) => p.label)
                .filter((l): l is string => !!l);
              return (
                <div key={passage.number} className="space-y-8 max-w-2xl">
                  {passage.groups.map((group, gi) => (
                    <QuestionRenderer
                      key={`${passage.number}-${gi}`}
                      group={group}
                      answers={answers}
                      onAnswer={handleAnswer}
                      markedQuestions={markedQuestions}
                      onToggleMark={toggleMark}
                      activeQuestion={activeQuestion}
                      setActiveQuestion={setActiveQuestion}
                      registerQuestionRef={registerQuestionRef}
                      submitted={submitted}
                      correctAnswers={correctAnswers}
                      paragraphLabels={paraLabels.length > 0 ? paraLabels : undefined}
                      adminSlotId={slotId(test.bookId, test.testNumber, "diagram", passage.number)}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* BOTTOM NAV STRIP — Part tabs · current part's number strip · prev/next · submit */}
      <footer className="border-t border-slate-200 bg-white shrink-0 z-20">
        <div className="flex items-center gap-3 px-4 py-2.5 min-h-[44px]">
          {/* Part tabs — only render in unrestricted mode; restricted mode is locked */}
          {!restrictedPassage && (
            <div className="flex items-stretch h-7 shrink-0 rounded-md border border-slate-200 overflow-hidden bg-slate-50">
              {test.reading.map((p) => {
                const isActive = currentPassage.number === p.number;
                return (
                  <button
                    key={p.number}
                    onClick={() => scrollToQuestion(p.questionRange[0])}
                    className={cn(
                      "px-2.5 inline-flex items-center text-[11px] font-semibold transition-colors",
                      isActive
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-900 hover:bg-white/50",
                    )}
                    title={`Part ${p.number} · Q${p.questionRange[0]}–${p.questionRange[1]}`}
                  >
                    Part {p.number}
                  </button>
                );
              })}
            </div>
          )}
          {restrictedPassage && (
            <span className="text-xs font-semibold text-slate-700 shrink-0">
              {activePartLabel}
            </span>
          )}

          {/* Question number strip — all parts in full mode, current part only in restricted mode */}
          <div className="flex-1 overflow-x-auto">
            <div className="flex items-stretch h-7">
              {(restrictedPassage ? [currentPassage] : test.reading).map((passage, passageIdx) => (
                <React.Fragment key={passage.number}>
                  {passageIdx > 0 && (
                    <span className="flex items-center px-1">
                      <span className="w-px h-4 bg-slate-300" aria-hidden />
                    </span>
                  )}
                  {!restrictedPassage && (
                    <span className="inline-flex items-center px-1 text-[9px] font-bold uppercase tracking-wider text-slate-400 font-mono shrink-0 select-none">
                      P{passage.number}
                    </span>
                  )}
                  {Array.from(
                    { length: passage.questionRange[1] - passage.questionRange[0] + 1 },
                    (_, i) => passage.questionRange[0] + i,
                  ).map((qNum, idx) => {
                    const v = answers[qNum];
                    const hasAnswer =
                      v !== undefined &&
                      ((typeof v === "string" && v.trim().length > 0) ||
                        (Array.isArray(v) && v.length > 0));
                    const isMarked = !!markedQuestions[qNum];
                    const isCurrent = activeQuestion === qNum;
                    const isWrong = submitted && !isAnswerCorrect(answers[qNum], correctAnswers[qNum]);

                    let textCls = "text-slate-400";
                    if (isCurrent) {
                      textCls = "text-rose-600 font-semibold";
                    } else if (submitted) {
                      textCls = isWrong ? "text-rose-600" : "text-slate-700";
                    } else if (hasAnswer) {
                      textCls = "text-slate-900 font-medium";
                    }

                    return (
                      <React.Fragment key={qNum}>
                        {idx > 0 && <span className="w-px bg-slate-200 my-1" aria-hidden />}
                        <button
                          onClick={() => scrollToQuestion(qNum)}
                          className={`relative px-2 inline-flex items-center justify-center text-[11px] font-mono shrink-0 hover:bg-slate-50 transition-colors ${textCls}`}
                          title={`Question ${qNum}${isMarked ? " (flagged for review)" : ""}`}
                        >
                          {qNum}
                          {isMarked && (
                            <span className="absolute top-0.5 right-0 w-1.5 h-1.5 rounded-full bg-amber-400 border border-white" />
                          )}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Prev / Next */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => scrollToQuestion(Math.max(inRangeStart, activeQuestion - 1))}
              disabled={activeQuestion === inRangeStart}
              className="h-8 w-8 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
              title="Previous question"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => scrollToQuestion(Math.min(inRangeEnd, activeQuestion + 1))}
              disabled={activeQuestion === inRangeEnd}
              className="h-8 w-8 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
              title="Next question"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {/* SUBMIT — red checkmark (one of two reds on screen) */}
            {submitted ? (
              <button
                onClick={() => setResultsOpen(true)}
                className="h-8 w-8 ml-1 rounded-md border border-rose-500 bg-white text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors"
                title="View results"
              >
                <Check className="h-4 w-4" strokeWidth={2.5} />
              </button>
            ) : (
              <button
                onClick={() => setSubmitConfirmOpen(true)}
                className="h-8 w-8 ml-1 rounded-md bg-rose-500 text-white hover:bg-rose-600 inline-flex items-center justify-center transition-colors"
                title="Submit exam"
              >
                <Check className="h-4 w-4" strokeWidth={2.5} />
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Pause overlay */}
      {isPaused && !submitted && (
        <div className="absolute inset-0 bg-white/80 backdrop-blur-xl z-40 flex flex-col justify-center items-center p-6 text-center">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-2xl space-y-5">
            <div className="flex justify-center">
              <div className="w-12 h-12 bg-slate-100 border border-slate-300 rounded-full flex items-center justify-center text-slate-700">
                <Pause className="w-5 h-5" />
              </div>
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-medium tracking-tight">Exam paused</h3>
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

      {/* Settings dialog */}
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
              Customize text and layout for this session.
            </Dialog.Description>

            <div className="mt-5 space-y-4">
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
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Typeface</label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(["serif", "sans"] as const).map((f) => (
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
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Theme</label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(["normal", "cream", "contrast"] as const).map((c) => (
                    <button
                      key={c}
                      onClick={() => setContrastMode(c)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        contrastMode === c ? "bg-white shadow-xs text-slate-900" : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {c === "normal" ? "Default" : c === "cream" ? "Sepia" : "Dark"}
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
            </div>

            <Button onClick={() => setSettingsOpen(false)} className="mt-5 w-full">
              Done
            </Button>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Submit confirmation dialog */}
      <Dialog.Root open={submitConfirmOpen} onOpenChange={setSubmitConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl outline-none">
            <Dialog.Title className="text-base font-semibold tracking-tight">
              Submit test?
            </Dialog.Title>
            <Dialog.Description className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {inRangeCount - answeredCount > 0 ? (
                <>
                  You have{" "}
                  <span className="font-semibold text-rose-600">
                    {inRangeCount - answeredCount}{" "}
                    {inRangeCount - answeredCount === 1 ? "question" : "questions"} unanswered
                  </span>
                  . This action cannot be undone.
                </>
              ) : (
                "All questions answered. This action cannot be undone."
              )}
            </Dialog.Description>
            {Object.values(markedQuestions).filter(Boolean).length > 0 && (
              <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {Object.values(markedQuestions).filter(Boolean).length} question
                {Object.values(markedQuestions).filter(Boolean).length > 1 ? "s" : ""} still flagged for review.
              </p>
            )}
            <div className="mt-5 flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setSubmitConfirmOpen(false)}
              >
                Go back
              </Button>
              <Button
                className="flex-1 bg-rose-500 hover:bg-rose-600 text-white border-0"
                onClick={() => {
                  setSubmitConfirmOpen(false);
                  submitExam();
                }}
              >
                Submit
              </Button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Results dialog */}
      <Dialog.Root open={resultsOpen} onOpenChange={setResultsOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl outline-none max-h-[85vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setResultsOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            <Dialog.Title className="text-base font-semibold tracking-tight">
              Reading results
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-[11px] text-slate-500">
              {restrictedPassage
                ? `Single-passage practice (Passage ${restrictedPassage.number}) — band conversion requires the full test.`
                : "Academic Reading scoring (raw correct → IELTS band)."}
            </Dialog.Description>

            {score !== null && (
              <div className="mt-5 space-y-4">
                <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-300 bg-slate-50">
                  <div className="flex flex-col items-center justify-center w-20 h-20 rounded-xl bg-white border border-slate-200">
                    <span className="text-[10px] font-mono uppercase text-slate-500">Raw</span>
                    <span className="text-2xl font-bold text-slate-900 font-mono">
                      {score}/{restrictedPassage ? inRangeCount : 40}
                    </span>
                  </div>
                  {restrictedPassage ? (
                    <div className="flex flex-col items-center justify-center w-20 h-20 rounded-xl bg-slate-800 text-white">
                      <span className="text-[10px] font-mono uppercase opacity-80">Acc.</span>
                      <span className="text-2xl font-bold font-mono">
                        {Math.round((score / inRangeCount) * 100)}%
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center w-20 h-20 rounded-xl bg-slate-800 text-white">
                      <span className="text-[10px] font-mono uppercase opacity-80">Band</span>
                      <span className="text-2xl font-bold font-mono">{rawToBand(score).toFixed(1)}</span>
                    </div>
                  )}
                  <div className="flex-1 space-y-1 text-[11px] text-slate-700">
                    <p className="font-medium">
                      <Activity className="inline w-3 h-3 mr-1 text-slate-700" />
                      Time used: {formatTime(totalTime - timeLeft)}
                    </p>
                    <p>Marked for review: {Object.values(markedQuestions).filter(Boolean).length}</p>
                    <p>Unanswered: {inRangeCount - answeredCount}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-[10px] uppercase font-bold tracking-widest text-slate-500">
                    Per-question breakdown
                  </h4>
                  <div className="grid grid-cols-8 gap-1.5">
                    {Array.from({ length: inRangeCount }, (_, i) => inRangeStart + i).map((qNum) => {
                      const ok = isAnswerCorrect(answers[qNum], correctAnswers[qNum]);
                      return (
                        <button
                          key={qNum}
                          onClick={() => {
                            setResultsOpen(false);
                            setTimeout(() => scrollToQuestion(qNum), 100);
                          }}
                          className={`h-7 rounded-md text-[11px] font-mono font-semibold border transition-all ${
                            ok
                              ? "border-slate-300 bg-slate-50 text-slate-700"
                              : "border-rose-300 bg-rose-50 text-rose-700"
                          }`}
                          title={`Q${qNum}: ${ok ? "Correct" : "Incorrect"}`}
                        >
                          {qNum}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Button onClick={() => setResultsOpen(false)} className="w-full">
                  Close & review answers
                </Button>
              </div>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
