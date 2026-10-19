"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import { listeningRawToBand as rawToBand } from "@/lib/ielts-bands";
import {
  Warning,
  Headphones,
  SpeakerHigh,
} from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import { useTestsHubHref } from "@/lib/tests-hub";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { useGatedAudioSrc } from "@/lib/use-gated-audio";
import { slotId } from "@/data/cambridge/asset-slots";
import { useAuth } from "@/context/AuthContext";
import {
  CdExamNav,
  CdExamShell,
  CdPartBanner,
  CdPauseOverlay,
  CdScoringVeil,
  CdStartGate,
  CdSubmitConfirm,
  ExamResultsDialog,
  bookLabelFrom,
  candidateIdFrom,
  focusQuestion,
  hasAnswer,
  useExamSubmission,
  type CdNotice,
} from "@/components/exam";
import { reviewAnswers, type ExamReview } from "@/components/exam/use-exam-submission";
import { useExamClock } from "@/components/exam/exam-clock";
import { useExamStarted } from "@/components/exam/exam-started";
import { HighlightControls } from "@/components/exam/passage-highlights";
import { useRangeHighlights } from "@/components/exam/range-highlights";
import type {
  CambridgeTest,
  ListeningSection,
} from "@/data/cambridge/types";

import {
  isAnswerCorrect,
  type AnswerValue,
} from "../reading/reading-questions";
import { CdQuestions } from "../cd-questions";
import { AnswerTranscript } from "./answer-transcript";
import { resolveLayoutProfile } from "@/data/cambridge/layout-profiles";

import type { MockHooks } from "@/lib/mock-exam";

interface ListeningExamProps {
  test: CambridgeTest;
  restrictToSection?: 1 | 2 | 3 | 4;
  /** Present when running inside a full-mock; suppresses review + hub exit. */
  mock?: MockHooks;
  /** A finished attempt reopened from /progress: opens marked, with no clock or audio gate. */
  review?: ExamReview;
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

export function ListeningExam({
  test,
  restrictToSection,
  mock,
  review,
}: ListeningExamProps) {
  const { user } = useAuth();
  const testsHubHref = useTestsHubHref();
  useExamStarted("listening", test.bookId, test.testNumber, restrictToSection, Boolean(mock), !review);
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

  // Declared before the clock: the clock freezes on `submitted`/`submitting`,
  // so it cannot be the thing this hook reads its elapsed time from. Keys and
  // transcripts are stripped from the page payload and arrive in its response.
  const exam = useExamSubmission({
    module: "listening",
    bookId: test.bookId,
    testNumber: test.testNumber,
    restrictTo: restrictedSection?.number,
    inRangeCount,
    mock,
    review,
  });
  const {
    submitted,
    submitting,
    score,
    correctAnswers,
    transcripts: reviewTranscripts,
    evidence: reviewEvidence,
    timeUsedSeconds,
    sessionKey,
  } = exam;

  const [isPaused, setIsPaused] = useState(false);
  const { isFullscreen, toggleFullscreen } = useExamFocus({ active: !isPaused });

  const [activeSection, setActiveSection] = useState<1 | 2 | 3 | 4>(
    restrictedSection ? restrictedSection.number : 1,
  );
  const [activeQuestion, setActiveQuestion] = useState(inRangeStart);
  const [pendingScrollTo, setPendingScrollTo] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>(() => reviewAnswers(review));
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
  // Highlighting: the questions and their options while the recording plays,
  // and the transcript with its answers once the paper is marked.
  const questionHl = useRangeHighlights(questionsScrollRef);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const transcriptHl = useRangeHighlights(transcriptRef);
  const questionRefs = useRef<Record<number, HTMLElement | null>>({});

  const currentSection: ListeningSection = useMemo(() => {
    return test.listening.find((s) => s.number === activeSection) ?? test.listening[0];
  }, [activeSection, test.listening]);

  // Skip publisher copyright blurb at the start of some source MP3s.
  // Real IELTS intro + dialogue are after this offset — questions are unaffected.
  const audioStartOffsetSec = Math.max(0, currentSection.audioStartOffsetSec ?? 0);
  const audioSrc = useGatedAudioSrc(currentSection.audioUrl);
  const audioUnavailable = !audioSrc || !!audioErrored[currentSection.number];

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


  const audioLive = audioStarted && !isPaused && !submitted && !submitting;

  // Load the current section into the one <audio> element.
  //
  // The element is never remounted and its `src` is set here rather than in
  // JSX, for two reasons that both showed up as "section 2 stays silent":
  //
  // 1. `audioSrc` changes twice per section — first the gated path, then the
  //    signed URL once `useGatedAudioSrc` has fetched it. Keying the element
  //    on `audioSrc` replaced it on the second change, and nothing called
  //    play() on the replacement.
  // 2. Safari grants playback per element: only the one the Play click
  //    touched may be started from code later. A fresh element is blocked.
  //
  // A new section starts at its offset (past any copyright blurb). A source
  // swap inside the same section carries the position over, so the recording
  // does not jump back to the start when the signed URL lands mid-playback.
  const loadedSectionRef = useRef<number | null>(null);
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (!audioSrc) {
      el.pause();
      el.removeAttribute("src");
      loadedSectionRef.current = null;
      return;
    }
    const sameSection = loadedSectionRef.current === activeSection;
    const start = sameSection
      ? Math.max(el.currentTime, audioStartOffsetSec)
      : audioStartOffsetSec;
    loadedSectionRef.current = activeSection;
    const apply = () => {
      try {
        el.currentTime = start;
      } catch {
        // ignore
      }
    };
    try {
      el.pause();
      el.src = audioSrc;
      el.load();
      el.addEventListener("loadedmetadata", apply, { once: true });
    } catch {
      // ignore
    }
    return () => el.removeEventListener("loadedmetadata", apply);
  }, [activeSection, audioStartOffsetSec, audioSrc]);

  // Drive playback from state: gated until the user clicks Play, then play
  // unless paused/submitting/submitted. Re-runs on every section and source
  // change, after the load above (the gesture from the initial Play keeps
  // later sections unblocked). `ended` is checked so that un-pausing after a
  // section has finished does not replay it.
  // Important: do NOT re-seek here on unpause — that would rewind mid-section.
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audioStarted) return;
    if (!audioLive) {
      el.pause();
    } else if (!el.ended) {
      void el.play().catch(() => {});
    }
  }, [audioStarted, audioLive, activeSection, audioSrc]);

  // Stop audio while the page is not visible, and pick it up again on return.
  //
  // Two triggers needed because Next 16 with `cacheComponents: true` enables
  // React Activity — navigating to another route does NOT unmount this
  // component; it just hides it. Without explicit handling, the <audio>
  // element keeps playing in the background.
  //
  // 1. visibilitychange — fires on tab switch, OS lock, browser background,
  //    and (per React docs) when Activity transitions a tree to "hidden".
  //    Coming back resumes: the header kept saying "Audio is playing" and the
  //    clock kept running, so a silent recording read as a broken test.
  // 2. The effect's cleanup function — fires when the component is genuinely
  //    unmounted (e.g. full-page reload) or when Activity tears it down.
  useEffect(() => {
    const syncToVisibility = () => {
      const el = audioRef.current;
      if (!el) return;
      if (document.visibilityState === "hidden") {
        el.pause();
      } else if (audioLive && !el.ended) {
        void el.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", syncToVisibility);
    return () => document.removeEventListener("visibilitychange", syncToVisibility);
  }, [audioLive]);

  useEffect(() => {
    // Capture the element now — audioRef.current may already be null by the
    // time the cleanup runs.
    const audio = audioRef.current;
    return () => audio?.pause();
  }, []);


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
        focusQuestion(el);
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
        focusQuestion(el);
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

  const submitExam = useCallback(
    () => exam.submit(answers, totalTime - clock.get()),
    [exam, answers, totalTime, clock],
  );

  // The paper is scored — open the review. A full mock reviews at the end
  // instead, so the runner keeps control of the sitting.
  //
  // The ref makes this fire on the transition rather than on the dependency
  // list: `submitted` stays true for the rest of the sitting, so any re-run
  // would reopen the dialog the moment the test taker closed it to review.
  const scoredRef = useRef(false);
  useEffect(() => {
    if (!submitted || scoredRef.current) return;
    scoredRef.current = true;
    if (!mock) setResultsOpen(true);
  }, [submitted, mock]);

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

  // The score report's slices of the paper: one run per section, and every
  // question group in range for the by-type breakdown. Both come off
  // `visibleSections`, so a restricted sitting reports its one section.
  const reportRuns = useMemo(
    () =>
      visibleSections.map((sec) => ({
        label: `Section ${sec.number}`,
        range: sec.questionRange,
      })),
    [visibleSections],
  );
  const reportGroups = useMemo(
    () =>
      visibleSections.flatMap((sec) => sec.groups.map((g) => ({ type: g.type, range: g.range }))),
    [visibleSections],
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

  /**
   * The lowest question number the reader got wrong — the one place in the
   * transcript column worth arriving at. Computed once here rather than by
   * four independent panes each deciding to scroll itself into view.
   */
  const firstWrongQuestion = useMemo(() => {
    if (!submitted) return null;
    const wrong = Object.keys(correctAnswers)
      .map(Number)
      .filter((q) => Number.isFinite(q) && !isAnswerCorrect(answers[q], correctAnswers[q]))
      .sort((a, b) => a - b);
    return wrong[0] ?? null;
  }, [submitted, correctAnswers, answers]);

  return (
    <CdExamShell
      candidateId={candidateId}
      status={
        submitted ? (
          "Test complete"
        ) : audioLive ? (
          <>
            <SpeakerHigh className="h-3.5 w-3.5 shrink-0 animate-pulse" />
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
      {audioUnavailable && (
        <div className="border-b border-slate-200 bg-white px-3 py-2.5 shrink-0 z-20">
          <div className="max-w-5xl mx-auto flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-slate-100 border border-slate-200 text-slate-700 shrink-0">
              <Headphones className="w-4 h-4" />
            </span>
            <div className="flex-1 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              <Warning className="w-3.5 h-3.5 shrink-0 mt-0.5" />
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
          {...questionHl.paneProps}
          className={cn(
            "relative min-h-0 overflow-y-auto",
            submitted
              ? "flex-1 lg:w-1/2 lg:flex-none lg:border-r lg:border-[#d5d5d5]"
              : "h-full w-full",
          )}
          style={{ padding: "32px 16px 16px" }}
        >
          <HighlightControls api={questionHl} />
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
                <div key={`${currentSection.number}-${gi}`} data-hl-block={`q-${currentSection.number}-${gi}`}>
                <CdQuestions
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
                  mapImageUrl={resolveCambridgeAsset(
                    group.type === "diagram_labeling" && group.imageUrl
                      ? group.imageUrl
                      : mapImageUrlFor(test, currentSection),
                  )}
                  adminSlotId={slotId(test.bookId, test.testNumber, group.type === "diagram_labeling" ? "diagram" : "map", currentSection.number)}
                  layout={layout}
                />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Transcript pane (post-submit) — independent scroll column */}
        {submitted && (
          <div
            ref={transcriptRef}
            {...transcriptHl.paneProps}
            className="relative flex flex-1 flex-col overflow-y-auto min-h-0 border-t border-slate-200 bg-white lg:w-1/2 lg:flex-none lg:border-t-0"
          >
            <HighlightControls api={transcriptHl} />
            <div
              style={{ zoom: fontZoom }}
              className={`px-4 md:px-6 py-6 space-y-6 pb-24 w-full ${
                fontFamily === "serif" ? "font-serif" : "font-sans"
              }`}
            >
              {visibleSections.map((section) => {
                const text =
                  reviewTranscripts[section.number] || section.transcript || "";
                // Only the section that actually holds the paper's first wrong
                // answer scrolls itself into view. With all four doing it the
                // reader landed on Section 4's — the last effect to run wins.
                const ownsFirstWrong =
                  firstWrongQuestion !== null &&
                  firstWrongQuestion >= section.questionRange[0] &&
                  firstWrongQuestion <= section.questionRange[1];
                return (
                  <div
                    key={section.number}
                    data-hl-block={`t-${section.number}`}
                    className="space-y-2.5"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Section {section.number}
                      <span className="ml-1.5 font-normal normal-case tracking-normal text-slate-400">
                        ({section.questionRange[0]}–{section.questionRange[1]})
                      </span>
                    </p>
                    {text ? (
                      <AnswerTranscript
                        transcript={text}
                        groups={section.groups ?? []}
                        correctAnswers={correctAnswers}
                        evidence={reviewEvidence}
                        range={section.questionRange}
                        autoFocusFirstWrong={ownsFirstWrong}
                        isCorrect={(q) => isAnswerCorrect(answers[q], correctAnswers[q])}
                      />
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
        onToggleMark={toggleMark}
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
        open={!audioStarted && !submitted && !audioUnavailable}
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

      <CdSubmitConfirm
        open={submitConfirmOpen}
        unanswered={inRangeCount - answeredCount}
        markedCount={Object.values(markedQuestions).filter(Boolean).length}
        onCancel={() => setSubmitConfirmOpen(false)}
        onConfirm={() => {
          setSubmitConfirmOpen(false);
          void submitExam();
        }}
      />

      <ExamResultsDialog
        open={resultsOpen}
        onOpenChange={setResultsOpen}
        skill="listening"
        masthead="Imora · IELTS Academic practice"
        moduleLabel={
          restrictedSection ? `Listening · Section ${restrictedSection.number}` : "Listening"
        }
        testLabel={`${bookLabelFrom(test.bookId)} · Test ${test.testNumber}`}
        candidateId={candidateId}
        noBandNote={
          restrictedSection
            ? "A band is a conversion of the whole 40-question paper — a single section cannot produce one."
            : undefined
        }
        score={score}
        total={restrictedSection ? inRangeCount : 40}
        band={restrictedSection || score === null ? null : rawToBand(score)}
        timeUsedSeconds={timeUsedSeconds}
        markedCount={Object.values(markedQuestions).filter(Boolean).length}
        questionStart={inRangeStart}
        questionCount={inRangeCount}
        runs={reportRuns}
        groups={reportGroups}
        isCorrect={(qNum) => isAnswerCorrect(answers[qNum], correctAnswers[qNum])}
        hasAnswer={(qNum) => hasAnswer(answers[qNum])}
        onJumpToQuestion={scrollToQuestion}
        reviewLabel="Review transcripts"
        sessionKey={sessionKey}
      />
    </CdExamShell>
  );
}
