"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import { toast } from "@/lib/toast";
import { listeningRawToBand as rawToBand } from "@/lib/ielts-bands";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Loader2,
  Play,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { useTestsHubHref } from "@/lib/tests-hub";
import { markTestDone } from "@/lib/completed-tests";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { slotId } from "@/data/cambridge/asset-slots";
import { TranscriptView } from "@/app/podcast/[id]/transcript-view";
import { parseTurns } from "@/data/bbc/transcript";
import { useAuth } from "@/context/AuthContext";
import {
  ExamChrome,
  ExamPartBanner,
  ExamPauseOverlay,
  ExamResultsDialog,
} from "@/components/exam";
import type {
  CambridgeTest,
  ListeningSection,
} from "@/data/cambridge/types";

import {
  QuestionRenderer,
  isAnswerCorrect,
  type AnswerValue,
} from "../reading/reading-questions";
import { resolveLayoutProfile } from "@/data/cambridge/layout-profiles";

import type { MockHooks } from "@/lib/mock-exam";

interface ListeningExamProps {
  test: CambridgeTest;
  restrictToSection?: 1 | 2 | 3 | 4;
  /** Present when running inside a full-mock; suppresses review + hub exit. */
  mock?: MockHooks;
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

/**
 * Review transcript for one section.
 * - Multi-speaker (Sections 1–3 conversations) → speaker chips via TranscriptView.
 * - Monologue (Section 4 lecture, one/no speaker) → readable body paragraphs,
 *   since chip/narration styling renders a whole lecture as tiny italic text.
 */
function SectionTranscript({ text }: { text: string }) {
  const turns = parseTurns(text);
  const speakers = new Set(
    turns.map((t) => t.speaker).filter((s): s is string => !!s),
  );

  if (speakers.size >= 2) {
    return <TranscriptView transcript={text} vocab={[]} />;
  }

  // Monologue: split into readable paragraphs (blank lines → single newlines →
  // sentence groups for one unbroken wall of text) and strip any lone label.
  const stripLabel = (s: string) =>
    s.replace(/^[A-Z][A-Za-z .'-]{0,30}:\s*/, "").trim();

  let blocks = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (blocks.length <= 1) {
    blocks = text
      .split(/\n/)
      .map((p) => p.trim())
      .filter(Boolean);
  }
  if (blocks.length <= 1) {
    // One long line — chunk into ~3-sentence paragraphs.
    const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? [text];
    blocks = [];
    for (let i = 0; i < sentences.length; i += 3) {
      blocks.push(sentences.slice(i, i + 3).join(" ").trim());
    }
  }

  return (
    <div className="space-y-3 text-[15px] leading-[1.85] text-slate-800">
      {blocks.map((p, i) => (
        <p key={i}>{i === 0 ? stripLabel(p) : p}</p>
      ))}
    </div>
  );
}

export function ListeningExam({
  test,
  restrictToSection,
  mock,
}: ListeningExamProps) {
  const { user } = useAuth();
  const testsHubHref = useTestsHubHref();
  const layout = useMemo(
    () => resolveLayoutProfile(test.bookId),
    [test.bookId],
  );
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
  const [submitting, setSubmitting] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [resultsOpen, setResultsOpen] = useState(false);

  const [fontSize, setFontSize] = useState<"sm" | "base" | "lg">("base");
  const [fontFamily, setFontFamily] = useState<"serif" | "sans">("sans");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [shownWarnings, setShownWarnings] = useState<Set<string>>(new Set());
  const [activeWarning, setActiveWarning] = useState<"red" | null>(null);

  const [audioErrored, setAudioErrored] = useState<Record<number, boolean>>({});
  // Start gate: the audio only begins on the user's Play click (a guaranteed
  // gesture — browsers block silent autoplay). Once started, later sections
  // auto-advance without re-gating.
  const [audioStarted, setAudioStarted] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const questionsScrollRef = useRef<HTMLDivElement>(null);
  const questionRefs = useRef<Record<number, HTMLElement | null>>({});

  const currentSection: ListeningSection = useMemo(() => {
    return test.listening.find((s) => s.number === activeSection) ?? test.listening[0];
  }, [activeSection, test.listening]);

  // Skip publisher copyright blurb at the start of some source MP3s.
  // Real IELTS intro + dialogue are after this offset — questions are unaffected.
  const audioStartOffsetSec = Math.max(0, currentSection.audioStartOffsetSec ?? 0);

  // Timer — freeze while paused, submitting, or already submitted (no pause UI during submit)
  useEffect(() => {
    if (isPaused || submitted || submitting) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isPaused, submitted, submitting]);

  // When section changes, reset audio to the section start (after any copyright skip).
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const start = audioStartOffsetSec;
    try {
      el.pause();
      el.load();
      const apply = () => {
        try {
          el.currentTime = start;
        } catch {
          // ignore
        }
      };
      if (el.readyState >= 1) apply();
      else el.addEventListener("loadedmetadata", apply, { once: true });
    } catch {
      // ignore
    }
  }, [activeSection, audioStartOffsetSec, currentSection.audioUrl]);

  // Drive playback from state: gated until the user clicks Play, then play
  // unless paused/submitting/submitted. Also re-plays on section change (the
  // gesture from the initial Play keeps later sections unblocked).
  // Important: do NOT re-seek here on unpause — that would rewind mid-section.
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audioStarted) return;
    if (isPaused || submitted || submitting) {
      el.pause();
    } else {
      void el.play().catch(() => {});
    }
  }, [audioStarted, isPaused, submitted, submitting, activeSection]);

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

  // Time warning — 5 minutes remaining only.
  useEffect(() => {
    if (submitted || isPaused) return;
    if (timeLeft <= 300 && !shownWarnings.has("red")) {
      setActiveWarning("red");
      setShownWarnings((prev) => new Set([...prev, "red"]));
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
    // Freeze timer/audio via `submitting` — never flip `isPaused` or the pause
    // overlay flashes before the results dialog opens.
    setSubmitting(true);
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
      // Full mock: no review dialog — report the band and let the runner advance.
      if (mock) {
        const correct = typeof data.correct === "number" ? data.correct : 0;
        const total = typeof data.total === "number" ? data.total : inRangeCount;
        const band =
          typeof data.band === "number" ? data.band : rawToBand(correct);
        mock.onComplete({ skill: "Listening", band, raw: correct, total });
      } else {
        setResultsOpen(true);
      }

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
      toast.error((e as Error).message || "Could not submit exam");
    } finally {
      setSubmitting(false);
    }
  };

  // Full-mock: auto-submit when the section clock expires, then advance.
  useEffect(() => {
    if (!mock || submitted || submitting) return;
    if (timeLeft <= 0) void submitExam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mock, timeLeft, submitted, submitting]);

  // Scale the whole question pane with `zoom` — the question renderer sets its
  // own explicit text-* sizes on prompts/options, so a container text-* class
  // wouldn't cascade. `zoom` scales those fixed sizes (and spacing) uniformly,
  // like the real CBT's A / A+ controls.
  const fontZoom = fontSize === "sm" ? 0.9 : fontSize === "lg" ? 1.2 : 1;

  const bookLabel = test.bookId
    .replace("-", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const activeSectionLabel = `Section ${currentSection.number}`;

  return (
    <ExamChrome
      className="bg-background text-foreground"
      backHref={testsHubHref}
      onBack={mock?.onQuit}
      backLabel={mock ? "Quit mock" : "Tests"}
      moduleLabel="IELTS Academic Listening"
      title={`${bookLabel} · Test ${test.testNumber}`}
      titleSuffix={
        restrictedSection ? (
          <span className="ml-1.5 font-mono font-normal text-[10px] uppercase tracking-widest text-slate-600">
            · Section {restrictedSection.number}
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
    >
      <ExamPartBanner
        title={`Section ${currentSection.number}`}
        description={
          <>
            Listen and answer questions {currentSection.questionRange[0]}
            &ndash;{currentSection.questionRange[1]}.
            {currentSection.context && (
              <span className="text-slate-600"> {currentSection.context}</span>
            )}
          </>
        }
      />

      {/* Time warning banner — 5 minutes remaining */}
      {activeWarning === "red" && (
        <div className="shrink-0 px-4 py-2 flex items-center gap-2 text-xs font-medium border-b bg-rose-50 border-rose-200 text-rose-700">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Less than 5 minutes remaining — complete your answers now.</span>
          <button
            onClick={() => setActiveWarning(null)}
            className="ml-auto opacity-60 hover:opacity-100"
            aria-label="Dismiss warning"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* AUDIO — plays automatically like the real exam; no visible player.
          Only surfaces UI when the audio fails to load. */}
      {audioErrored[currentSection.number] && (
        <div className="border-b border-slate-200 bg-white px-3 py-2.5 shrink-0 z-20">
          <div className="max-w-5xl mx-auto flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-slate-100 border border-slate-200 text-slate-700 shrink-0">
              <Headphones className="w-4 h-4" />
            </span>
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
          </div>
        </div>
      )}

      {/* Hidden player — you can't pause, replay, or download, just like the test. */}
      <audio
        ref={audioRef}
        key={currentSection.audioUrl}
        src={resolveCambridgeAsset(currentSection.audioUrl)}
        preload="auto"
        controlsList="nodownload noplaybackrate"
        onContextMenu={(e) => e.preventDefault()}
        onLoadedMetadata={(e) => {
          // Guard against races where play starts before the copyright skip is applied.
          const el = e.currentTarget;
          if (audioStartOffsetSec > 0 && el.currentTime < audioStartOffsetSec - 0.25) {
            try {
              el.currentTime = audioStartOffsetSec;
            } catch {
              // ignore
            }
          }
        }}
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
        className="hidden"
      >
        Your browser does not support the audio element.
      </audio>

      {/* MAIN — questions; after submit, the transcript sits beside them
          (side by side on desktop, stacked into scrollable halves on mobile). */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative bg-white min-h-0">
        {/* Questions pane */}
        <div
          ref={questionsScrollRef}
          className={cn(
            "flex flex-col relative overflow-y-auto min-h-0",
            submitted
              ? "flex-1 lg:w-1/2 lg:flex-none lg:border-r lg:border-slate-200"
              : "w-full h-full",
          )}
        >
          <div
            style={{ zoom: fontZoom }}
            className={`px-4 md:px-6 lg:px-8 py-6 space-y-6 pb-24 max-w-5xl mx-auto w-full ${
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
                  layout={layout}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Transcript pane (post-submit) — independent scroll column */}
        {submitted && (
          <div className="flex flex-1 flex-col overflow-y-auto min-h-0 border-t border-slate-200 bg-white lg:w-1/2 lg:flex-none lg:border-t-0">
            <div
              style={{ zoom: fontZoom }}
              className={`px-4 md:px-6 py-6 space-y-6 pb-24 w-full ${
                fontFamily === "serif" ? "font-serif" : "font-sans"
              }`}
            >
              {visibleSections.map((section) => {
                const text =
                  reviewTranscripts[section.number] || section.transcript || "";
                return (
                  <div key={section.number} className="space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Section {section.number}
                      <span className="ml-1.5 font-normal normal-case tracking-normal text-slate-400">
                        ({section.questionRange[0]}–{section.questionRange[1]})
                      </span>
                    </p>
                    {text ? (
                      <SectionTranscript text={text} />
                    ) : (
                      <p className="text-sm text-slate-400 italic">
                        Transcript unavailable.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM NAV — left: section tabs · center: current section Qs · right: prev/next/submit */}
      <footer className="border-t border-slate-200 bg-white shrink-0 z-20">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 min-h-[44px]">
          {/* Section tabs (full mode) or static label (restricted mode) */}
          <div className="flex min-w-0 items-center">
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
          </div>

          {/* Question numbers — only the active section, centered */}
          <div className="overflow-x-auto max-w-[min(100vw-14rem,28rem)]">
            <div className="flex items-stretch h-7 justify-center">
              {Array.from(
                {
                  length:
                    currentSection.questionRange[1] - currentSection.questionRange[0] + 1,
                },
                (_, i) => currentSection.questionRange[0] + i,
              ).map((qNum, idx) => {
                const v = answers[qNum];
                const hasAnswer =
                  v !== undefined &&
                  ((typeof v === "string" && v.trim().length > 0) ||
                    (Array.isArray(v) && v.length > 0));
                const isMarked = !!markedQuestions[qNum];
                const isCurrent = activeQuestion === qNum;
                const isWrong =
                  submitted && !isAnswerCorrect(answers[qNum], correctAnswers[qNum]);

                let textCls = "text-slate-400";
                if (isCurrent) {
                  textCls = "text-primary font-semibold";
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
                      title={`Section ${currentSection.number} · Q${qNum}${isMarked ? " (flagged for review)" : ""}`}
                    >
                      {qNum}
                      {isMarked && (
                        <span className="absolute top-0.5 right-0 w-1.5 h-1.5 rounded-full bg-amber-400 border border-white" />
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Prev / Next / Submit — within section, then adjacent section */}
          <div className="flex items-center justify-end gap-1 min-w-0">
            <button
              onClick={() => {
                const [lo] = currentSection.questionRange;
                if (activeQuestion > lo) {
                  scrollToQuestion(activeQuestion - 1);
                  return;
                }
                const prev = test.listening.find((s) => s.number === currentSection.number - 1);
                if (prev && !restrictedSection) scrollToQuestion(prev.questionRange[1]);
              }}
              disabled={
                restrictedSection
                  ? activeQuestion === currentSection.questionRange[0]
                  : currentSection.number === 1 &&
                    activeQuestion === currentSection.questionRange[0]
              }
              className="h-8 w-8 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
              title="Previous question"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                const [, hi] = currentSection.questionRange;
                if (activeQuestion < hi) {
                  scrollToQuestion(activeQuestion + 1);
                  return;
                }
                const next = test.listening.find((s) => s.number === currentSection.number + 1);
                if (next && !restrictedSection) scrollToQuestion(next.questionRange[0]);
              }}
              disabled={
                restrictedSection
                  ? activeQuestion === currentSection.questionRange[1]
                  : currentSection.number === test.listening.length &&
                    activeQuestion === currentSection.questionRange[1]
              }
              className="h-8 w-8 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
              title="Next question"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {!submitted ? (
              <button
                onClick={() => setSubmitConfirmOpen(true)}
                disabled={submitting}
                className="h-8 ml-1 rounded-md bg-brand-primary text-white text-xs font-semibold px-3.5 hover:bg-brand-wine transition-colors shrink-0 disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                title="Submit test"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Scoring…
                  </>
                ) : (
                  "Submit"
                )}
              </button>
            ) : (
              <button
                onClick={() => setResultsOpen(true)}
                className="h-8 ml-1 rounded-md bg-slate-900 text-white text-xs font-semibold px-3.5 hover:bg-slate-800 transition-colors shrink-0"
                title="View results"
              >
                Results
              </button>
            )}
          </div>
        </div>
      </footer>

      <ExamPauseOverlay
        open={isPaused && !submitted && !submitting}
        timeLeft={timeLeft}
        onResume={() => setIsPaused(false)}
      />

      {/* Lightweight scoring veil — never the pause modal */}
      {submitting && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center p-6 animate-in fade-in duration-150"
          role="status"
          aria-live="polite"
          aria-label="Scoring your answers"
        >
          <div className="absolute inset-0 bg-foreground/25 backdrop-blur-[2px]" />
          <div className="relative flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-[0_16px_48px_rgba(0,0,0,0.12)]">
            <Loader2 className="h-5 w-5 animate-spin text-brand-primary" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Scoring your answers…</p>
              <p className="text-xs text-slate-500">This only takes a moment</p>
            </div>
          </div>
        </div>
      )}

      {/* Start gate — audio begins on this click (a guaranteed user gesture).
          Matches the app's modal language (dim backdrop + white card). */}
      {!audioStarted && !submitted && !audioErrored[currentSection.number] && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center p-6 animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-labelledby="listening-start-title"
        >
          <div className="absolute inset-0 bg-foreground/40 backdrop-blur-[3px]" />
          <div className="relative w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-[0_24px_80px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-200">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-surface text-brand-wine ring-1 ring-brand-primary/20">
              <Headphones className="h-6 w-6" />
            </div>
            <h3
              id="listening-start-title"
              className="mt-4 text-base font-semibold tracking-tight text-slate-900"
            >
              Ready to start?
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
              You&apos;ll hear the audio for this test once — you can&apos;t rewind it while
              answering. Press Play when you&apos;re ready to begin.
            </p>
            <button
              onClick={() => {
                const el = audioRef.current;
                if (el) {
                  try {
                    // Ensure we start after any publisher copyright blurb.
                    el.currentTime = audioStartOffsetSec;
                  } catch {
                    // ignore
                  }
                }
                setAudioStarted(true);
                void el?.play().catch(() => {});
              }}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary text-sm font-bold text-white transition-colors hover:bg-brand-wine"
            >
              <Play className="h-4 w-4" /> Play audio
            </button>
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
                className="flex-1"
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

      <ExamResultsDialog
        open={resultsOpen}
        onOpenChange={setResultsOpen}
        title="Listening results"
        description={
          restrictedSection
            ? `Single-section practice (Section ${restrictedSection.number}) — band conversion requires the full test.`
            : "Academic Listening scoring — raw correct answers converted to an IELTS band."
        }
        score={score}
        total={restrictedSection ? inRangeCount : 40}
        band={restrictedSection || score === null ? null : rawToBand(score)}
        timeUsedSeconds={totalTime - timeLeft}
        markedCount={Object.values(markedQuestions).filter(Boolean).length}
        unansweredCount={inRangeCount - answeredCount}
        questionStart={inRangeStart}
        questionCount={inRangeCount}
        isCorrect={(qNum) => isAnswerCorrect(answers[qNum], correctAnswers[qNum])}
        onJumpToQuestion={scrollToQuestion}
        reviewLabel="Close & review transcripts"
      />
    </ExamChrome>
  );
}
