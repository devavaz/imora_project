"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import { toast } from "@/lib/toast";
import { listeningRawToBand as rawToBand } from "@/lib/ielts-bands";
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Headphones,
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
import { markTestDone } from "@/lib/completed-tests";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { slotId } from "@/data/cambridge/asset-slots";
import { useAuth } from "@/context/AuthContext";
import type {
  CambridgeTest,
  ListeningSection,
} from "@/data/cambridge/types";

import {
  QuestionRenderer,
  isAnswerCorrect,
  type AnswerValue,
} from "../reading/reading-questions";

interface ListeningExamProps {
  test: CambridgeTest;
  restrictToSection?: 1 | 2 | 3 | 4;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

function sectionNumberFor(qNum: number, test: CambridgeTest): 1 | 2 | 3 | 4 {
  for (const section of test.listening) {
    const [start, end] = section.questionRange;
    if (qNum >= start && qNum <= end) return section.number;
  }
  return 1;
}

function mapImageUrlFor(test: CambridgeTest, section: ListeningSection): string {
  // Prefer an explicit (admin-overridable) image, else derive from the audio path.
  if (section.imageUrl) return section.imageUrl;
  // Falls back to a constructed path if audioUrl is missing.
  const fromAudio = section.audioUrl?.replace(/\.mp3$/i, "-map.png");
  if (fromAudio) return fromAudio;
  return `/cambridge/${test.bookId}/test-${test.testNumber}/listening-section-${section.number}-map.png`;
}

export function ListeningExam({ test, restrictToSection }: ListeningExamProps) {
  const { user } = useAuth();
  const testsHubHref = useTestsHubHref();
  const restrictedSection: ListeningSection | null = useMemo(() => {
    if (!restrictToSection) return null;
    return test.listening.find((s) => s.number === restrictToSection) ?? null;
  }, [restrictToSection, test.listening]);

  const visibleSections: ListeningSection[] = useMemo(() => {
    return restrictedSection ? [restrictedSection] : test.listening;
  }, [restrictedSection, test.listening]);

  const inRangeStart = restrictedSection ? restrictedSection.questionRange[0] : 1;
  const inRangeEnd = restrictedSection ? restrictedSection.questionRange[1] : 40;
  const inRangeCount = inRangeEnd - inRangeStart + 1;
  const totalTime = restrictedSection ? 600 : 1800;

  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [isPaused, setIsPaused] = useState(false);
  const { isFullscreen, toggleFullscreen } = useExamFocus({ active: !isPaused });

  const [activeSection, setActiveSection] = useState<1 | 2 | 3 | 4>(
    restrictedSection ? restrictedSection.number : 1,
  );
  const [activeQuestion, setActiveQuestion] = useState(inRangeStart);
  const [pendingScrollTo, setPendingScrollTo] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [markedQuestions, setMarkedQuestions] = useState<Record<number, boolean>>({});

  // Next 16 + React Activity preserves component state across route changes.
  // Without these effects, switching from /listening?part=2 → /listening?part=3
  // would leave activeSection stuck on 2 because the component never unmounts.
  useEffect(() => {
    if (restrictToSection) setActiveSection(restrictToSection);
  }, [restrictToSection]);

  useEffect(() => {
    setActiveQuestion(inRangeStart);
  }, [inRangeStart]);

  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [resultsOpen, setResultsOpen] = useState(false);

  const [fontSize, setFontSize] = useState<"sm" | "base" | "lg">("base");
  const [fontFamily, setFontFamily] = useState<"serif" | "sans">("sans");
  const [contrastMode, setContrastMode] = useState<"normal" | "cream" | "contrast">("normal");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [shownWarnings, setShownWarnings] = useState<Set<string>>(new Set());
  const [activeWarning, setActiveWarning] = useState<"yellow" | "red" | null>(null);

  const [audioErrored, setAudioErrored] = useState<Record<number, boolean>>({});
  const [transcriptOpen, setTranscriptOpen] = useState<Record<number, boolean>>({});

  const audioRef = useRef<HTMLAudioElement>(null);
  const questionsScrollRef = useRef<HTMLDivElement>(null);
  const questionRefs = useRef<Record<number, HTMLElement | null>>({});

  // Timer
  useEffect(() => {
    if (isPaused || submitted) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isPaused, submitted]);

  // When section changes, reset audio
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    try {
      el.pause();
      el.currentTime = 0;
      el.load();
    } catch {
      // ignore
    }
  }, [activeSection]);

  // Stop audio when the page is no longer visible.
  //
  // Two triggers needed because Next 16 with `cacheComponents: true` enables
  // React Activity — navigating to another route does NOT unmount this
  // component; it just hides it. Without explicit handling, the <audio>
  // element keeps playing in the background.
  //
  // 1. visibilitychange — fires on tab switch, OS lock, browser background,
  //    and (per React docs) when Activity transitions a tree to "hidden".
  // 2. The effect's cleanup function — fires when the component is genuinely
  //    unmounted (e.g. full-page reload) or when Activity tears it down.
  useEffect(() => {
    // Capture the element now — audioRef.current may already be null by the
    // time the cleanup runs.
    const audio = audioRef.current;
    const pauseIfHidden = () => {
      if (document.visibilityState === "hidden") {
        audioRef.current?.pause();
      }
    };
    document.addEventListener("visibilitychange", pauseIfHidden);
    return () => {
      document.removeEventListener("visibilitychange", pauseIfHidden);
      audio?.pause();
    };
  }, []);

  // Keys + transcripts arrive only after POST /api/exams/submit
  // (stripped from the exam page payload).
  const [correctAnswers, setCorrectAnswers] = useState<Record<number, AnswerValue>>({});
  const [reviewTranscripts, setReviewTranscripts] = useState<Record<number, string>>({});

  const currentSection: ListeningSection = useMemo(() => {
    return test.listening.find((s) => s.number === activeSection) ?? test.listening[0];
  }, [activeSection, test.listening]);

  const handleAnswer = useCallback((qNum: number, value: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [qNum]: value }));
  }, []);

  const toggleMark = useCallback((qNum: number) => {
    setMarkedQuestions((prev) => ({ ...prev, [qNum]: !prev[qNum] }));
  }, []);

  const registerQuestionRef = useCallback((qNum: number, el: HTMLElement | null) => {
    questionRefs.current[qNum] = el;
  }, []);

  const jumpToSection = useCallback((n: 1 | 2 | 3 | 4) => {
    if (restrictedSection && n !== restrictedSection.number) return;
    setActiveSection(n);
    const target = test.listening.find((s) => s.number === n);
    if (target) {
      const firstQ = target.questionRange[0];
      setActiveQuestion(firstQ);
    }
    // Scroll questions pane to top
    if (questionsScrollRef.current) {
      questionsScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [test.listening, restrictedSection]);

  const scrollToQuestion = useCallback((qNum: number) => {
    const desiredSection = sectionNumberFor(qNum, test);
    if (restrictedSection && desiredSection !== restrictedSection.number) return;
    if (desiredSection !== activeSection) {
      // Defer the scroll until after React commits the new section so the
      // question ref is mounted. A fixed setTimeout(60) was flaky on slower
      // devices; an effect keyed on [activeSection, pendingScrollTo] retries
      // via rAF if the ref isn't ready yet.
      setActiveSection(desiredSection);
      setPendingScrollTo(qNum);
    } else {
      const el = questionRefs.current[qNum];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      setActiveQuestion(qNum);
    }
  }, [activeSection, test, restrictedSection]);

  // Resolve a pending cross-section scroll once the target section has
  // rendered. If the ref still isn't attached on first paint we retry on the
  // next two animation frames before giving up.
  useEffect(() => {
    if (pendingScrollTo === null) return;
    const target = pendingScrollTo;
    let attempts = 0;
    let raf = 0;
    const tryScroll = () => {
      const el = questionRefs.current[target];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setActiveQuestion(target);
        setPendingScrollTo(null);
        return;
      }
      if (attempts < 2) {
        attempts += 1;
        raf = requestAnimationFrame(tryScroll);
      } else {
        // Give up after a couple of frames — at least sync the active marker.
        setActiveQuestion(target);
        setPendingScrollTo(null);
      }
    };
    raf = requestAnimationFrame(tryScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [activeSection, pendingScrollTo]);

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
    setIsPaused(true);
    try {
      const res = await fetch("/api/exams/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          module: "listening",
          bookId: test.bookId,
          testNumber: test.testNumber,
          answers,
          restrictToSection: restrictedSection?.number,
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

      // Transcripts are omitted from the page payload; attach post-submit only.
      const txMap: Record<number, string> = {};
      if (data.transcripts && typeof data.transcripts === "object") {
        for (const [k, v] of Object.entries(data.transcripts as Record<string, unknown>)) {
          if (typeof v === "string" && v) txMap[Number(k)] = v;
        }
      }
      setReviewTranscripts(txMap);

      setScore(typeof data.correct === "number" ? data.correct : 0);
      setSubmitted(true);
      setResultsOpen(true);

      if (typeof data.sessionKey === "string") {
        markTestDone(data.sessionKey);
      } else {
        markTestDone(
          `listening:${test.bookId}/test-${test.testNumber}:${restrictedSection ? `section-${restrictedSection.number}` : "full"}`,
        );
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("get9:session-recorded"));
      }

      const correct = typeof data.correct === "number" ? data.correct : 0;
      const total = typeof data.total === "number" ? data.total : inRangeCount;
      if (restrictedSection) {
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

  const bookLabel = test.bookId
    .replace("-", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const activeSectionLabel = `Section ${currentSection.number}`;

  return (
    <div className={`flex flex-col h-screen overflow-hidden font-sans ${getThemeClasses()}`}>
      {/* TOP BAR — slate-only chrome (matches reading) */}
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
              IELTS Academic Listening
            </span>
            <h2 className="text-xs font-semibold tracking-tight text-slate-900">
              {bookLabel} · Test {test.testNumber}
              {restrictedSection && (
                <span className="ml-1.5 font-mono font-normal text-[10px] uppercase tracking-widest text-slate-600">
                  · Section {restrictedSection.number}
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
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </header>

      {/* SECTION BANNER — soft cream/gray panel (matches reading) */}
      <div className="shrink-0 px-3 pt-3 bg-white">
        <div className="rounded-md bg-[#f4efe6] border border-[#e7dfce] px-5 py-3">
          <div className="flex items-baseline gap-3 flex-wrap">
            <h3 className="text-base font-semibold tracking-tight text-slate-900">
              Section {currentSection.number}
            </h3>
            <p className="text-sm text-slate-700 leading-snug">
              Listen and answer questions {currentSection.questionRange[0]}&ndash;{currentSection.questionRange[1]}.
              {currentSection.context && <span className="text-slate-600"> {currentSection.context}</span>}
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

      {/* AUDIO STRIP — between banner and questions */}
      <div className="border-b border-slate-200 bg-white px-3 py-3 shrink-0 z-20">
        <div className="max-w-5xl mx-auto flex items-center gap-3">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-slate-100 border border-slate-200 text-slate-700 shrink-0">
            <Headphones className="w-4 h-4" />
          </span>
          {audioErrored[currentSection.number] ? (
            <div className="flex-1 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {user ? (
                <span>Audio unavailable for this section. You can still answer the questions and review the transcript after submission.</span>
              ) : (
                <span>
                  <Link href="/login" className="font-semibold underline underline-offset-2 hover:text-amber-900">Sign in</Link>
                  {" "}to listen to this section. You can still answer the questions and review the transcript after submission.
                </span>
              )}
            </div>
          ) : (
            <audio
              ref={audioRef}
              key={currentSection.audioUrl}
              src={resolveCambridgeAsset(currentSection.audioUrl)}
              controls
              preload="metadata"
              onError={() =>
                setAudioErrored((prev) => ({ ...prev, [currentSection.number]: true }))
              }
              onEnded={() => {
                if (!restrictedSection && activeSection < 4) {
                  const next = (activeSection + 1) as 1 | 2 | 3 | 4;
                  toast.success(`Moving to Section ${next}`);
                  setTimeout(() => jumpToSection(next), 800);
                }
              }}
              className="flex-1 h-9 rounded-md"
            >
              Your browser does not support the audio element.
            </audio>
          )}
        </div>
      </div>

      {/* MAIN — single pane for the active section */}
      <div className="flex-1 flex overflow-hidden relative bg-white">
        <div
          ref={questionsScrollRef}
          className={`w-full flex flex-col h-full relative overflow-y-auto`}
        >
          <div
            className={`px-4 md:px-6 lg:px-8 py-6 space-y-6 pb-24 max-w-5xl mx-auto w-full ${fontSizeClass} ${
              fontFamily === "serif" ? "font-serif" : "font-sans"
            }`}
          >
            {/* Question groups for the current section only */}
            <div className="space-y-8">
              {currentSection.groups.map((group, gi) => (
                <QuestionRenderer
                  key={`${currentSection.number}-${gi}`}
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
                  mapImageUrl={resolveCambridgeAsset(mapImageUrlFor(test, currentSection))}
                  adminSlotId={slotId(test.bookId, test.testNumber, "map", currentSection.number)}
                />
              ))}
            </div>

            {/* Transcript (post-submit only) */}
            {submitted && (
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-slate-500 font-mono">
                  Transcripts (review)
                </h3>
                {visibleSections.map((section) => {
                  const open = !!transcriptOpen[section.number];
                  return (
                    <div
                      key={section.number}
                      className="rounded-md border border-slate-200 bg-white overflow-hidden"
                    >
                      <button
                        onClick={() =>
                          setTranscriptOpen((prev) => ({
                            ...prev,
                            [section.number]: !prev[section.number],
                          }))
                        }
                        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                      >
                        <span className="text-xs font-semibold">
                          <span className="font-mono text-slate-700 mr-2">
                            Section {section.number}
                          </span>
                          <span className="text-slate-500 font-normal">
                            ({section.questionRange[0]}–{section.questionRange[1]}) · {section.context}
                          </span>
                        </span>
                        {open ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                      {open && (
                        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/50 text-base leading-[1.85] whitespace-pre-line text-slate-800 font-serif">
                          {reviewTranscripts[section.number] ||
                            section.transcript ||
                            "Transcript unavailable."}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM NAV STRIP */}
      <footer className="border-t border-slate-200 bg-white shrink-0 z-20">
        <div className="flex items-center gap-3 px-4 py-2.5 min-h-[44px]">
          {/* Section tabs (full mode) or static label (restricted mode) */}
          {!restrictedSection ? (
            <div className="flex items-stretch h-7 shrink-0 rounded-md border border-slate-200 overflow-hidden bg-slate-50">
              {test.listening.map((s) => {
                const isActive = s.number === activeSection;
                return (
                  <button
                    key={s.number}
                    onClick={() => jumpToSection(s.number)}
                    className={cn(
                      "px-2.5 inline-flex items-center text-[11px] font-semibold transition-colors",
                      isActive
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-900 hover:bg-white/50",
                    )}
                    title={`Section ${s.number} · Q${s.questionRange[0]}–${s.questionRange[1]}`}
                  >
                    Section {s.number}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-xs font-semibold text-slate-700 shrink-0">
              {activeSectionLabel}
            </span>
          )}

          {/* Question number strip — all sections in full mode, current section in restricted mode */}
          <div className="flex-1 overflow-x-auto">
            <div className="flex items-stretch h-7">
              {(restrictedSection ? [currentSection] : test.listening).map((section, sectionIdx) => (
                <React.Fragment key={section.number}>
                  {sectionIdx > 0 && (
                    <span className="flex items-center px-1">
                      <span className="w-px h-4 bg-slate-300" aria-hidden />
                    </span>
                  )}
                  {!restrictedSection && (
                    <span className="inline-flex items-center px-1 text-[9px] font-bold uppercase tracking-wider text-slate-400 font-mono shrink-0 select-none">
                      S{section.number}
                    </span>
                  )}
                  {Array.from(
                    { length: section.questionRange[1] - section.questionRange[0] + 1 },
                    (_, i) => section.questionRange[0] + i,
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
                          title={`Section ${section.number} · Q${qNum}${isMarked ? " (flagged for review)" : ""}`}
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

          {/* Prev / Next / Submit */}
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

            {/* SUBMIT — red checkmark */}
            {submitted ? (
              <button
                onClick={() => setResultsOpen(true)}
                className="h-8 px-3 ml-1 rounded-md border border-rose-500 bg-white text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1.5 transition-colors text-xs font-semibold"
                title="View results"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                Results
              </button>
            ) : (
              <button
                onClick={() => setSubmitConfirmOpen(true)}
                className="h-8 px-3 ml-1 rounded-md bg-rose-500 text-white hover:bg-rose-600 inline-flex items-center gap-1.5 transition-colors text-xs font-semibold"
                title="Submit exam"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                Finish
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
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Font size
                </label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(["sm", "base", "lg"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setFontSize(s)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        fontSize === s
                          ? "bg-white shadow-xs text-slate-900"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {s === "sm" ? "Small" : s === "lg" ? "Large" : "Normal"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Typeface
                </label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(["serif", "sans"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFontFamily(f)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        fontFamily === f
                          ? "bg-white shadow-xs text-slate-900"
                          : "text-slate-500 hover:text-slate-900"
                      } ${f === "serif" ? "font-serif" : "font-sans"}`}
                    >
                      {f === "serif" ? "Serif" : "Sans-serif"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Theme
                </label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {(["normal", "cream", "contrast"] as const).map((c) => (
                    <button
                      key={c}
                      onClick={() => setContrastMode(c)}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all ${
                        contrastMode === c
                          ? "bg-white shadow-xs text-slate-900"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {c === "normal" ? "Default" : c === "cream" ? "Sepia" : "Dark"}
                    </button>
                  ))}
                </div>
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
              Listening results
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-[11px] text-slate-500">
              {restrictedSection
                ? `Single-section practice (Section ${restrictedSection.number}) — band conversion requires the full test.`
                : "Academic Listening scoring (raw correct → IELTS band)."}
            </Dialog.Description>

            {score !== null && (
              <div className="mt-5 space-y-4">
                <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-300 bg-slate-50">
                  <div className="flex flex-col items-center justify-center w-20 h-20 rounded-xl bg-white border border-slate-200">
                    <span className="text-[10px] font-mono uppercase text-slate-500">Raw</span>
                    <span className="text-2xl font-bold text-slate-900 font-mono">
                      {score}/{restrictedSection ? inRangeCount : 40}
                    </span>
                  </div>
                  {restrictedSection ? (
                    <div className="flex flex-col items-center justify-center w-20 h-20 rounded-xl bg-slate-800 text-white">
                      <span className="text-[10px] font-mono uppercase opacity-80">Acc.</span>
                      <span className="text-2xl font-bold font-mono">
                        {Math.round((score / inRangeCount) * 100)}%
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center w-20 h-20 rounded-xl bg-slate-800 text-white">
                      <span className="text-[10px] font-mono uppercase opacity-80">Band</span>
                      <span className="text-2xl font-bold font-mono">
                        {rawToBand(score).toFixed(1)}
                      </span>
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
                  Close & review transcripts
                </Button>
              </div>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
