"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Warning,
  ArrowRight,
  Headphones,
  SpeakerHigh,
} from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useExamFocus } from "@/lib/hooks/use-exam-focus";
import type { QuestionType } from "@/data/cambridge/types";
import {
  isAnswerCorrect,
  type AnswerValue,
} from "@/app/tests/(exam)/reading/reading-questions";
import { CdQuestions } from "@/app/tests/(exam)/cd-questions";
import { AnswerTranscript } from "@/app/tests/(exam)/listening/answer-transcript";
import {
  CdExamNav,
  CdExamShell,
  CdPartBanner,
  CdPauseOverlay,
  CdScoringVeil,
  CdStartGate,
  CdSubmitConfirm,
  candidateIdFrom,
  type CdFontFamily,
  type CdFontScale,
  type CdNotice,
} from "@/components/exam";
import { useExamClock } from "@/components/exam/exam-clock";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { useGatedAudioSrc } from "@/lib/use-gated-audio";
import { resolveLayoutProfile } from "@/data/cambridge/layout-profiles";
import { parsePackFromPath } from "@/lib/pro/access";
import { slotIdForDrill } from "@/data/cambridge/asset-slots";
import { AdminMapImagePrompt } from "@/components/AdminMapImagePrompt";
import type { Drill } from "@/data/drills/types";

/** A listening drill is one section-sized slice — same 10 minutes as Part practice. */
const DRILL_TIME = 600;

/**
 * Drill banners read "Listen and answer questions 1-10. <context>", so the
 * stored "Section 1 — …" prefix has to go. Most contexts are written as a
 * lower-case fragment ("a phone call about…"), which left the banner reading
 * "…questions 1-10. a phone call about…" — so capitalise what survives the
 * strip. Handles hyphen, en dash and em dash, with or without a leading space.
 */
function drillContextSentence(context: string): string {
  const rest = context.replace(/^Section\s*\d+\s*[-–—]\s*/i, "").trim();
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : "";
}

export interface ListeningExamProps {
  label: string;
  drill: Drill;
  index: number;
  total: number;
  isLast: boolean;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  score: { correct: number; total: number; scored: boolean };
  /** Marks still blank. Drives the confirmation, not whether Submit works. */
  unanswered: number;
  onSubmit: () => void;
  onNext: () => void;
  onPrevDrill?: () => void;
  onSeeResults: () => void;
  questionType: QuestionType;
  /** Server-returned keys after submit (empty before). */
  correctAnswers?: Record<number, AnswerValue>;
  /** Server-returned transcript after submit. */
  reviewTranscript?: string;
  /**
   * Server-returned evidence after submit (empty before). Stripped from the
   * drill payload with the key — see `forClientDrill`.
   */
  evidence?: Record<number, string | string[]>;
  /** Per-question audio moments, when the episode has been aligned. */
  answerTimings?: Record<number, { at: number; from: number; to: number }>;
  submitting?: boolean;
  /** Restore drill list position (type + page + filters). */
  backHref?: string;
}

/**
 * Listening drills run inside `CdExamShell` — the same test-day player as the
 * full listening paper: start gate, hidden audio (no scrub, no replay), the
 * navigator rail, and the transcript beside the questions after marking.
 * The only drill-specific parts are the 10-minute clock, the Submit/Next/Results
 * tick, and the audio replay offered *after* submission for review.
 */
export function ListeningExam(props: ListeningExamProps) {
  const { drill, index, total, isLast, answers, submitted } = props;
  const { user } = useAuth();
  const backHref = props.backHref ?? "/drills/listening";
  const listening = drill.listening!;
  const correctAnswers = props.correctAnswers ?? {};
  const reviewTranscript =
    props.reviewTranscript ?? (submitted ? listening.transcript ?? "" : "");
  const [from, to] = drill.group.range;
  const submitting = props.submitting ?? false;

  /** One group, one identity — see the note at the `AnswerTranscript` below. */
  const transcriptGroups = useMemo(() => [drill.group], [drill.group]);

  const layout = useMemo(() => {
    const pack =
      parsePackFromPath(drill.source ?? "") ?? parsePackFromPath(drill.id ?? "");
    return resolveLayoutProfile(pack?.bookId);
  }, [drill.source, drill.id]);

  const [isPaused, setIsPaused] = useState(false);
  // The review player — the only audio element the student may scrub, and the
  // one a "hear it again" button seeks. During the drill the audio plays once,
  // hidden, exactly as on test day.
  const reviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const replayStopRef = useRef<number | null>(null);

  /**
   * Play the seconds that carried one answer, then stop.
   *
   * Stopping matters: without it the recording runs on into the next question
   * and the student hears the answer they were about to be asked for.
   */
  const replayAnswer = useCallback((from: number, to: number) => {
    const el = reviewAudioRef.current;
    if (!el) return;
    if (replayStopRef.current !== null) window.clearTimeout(replayStopRef.current);
    el.currentTime = Math.max(0, from);
    void el.play().catch(() => {});
    replayStopRef.current = window.setTimeout(
      () => {
        el.pause();
        replayStopRef.current = null;
      },
      Math.max(500, (to - from) * 1000),
    );
  }, []);

  useEffect(
    () => () => {
      if (replayStopRef.current !== null) window.clearTimeout(replayStopRef.current);
    },
    [],
  );
  const { isFullscreen, toggleFullscreen } = useExamFocus({ active: !isPaused });

  const [activeQuestion, setActiveQuestion] = useState(from);
  const [markedQuestions, setMarkedQuestions] = useState<Record<number, boolean>>({});
  const [fontSize, setFontSize] = useState<CdFontScale>("base");
  const [fontFamily, setFontFamily] = useState<CdFontFamily>("sans");
  const [notices, setNotices] = useState<CdNotice[]>([]);
  const [audioErrored, setAudioErrored] = useState(false);
  // Start gate: the audio only begins on the user's Play click (a guaranteed
  // gesture — browsers block silent autoplay).
  const [audioStarted, setAudioStarted] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const questionsScrollRef = useRef<HTMLDivElement>(null);
  const questionRefs = useRef<Record<number, HTMLElement | null>>({});

  // Time warnings land in the header bell, the way the real player delivers
  // invigilator messages.
  const pushNotice = useCallback((notice: CdNotice) => {
    setNotices((prev) =>
      prev.some((n) => n.id === notice.id) ? prev : [notice, ...prev],
    );
  }, []);

  // Seconds live outside React state so a tick re-renders only the header
  // clock, not the question pane. See components/exam/exam-clock.ts.
  const clock = useExamClock({
    total: DRILL_TIME,
    paused: isPaused || submitted || submitting,
    onTick: (secondsLeft) => {
      if (secondsLeft <= 120) {
        pushNotice({
          id: "t-2",
          tone: "danger",
          text: "You have 2 minutes left.",
        });
      }
    },
  });

  // Each drill in the set is a fresh paper: reset the player and the marks.
  // Adjusted during render (React's documented reset-on-prop-change pattern)
  // rather than in an effect, which would paint the previous drill's state first.
  const [renderedIndex, setRenderedIndex] = useState(index);
  if (renderedIndex !== index) {
    setRenderedIndex(index);
    setActiveQuestion(from);
    setMarkedQuestions({});
    setNotices([]);
    setAudioErrored(false);
    setAudioStarted(false);
  }

  useEffect(() => {
    questionsScrollRef.current?.scrollTo({ top: 0 });
  }, [index]);

  // Drive playback from state: gated until the user clicks Play, then play
  // unless paused/submitting/submitted.
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audioStarted) return;
    if (isPaused || submitted || submitting) {
      el.pause();
    } else {
      void el.play().catch(() => {});
    }
  }, [audioStarted, isPaused, submitted, submitting]);

  // Stop audio when the page is no longer visible. Next 16 + React Activity
  // hides rather than unmounts on navigation, so the element would otherwise
  // keep playing in the background — hence both triggers.
  useEffect(() => {
    const audio = audioRef.current;
    const pauseIfHidden = () => {
      if (document.visibilityState === "hidden") audioRef.current?.pause();
    };
    document.addEventListener("visibilitychange", pauseIfHidden);
    return () => {
      document.removeEventListener("visibilitychange", pauseIfHidden);
      audio?.pause();
    };
  }, []);

  const registerQuestionRef = useCallback((q: number, el: HTMLElement | null) => {
    questionRefs.current[q] = el;
  }, []);

  const toggleMark = useCallback((qNum: number) => {
    setMarkedQuestions((prev) => ({ ...prev, [qNum]: !prev[qNum] }));
  }, []);

  const scrollToQuestion = useCallback((n: number) => {
    questionRefs.current[n]?.scrollIntoView({ behavior: "smooth", block: "center" });
    setActiveQuestion(n);
  }, []);

  // Scale the whole question pane with `zoom` — the renderer sets explicit
  // text-* sizes, so a container text-* class wouldn't cascade.
  const fontZoom = fontSize === "sm" ? 0.9 : fontSize === "lg" ? 1.2 : 1;

  // Daily drills can ship before their audio is synthesised — an empty src
  // would make the browser re-request the page, so treat it as unavailable and
  // fall straight through to the questions (+ transcript on review).
  const audioSrc = useGatedAudioSrc(listening.audioUrl);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const audioUnavailable = !audioSrc || audioErrored;
  const audioLive = audioStarted && !isPaused && !submitted && !submitting;
  const partLabel = total > 1 ? `Drill ${index + 1}` : "Part 1";

  const mapImageUrl = listening.mapImageUrl
    ? resolveCambridgeAsset(listening.mapImageUrl)
    : drill.group.imageUrl
      ? resolveCambridgeAsset(drill.group.imageUrl)
      : undefined;

  return (
    <div className="h-screen w-screen rail-escape">
      <CdExamShell
        candidateId={candidateIdFrom(drill.id)}
        // Left undefined before the audio starts so the shell shows the
        // countdown on the status line, exactly as the exam header does.
        status={
          submitted ? (
            "Drill complete"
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
        backHref={backHref}
        backLabel="Exit drill"
        isPaused={isPaused}
        onTogglePause={() => setIsPaused((p) => !p)}
        pauseDisabled={submitted}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        fontScale={fontSize}
        onFontScale={setFontSize}
        fontFamily={fontFamily}
        onFontFamily={setFontFamily}
        notesKey={`drill:${drill.id}`}
      >
        {/* Audio only surfaces UI when it fails to load — as in the real test. */}
        {audioUnavailable && (
          <div className="shrink-0 border-b border-[#d5d5d5] bg-white px-4 py-2.5">
            <div className="mx-auto flex max-w-5xl items-center gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-700">
                <Headphones className="h-4 w-4" />
              </span>
              <div className="flex flex-1 items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                <Warning className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {user || !audioSrc ? (
                  <span>
                    Audio unavailable for this drill. You can still answer the
                    questions and review the transcript after submission.
                  </span>
                ) : (
                  <span>
                    <Link
                      href="/login"
                      className="font-semibold underline underline-offset-2 hover:text-amber-900"
                    >
                      Sign in
                    </Link>{" "}
                    to listen to this drill. You can still answer the questions
                    and review the transcript after submission.
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Hidden player — you can't pause, replay, or download, just like the test. */}
        {audioSrc && (
          <audio
            ref={audioRef}
            key={audioSrc}
            src={audioSrc}
            preload="auto"
            controlsList="nodownload noplaybackrate"
            onContextMenu={(e) => e.preventDefault()}
            onError={() => setAudioErrored(true)}
            className="hidden"
          >
            Your browser does not support the audio element.
          </audio>
        )}

        {/* MAIN — questions; after submit, the transcript sits beside them. */}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-white lg:flex-row">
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
              title={partLabel}
              description={
                <>
                  Listen and answer questions {from}&ndash;{to}.
                  {listening.context && (
                    <span>
                      {" "}
                      {drillContextSentence(listening.context)}
                    </span>
                  )}
                </>
              }
            />
            <AdminMapImagePrompt
              className="mt-4"
              imagePrompt={listening.imagePrompt}
              mapImageUrl={listening.mapImageUrl}
            />
            <div
              style={{
                zoom: fontZoom,
                marginTop: 16,
                paddingBottom: 120,
                // Body copy in the player is 16px/22px Arial.
                fontSize: 16,
                lineHeight: "22px",
              }}
              className={cn("w-full", fontFamily === "serif" && "font-serif")}
            >
              <CdQuestions
                key={`${index}-${props.questionType}`}
                group={drill.group}
                answers={answers}
                onAnswer={props.onAnswer}
                markedQuestions={markedQuestions}
                onToggleMark={toggleMark}
                activeQuestion={activeQuestion}
                setActiveQuestion={setActiveQuestion}
                registerQuestionRef={registerQuestionRef}
                submitted={submitted}
                correctAnswers={correctAnswers}
                mapImageUrl={mapImageUrl}
                adminSlotId={slotIdForDrill(drill)}
                layout={layout}
              />
            </div>
          </div>

          {/* Transcript pane (post-submit) — independent scroll column. Replay
              is offered here only: during the drill the audio plays once. */}
          {submitted && (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto border-t border-slate-200 bg-white lg:w-1/2 lg:flex-none lg:border-t-0">
              <div
                style={{ zoom: fontZoom }}
                className={cn(
                  "w-full space-y-4 px-4 py-6 pb-24 md:px-6",
                  fontFamily === "serif" ? "font-serif" : "font-sans",
                )}
              >
                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Transcript
                    <span className="ml-1.5 font-normal normal-case tracking-normal text-slate-400">
                      ({from}–{to})
                    </span>
                  </p>
                  {!audioUnavailable && (
                    <audio
                      ref={reviewAudioRef}
                      src={audioSrc}
                      controls
                      preload="none"
                      controlsList="nodownload noplaybackrate"
                      onContextMenu={(e) => e.preventDefault()}
                      className="h-9 w-full"
                    />
                  )}
                  {reviewTranscript ? (
                    <AnswerTranscript
                      transcript={reviewTranscript}
                      // Memoised: a fresh array here makes a fresh `anchors`
                      // on every render, which re-fires the pane's auto-scroll
                      // and re-runs `locateAnswers` on every navigator click.
                      groups={transcriptGroups}
                      autoFocusFirstWrong
                      correctAnswers={correctAnswers}
                      evidence={props.evidence}
                      range={drill.group.range}
                      timings={props.answerTimings}
                      onReplay={audioUnavailable ? undefined : replayAnswer}
                      isCorrect={(q) => isAnswerCorrect(answers[q], correctAnswers[q])}
                    />
                  ) : (
                    <p className="text-sm italic text-slate-400">
                      Transcript unavailable.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM NAV — the test-day navigator. */}
        <CdExamNav
          parts={[{ number: 1, label: partLabel, range: [from, to] }]}
          activePart={1}
          activeQuestion={activeQuestion}
          answers={answers}
          marked={markedQuestions}
          submitted={submitted}
          isCorrect={(q) => isAnswerCorrect(answers[q], correctAnswers[q])}
          onJumpToPart={() => scrollToQuestion(from)}
          onJumpToQuestion={scrollToQuestion}
          onPrev={() => {
            if (activeQuestion > from) scrollToQuestion(activeQuestion - 1);
            else props.onPrevDrill?.();
          }}
          onNext={() => {
            if (activeQuestion < to) scrollToQuestion(activeQuestion + 1);
            else if (submitted && !isLast) props.onNext();
          }}
          prevDisabled={index === 0 && activeQuestion === from}
          nextDisabled={
            submitted ? isLast && activeQuestion === to : activeQuestion === to
          }
          review={
            !submitted
              ? {
                  label: submitting ? "Scoring…" : "Submit",
                  // Always live. A blank is a legitimate answer on a listening
                  // drill — the recording does not come back — and an
                  // unfinished sheet is confirmed rather than refused. It used
                  // to be disabled, which left a reader who missed one answer
                  // unable to hear what it was.
                  onClick: () => {
                    if (props.unanswered > 0) setConfirmOpen(true);
                    else props.onSubmit();
                  },
                  loading: submitting,
                }
              : isLast
                ? { label: "Results", onClick: props.onSeeResults, done: true }
                : {
                    label: "Next",
                    onClick: props.onNext,
                    icon: <ArrowRight size={16} />,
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
              it while you answer, exactly as in the real test — the audio and
              transcript open for review after you submit.
            </>
          }
          actionLabel="Play audio"
          onStart={() => {
            setAudioStarted(true);
            void audioRef.current?.play().catch(() => {});
          }}
        />

        {/* Inside the shell on purpose: the overlay is `absolute inset-0`, so
            outside it there is nothing for it to cover. */}
        <CdSubmitConfirm
          open={confirmOpen && !submitted}
          title="Submit drill?"
          confirmLabel="Submit"
          unanswered={props.unanswered}
          markedCount={Object.values(markedQuestions).filter(Boolean).length}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            props.onSubmit();
          }}
        />
      </CdExamShell>
    </div>
  );
}
