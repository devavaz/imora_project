"use client";

import { Dialog } from "@base-ui/react/dialog";
import { CheckCircle2, Clock, Flag, HelpCircle, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatExamTime } from "./ExamChrome";

export type ExamResultsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** e.g. "Listening results" / "Reading results" */
  title: string;
  /** Short context under the title */
  description: string;
  score: number | null;
  /** Denominator for the raw score (usually 40 or section/passage range size) */
  total: number;
  /** When set, show Band; when null, show Accuracy % instead (restricted practice) */
  band: number | null;
  timeUsedSeconds: number;
  markedCount: number;
  unansweredCount: number;
  /** Inclusive question range for the breakdown grid */
  questionStart: number;
  questionCount: number;
  /** Return true when the answer for that question number is correct */
  isCorrect: (qNum: number) => boolean;
  /** Return true when the student entered something for that question */
  hasAnswer: (qNum: number) => boolean;
  onJumpToQuestion: (qNum: number) => void;
  /** Primary CTA label */
  reviewLabel?: string;
};

/**
 * Shared post-submit results modal for full Listening / Reading exams.
 * Keep R + L visually in sync — edit here only.
 */
export function ExamResultsDialog({
  open,
  onOpenChange,
  title,
  description,
  score,
  total,
  band,
  timeUsedSeconds,
  markedCount,
  unansweredCount,
  questionStart,
  questionCount,
  isCorrect,
  hasAnswer,
  onJumpToQuestion,
  reviewLabel = "Close & review answers",
}: ExamResultsDialogProps) {
  if (score === null) return null;

  const nums = Array.from({ length: questionCount }, (_, i) => questionStart + i);
  const correctCount = nums.filter((q) => hasAnswer(q) && isCorrect(q)).length;
  const incorrectCount = nums.filter((q) => hasAnswer(q) && !isCorrect(q)).length;
  const accuracy = total > 0 ? Math.round((score / total) * 100) : 0;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]" />
        <Dialog.Popup
          className={cn(
            "fixed left-1/2 top-1/2 z-50 w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2",
            "rounded-2xl border border-slate-200 bg-white shadow-[0_24px_80px_rgba(0,0,0,0.18)] outline-none",
            "max-h-[min(90vh,720px)] overflow-y-auto",
            "animate-in fade-in zoom-in-95 duration-200",
          )}
        >
          {/* Header */}
          <div className="relative border-b border-slate-100 px-6 pb-5 pt-6 sm:px-8 sm:pt-7">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:right-5 sm:top-5"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Test complete
            </p>
            <Dialog.Title className="mt-1.5 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              {title}
            </Dialog.Title>
            <Dialog.Description className="mt-1.5 max-w-lg text-sm leading-relaxed text-slate-500">
              {description}
            </Dialog.Description>
          </div>

          <div className="space-y-6 px-6 py-6 sm:px-8 sm:py-7">
            {/* Score cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Raw score
                </p>
                <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-slate-900">
                  {score}
                  <span className="text-lg font-semibold text-slate-400">/{total}</span>
                </p>
              </div>

              <div className="rounded-2xl bg-brand-primary px-4 py-4 text-white shadow-sm shadow-brand-primary/20">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                  {band !== null ? "IELTS band" : "Accuracy"}
                </p>
                <p className="mt-2 font-mono text-3xl font-bold tracking-tight">
                  {band !== null ? band.toFixed(1) : `${accuracy}%`}
                </p>
              </div>

              <div className="col-span-2 rounded-2xl border border-slate-200 bg-white px-4 py-4 sm:col-span-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Session
                </p>
                <ul className="mt-2.5 space-y-1.5 text-[13px] text-slate-700">
                  <li className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{formatExamTime(timeUsedSeconds)} used</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Flag className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      {markedCount} marked
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <HelpCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{unansweredCount} unanswered</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Breakdown */}
            <div>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">Answer breakdown</h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Tap a question to jump to it in the paper.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-medium">
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {correctCount} correct
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-rose-600">
                    <XCircle className="h-3.5 w-3.5" />
                    {incorrectCount} wrong
                  </span>
                  {unansweredCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <HelpCircle className="h-3.5 w-3.5" />
                      {unansweredCount} blank
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10">
                {nums.map((qNum) => {
                  const answered = hasAnswer(qNum);
                  const ok = answered && isCorrect(qNum);
                  const label = !answered ? "Unanswered" : ok ? "Correct" : "Incorrect";
                  return (
                    <button
                      key={qNum}
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        // Let the dialog unmount/close before scrolling.
                        setTimeout(() => onJumpToQuestion(qNum), 100);
                      }}
                      className={cn(
                        "flex h-9 items-center justify-center gap-0.5 rounded-lg text-[12px] font-mono font-semibold border transition-all",
                        "hover:scale-[1.04] active:scale-[0.98]",
                        !answered
                          ? "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                          : ok
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                            : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
                      )}
                      title={`Q${qNum}: ${label}`}
                      aria-label={`Question ${qNum}, ${label}`}
                    >
                      {answered ? (
                        ok ? (
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                        ) : (
                          <XCircle className="h-3 w-3 shrink-0" />
                        )
                      ) : (
                        <HelpCircle className="h-3 w-3 shrink-0" />
                      )}
                      {qNum}
                    </button>
                  );
                })}
              </div>
            </div>

            <Button
              onClick={() => onOpenChange(false)}
              className="h-11 w-full rounded-xl bg-brand-primary text-sm font-bold text-white hover:bg-brand-wine"
            >
              {reviewLabel}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
