"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Headphones,
  Pause,
  Play,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import type { QuestionType } from "@/data/cambridge/types";
import {
  QuestionRenderer,
  isAnswerCorrect,
  type AnswerValue,
} from "@/app/tests/(exam)/reading/reading-questions";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import { resolveLayoutProfile } from "@/data/cambridge/layout-profiles";
import { parsePackFromPath } from "@/lib/pro/access";
import { TranscriptView } from "@/app/podcast/[id]/transcript-view";
import { slotIdForDrill } from "@/data/cambridge/asset-slots";
import { AdminMapImagePrompt } from "@/components/AdminMapImagePrompt";
import type { Drill } from "@/data/drills/types";

function formatTime(s: number) {
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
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
  allAnswered: boolean;
  score: { correct: number; total: number; scored: boolean };
  onSubmit: () => void;
  onNext: () => void;
  onSeeResults: () => void;
  transcriptOpen: boolean;
  onToggleTranscript: () => void;
  questionType: QuestionType;
  /** Server-returned keys after submit (empty before). */
  correctAnswers?: Record<number, AnswerValue>;
  /** Server-returned transcript after submit. */
  reviewTranscript?: string;
  submitting?: boolean;
  /** Restore drill list position (type + page + filters). */
  backHref?: string;
}

export function ListeningExam(props: ListeningExamProps) {
  const { drill, index, total, isLast, answers, submitted } = props;
  const backHref = props.backHref ?? "/drills/listening";
  const listening = drill.listening!;
  const correctAnswers = props.correctAnswers ?? {};
  const reviewTranscript = props.reviewTranscript ?? "";
  const [from, to] = drill.group.range;

  const layout = useMemo(() => {
    const pack =
      parsePackFromPath(drill.source ?? "") ?? parsePackFromPath(drill.id ?? "");
    return resolveLayoutProfile(pack?.bookId);
  }, [drill.source, drill.id]);

  const [timeLeft, setTimeLeft] = useState(600);
  const [isPaused, setIsPaused] = useState(false);
  const [activeQuestion, setActiveQuestion] = useState(from);
  const [audioErrored, setAudioErrored] = useState(false);
  const [audioOpen, setAudioOpen] = useState(true);

  useEffect(() => {
    if (isPaused || submitted) return;
    const id = setInterval(() => setTimeLeft((t) => (t > 0 ? t - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [isPaused, submitted]);

  const refs = useRef<Record<number, HTMLElement | null>>({});
  const registerRef = useCallback((q: number, el: HTMLElement | null) => {
    refs.current[q] = el;
  }, []);

  const scrollToQuestion = useCallback((n: number) => {
    refs.current[n]?.scrollIntoView({ behavior: "smooth", block: "center" });
    setActiveQuestion(n);
  }, []);

  const noop = useCallback(() => {}, []);

  const qNums = Array.from({ length: to - from + 1 }, (_, i) => from + i);

  return (
    <div className="h-screen w-screen flex flex-col bg-white text-slate-900 overflow-hidden min-[901px]:-ml-[180px]">

      {/* TOP BAR */}
      <header className="relative border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-2 flex items-center justify-between gap-3 shrink-0 z-30 h-12">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={backHref}
            className="text-slate-600 hover:text-slate-900 text-xs font-medium flex items-center gap-1 transition-colors shrink-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Exit
          </Link>
          {total > 1 && (
            <>
              <span className="h-4 w-px bg-slate-200 shrink-0" />
              <span className="font-mono text-[11px] text-slate-500 shrink-0">
                {index + 1}/{total}
              </span>
            </>
          )}
        </div>

        {/* Timer + pause, dead-center regardless of side widths */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5">
          <button
            onClick={() => setIsPaused((p) => !p)}
            disabled={submitted}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors disabled:opacity-40 shrink-0"
            title={isPaused ? "Resume" : "Pause"}
          >
            {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg font-mono font-semibold tracking-wider text-slate-900 shrink-0">
            <Clock className="h-3.5 w-3.5" />
            <span className="text-sm">{formatTime(timeLeft)}</span>
          </div>
        </div>

        {/* Clean header: audio lives in the collapsible bar below */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            onClick={() => setAudioOpen((o) => !o)}
            aria-expanded={audioOpen}
            className={cn(
              "relative p-1.5 rounded-lg transition-colors shrink-0",
              audioOpen
                ? "bg-emerald-50 text-brand-wine"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
            title={audioOpen ? "Hide audio player" : "Show audio player"}
          >
            <Headphones className="w-4 h-4" />
            {audioErrored && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500 border border-white" />
            )}
          </button>
        </div>
      </header>

      {/* COLLAPSIBLE AUDIO BAR — kept mounted (toggled with `hidden`) so
          playback position survives collapsing/expanding. */}
      <div
        className={cn(
          "border-b border-slate-200 bg-white px-3 py-2 shrink-0 z-20",
          !audioOpen && "hidden",
        )}
      >
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          {audioErrored ? (
            <div className="flex-1 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Audio not available for this drill yet. You can still answer the questions
                and review the transcript after submission.
              </span>
            </div>
          ) : (
            <audio
              key={listening.audioUrl}
              src={resolveCambridgeAsset(listening.audioUrl)}
              controls
              autoPlay
              preload="auto"
              controlsList="nodownload noplaybackrate"
              onContextMenu={(e) => e.preventDefault()}
              onError={() => setAudioErrored(true)}
              className="flex-1 h-9 rounded-lg"
            >
              Your browser does not support the audio element.
            </audio>
          )}
        </div>
      </div>

      {/* SECTION BANNER */}
      <div className="shrink-0 px-3 pt-3 bg-white space-y-2">
        <div className="rounded-lg bg-[#f4efe6] border border-[#e7dfce] px-5 py-3">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
              Questions {from}–{to}
            </h3>
            {listening.context && (
              <p className="text-sm text-slate-700 leading-snug">
                {(() => {
                  const cleaned = listening.context.replace(/^Section\s+\d+\s+[-—]\s*/i, "");
                  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
                })()}
              </p>
            )}
          </div>
        </div>
        <AdminMapImagePrompt
          imagePrompt={listening.imagePrompt}
          mapImageUrl={listening.mapImageUrl}
        />
      </div>

      {/* QUESTIONS (+ transcript on the left, post-submit) */}
      <div className="flex-1 overflow-y-auto bg-white">
        <div
          className={cn(
            "w-full mx-auto",
            submitted && reviewTranscript
              ? "flex flex-col lg:flex-row lg:items-start lg:gap-6 max-w-6xl px-4 md:px-6 lg:px-8 py-6"
              : "max-w-5xl px-4 md:px-6 lg:px-8 py-6",
          )}
        >
          {/* Transcript — post-submit only, left column */}
          {submitted && reviewTranscript && (
            <aside className="lg:w-[38%] lg:shrink-0 lg:sticky lg:top-0 order-first mb-6 lg:mb-0 space-y-3">
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-slate-500 font-mono">
                Transcript (review)
              </h3>
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <button
                  onClick={props.onToggleTranscript}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                >
                  <span className="text-xs font-semibold text-slate-700">
                    {listening.context ?? "Listening transcript"}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {props.transcriptOpen ? "hide" : "show"}
                  </span>
                </button>
                {props.transcriptOpen && (
                  <div className="px-4 py-4 border-t border-slate-200 bg-slate-50/50 lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto">
                    <TranscriptView transcript={reviewTranscript} vocab={[]} />
                  </div>
                )}
              </div>
            </aside>
          )}

          <div className="flex-1 min-w-0 space-y-8 pb-24">
            <QuestionRenderer
              key={`${index}-${props.questionType}`}
              group={drill.group}
              answers={answers}
              onAnswer={props.onAnswer}
              markedQuestions={{}}
              onToggleMark={noop}
              activeQuestion={activeQuestion}
              setActiveQuestion={setActiveQuestion}
              registerQuestionRef={registerRef}
              submitted={submitted}
              correctAnswers={correctAnswers}
              inlineMatching
              dndMatching
              mapImageUrl={
                listening.mapImageUrl
                  ? resolveCambridgeAsset(listening.mapImageUrl)
                  : drill.group.imageUrl
                    ? resolveCambridgeAsset(drill.group.imageUrl)
                    : undefined
              }
              adminSlotId={slotIdForDrill(drill)}
              layout={layout}
            />
          </div>
        </div>
      </div>

      {/* BOTTOM NAV */}
      <footer className="border-t border-slate-200 bg-white shrink-0 z-20">
        <div className="flex items-center gap-3 px-4 py-2.5 min-h-[44px]">

          {/* Question number strip — centered; answered numbers use brand color */}
          <div className="flex-1 overflow-x-auto">
            <div className="flex items-stretch h-7 justify-center">
              {qNums.map((qNum, idx) => {
                const v = answers[qNum];
                const hasAnswer =
                  v !== undefined &&
                  ((typeof v === "string" && v.trim().length > 0) ||
                    (Array.isArray(v) && v.length > 0));
                const isCurrent = activeQuestion === qNum;
                const isWrong =
                  submitted && !isAnswerCorrect(answers[qNum], correctAnswers[qNum]);

                let textCls = "text-slate-400";
                if (isCurrent) textCls = "text-rose-600 font-semibold";
                else if (submitted) textCls = isWrong ? "text-rose-600" : "text-slate-700";
                else if (hasAnswer) textCls = "text-brand-wine font-semibold";

                return (
                  <Fragment key={qNum}>
                    {idx > 0 && <span className="w-px bg-slate-200 my-1" aria-hidden />}
                    <button
                      onClick={() => scrollToQuestion(qNum)}
                      className={cn(
                        "relative px-2.5 inline-flex items-center justify-center text-[11px] font-mono shrink-0 hover:bg-slate-50 transition-colors",
                        textCls,
                      )}
                    >
                      {qNum}
                    </button>
                  </Fragment>
                );
              })}
            </div>
          </div>

          {/* Prev / Next / Submit */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => scrollToQuestion(Math.max(from, activeQuestion - 1))}
              disabled={activeQuestion === from}
              className="h-8 w-8 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
              title="Previous question"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => scrollToQuestion(Math.min(to, activeQuestion + 1))}
              disabled={activeQuestion === to}
              className="h-8 w-8 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
              title="Next question"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {!submitted ? (
              <button
                onClick={props.onSubmit}
                disabled={!props.allAnswered || props.submitting}
                title={
                  props.submitting
                    ? "Scoring…"
                    : props.allAnswered
                      ? "Submit"
                      : "Answer every question to submit"
                }
                className="h-8 w-8 ml-1 rounded-lg bg-rose-500 text-white hover:bg-rose-600 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
              >
                <Check className="h-4 w-4" strokeWidth={2.5} />
              </button>
            ) : isLast ? (
              <button
                onClick={props.onSeeResults}
                className="h-8 ml-1 rounded-lg bg-brand-primary text-white text-xs font-semibold px-3 hover:bg-brand-wine transition-colors"
              >
                Results
              </button>
            ) : (
              <button
                onClick={props.onNext}
                className="h-8 ml-1 rounded-lg bg-slate-800 text-white text-xs font-semibold px-3 hover:bg-slate-700 transition-colors"
              >
                Next
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Pause dialog */}
      <Dialog.Root open={isPaused && !submitted} onOpenChange={(open) => !open && setIsPaused(false)}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-8 shadow-2xl outline-none space-y-5">
            <button
              type="button"
              onClick={() => setIsPaused(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex justify-center">
              <div className="w-12 h-12 bg-slate-100 border border-slate-300 rounded-full flex items-center justify-center text-slate-700">
                <Pause className="w-5 h-5" />
              </div>
            </div>
            <div className="space-y-1 text-center">
              <Dialog.Title className="text-xl font-medium tracking-tight">Paused</Dialog.Title>
              <Dialog.Description className="text-xs text-slate-600 font-mono">
                {formatTime(timeLeft)} remaining
              </Dialog.Description>
            </div>
            <button
              onClick={() => setIsPaused(false)}
              className="w-full rounded-lg bg-slate-800 text-white py-2.5 text-sm font-semibold hover:bg-slate-900 transition-colors"
            >
              Resume
            </button>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
