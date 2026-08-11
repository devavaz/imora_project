"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import { toast } from "@/lib/toast";
import { listeningRawToBand as rawToBand } from "@/lib/ielts-bands";
import { AlertTriangle, Headphones, Volume2 } from "lucide-react";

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
  CdExamNav,
  CdExamShell,
  CdPartBanner,
  CdPauseOverlay,
  CdScoringVeil,
  CdStartGate,
  ExamResultsDialog,
  candidateIdFrom,
  type CdNotice,
} from "@/components/exam";
import { useExamClock } from "@/components/exam/exam-clock";
import type {
  CambridgeTest,
  ListeningSection,
} from "@/data/cambridge/types";

import {
  isAnswerCorrect,
  type AnswerValue,
} from "../reading/reading-questions";
import { CdQuestions } from "../cd-questions";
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
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [notices, setNotices] = useState<CdNotice[]>([]);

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

  // Timer — freeze while paused, submitting, or already submitted (no pause
  // UI during submit).
  //
  // Seconds live outside React state so a tick re-renders only the header
  // clock, not the question pane. See components/exam/exam-clock.ts.
  const clock = useExamClock({
    total: totalTime,
    paused: isPaused || submitted || submitting,
    onTick: (secondsLeft) => {
      if (secondsLeft <= 300) {
        pushNotice({
          id: "t-5",
          tone: "warn",
          text: "You have 5 minutes left. Please check your answers.",
        });
      }
      if (secondsLeft <= 120) {
        pushNotice({
          id: "t-2",
          tone: "danger",
          text: "You have 2 minutes left.",
        });
      }
    },
    // Full-mock: auto-submit when the section clock expires, then advance.
    onExpire: () => {
      if (mock && !submitted && !submitting) void submitExam();
    },
  });

  /** Seconds spent so far — captured at submit, since the clock is not state. */
  const [timeUsedSeconds, setTimeUsedSeconds] = useState(0);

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

  // Time warnings land in the header bell, the way the real player delivers
  // invigilator messages — no banner stealing height from the question pane.
  const pushNotice = useCallback((notice: CdNotice) => {
    setNotices((prev) =>
      prev.some((n) => n.id === notice.id) ? prev : [notice, ...prev],
    );
  }, []);

  // Time warnings are driven by the clock's onTick above.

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
    // Read the clock once here — it is not React state, so the results dialog
    // needs the elapsed time captured at submit rather than derived at render.
    const used = totalTime - clock.get();
    setTimeUsedSeconds(used);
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
          durationSeconds: used,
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

  // Expiry auto-submit is driven by the clock's onExpire above.

  // Scale the whole question pane with `zoom` — the question renderer sets its
  // own explicit text-* sizes on prompts/options, so a container text-* class
  // wouldn't cascade. `zoom` scales those fixed sizes (and spacing) uniformly,
  // like the real CBT's A / A+ controls.
  const fontZoom = fontSize === "sm" ? 0.9 : fontSize === "lg" ? 1.2 : 1;

  // One ID per candidate, stable across every module — as on test day.
  const candidateId = useMemo(
    () => candidateIdFrom(user?.uid ?? "guest"),
    [user?.uid],
  );

  // Navigator parts. In single-section practice only that section is offered.
  const navParts = useMemo(
    () =>
      visibleSections.map((s) => ({
        number: s.number,
        label: `Part ${s.number}`,
        range: s.questionRange,
      })),
    [visibleSections],
  );

  const audioLive = audioStarted && !isPaused && !submitted && !submitting;

  return (
    <CdExamShell
      candidateId={candidateId}
      status={
        submitted ? (
          "Test complete"
        ) : audioLive ? (
          <>
            <Volume2 className="h-3.5 w-3.5 shrink-0 animate-pulse" />
            Audio is playing
          </>
        ) : audioStarted ? (
          "Audio paused"
        ) : undefined
      }
      clock={clock}
      notices={notices}
      backHref={testsHubHref}
      onBack={mock?.onQuit}
      backLabel={mock ? "Quit mock" : "Exit test"}
      isPaused={isPaused}
      onTogglePause={() => setIsPaused((p) => !p)}
      pauseDisabled={submitted}
      isFullscreen={isFullscreen}
      onToggleFullscreen={toggleFullscreen}
      fontScale={fontSize}
      onFontScale={setFontSize}
      fontFamily={fontFamily}
      onFontFamily={setFontFamily}
      notesKey={`listening:${test.bookId}:${test.testNumber}`}
    >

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
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-white lg:flex-row">
        {/* Questions pane — one scroll region with a 16px inset, banner inside
            it, left-aligned and full width, exactly as the player lays it out. */}
        <div
          ref={questionsScrollRef}
          className={cn(
            "relative min-h-0 overflow-y-auto",
            submitted
              ? "flex-1 lg:w-1/2 lg:flex-none lg:border-r lg:border-[#d5d5d5]"
              : "h-full w-full",
          )}
          style={{ padding: "32px 16px 16px" }}
        >
          <CdPartBanner
            title={`Part ${currentSection.number}`}
            description={
              <>
                Listen and answer questions {currentSection.questionRange[0]}
                &ndash;{currentSection.questionRange[1]}.
                {currentSection.context && <span> {currentSection.context}</span>}
              </>
            }
          />
          <div
            style={{
              zoom: fontZoom,
              marginTop: 16,
              paddingBottom: 120,
              // Body copy in the player is 16px/22px Arial. Anything the
              // renderer does not size explicitly inherits from here.
              fontSize: 16,
              lineHeight: "22px",
            }}
            className={cn("w-full", fontFamily === "serif" && "font-serif")}
          >
            <div className="space-y-8">
              {currentSection.groups.map((group, gi) => (
                <CdQuestions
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

      {/* BOTTOM NAV — the test-day navigator: every part on one rail, the
          active one expanded into numbered blanks. */}
      <CdExamNav
        parts={navParts}
        activePart={currentSection.number}
        activeQuestion={activeQuestion}
        answers={answers}
        marked={markedQuestions}
        submitted={submitted}
        isCorrect={(q) => isAnswerCorrect(answers[q], correctAnswers[q])}
        onJumpToPart={(n) => jumpToSection(n as 1 | 2 | 3 | 4)}
        onJumpToQuestion={scrollToQuestion}
        onPrev={() => {
          const [lo] = currentSection.questionRange;
          if (activeQuestion > lo) {
            scrollToQuestion(activeQuestion - 1);
            return;
          }
          const prev = test.listening.find(
            (s) => s.number === currentSection.number - 1,
          );
          if (prev && !restrictedSection) scrollToQuestion(prev.questionRange[1]);
        }}
        onNext={() => {
          const [, hi] = currentSection.questionRange;
          if (activeQuestion < hi) {
            scrollToQuestion(activeQuestion + 1);
            return;
          }
          const next = test.listening.find(
            (s) => s.number === currentSection.number + 1,
          );
          if (next && !restrictedSection) scrollToQuestion(next.questionRange[0]);
        }}
        prevDisabled={
          restrictedSection
            ? activeQuestion === currentSection.questionRange[0]
            : currentSection.number === 1 &&
              activeQuestion === currentSection.questionRange[0]
        }
        nextDisabled={
          restrictedSection
            ? activeQuestion === currentSection.questionRange[1]
            : currentSection.number === test.listening.length &&
              activeQuestion === currentSection.questionRange[1]
        }
        review={
          submitted
            ? { label: "Results", onClick: () => setResultsOpen(true), done: true }
            : {
                label: submitting ? "Marking…" : "Submit",
                onClick: () => setSubmitConfirmOpen(true),
                loading: submitting,
              }
        }
      />

      <CdPauseOverlay
        open={isPaused && !submitted && !submitting}
        clock={clock}
        onResume={() => setIsPaused(false)}
      />

      <CdScoringVeil open={submitting} />

      {/* Start gate — the audio begins on this click, a guaranteed user
          gesture. Browsers block silent autoplay; the real test hall doesn't. */}
      <CdStartGate
        open={!audioStarted && !submitted && !audioErrored[currentSection.number]}
        icon={<Headphones className="h-6 w-6" />}
        title="Ready to start?"
        description={
          <>
            You will hear the recording <strong>once</strong>. You cannot rewind
            it while you answer, exactly as in the real test.
          </>
        }
        actionLabel="Play audio"
        onStart={() => {
          const el = audioRef.current;
          if (el) {
            try {
              // Skip any publisher copyright blurb at the head of the file.
              el.currentTime = audioStartOffsetSec;
            } catch {
              // ignore
            }
          }
          setAudioStarted(true);
          void el?.play().catch(() => {});
        }}
      />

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
        timeUsedSeconds={timeUsedSeconds}
        markedCount={Object.values(markedQuestions).filter(Boolean).length}
        unansweredCount={inRangeCount - answeredCount}
        questionStart={inRangeStart}
        questionCount={inRangeCount}
        isCorrect={(qNum) => isAnswerCorrect(answers[qNum], correctAnswers[qNum])}
        onJumpToQuestion={scrollToQuestion}
        reviewLabel="Close & review transcripts"
      />
    </CdExamShell>
  );
}
