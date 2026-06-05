"use client";

import { useState, useCallback } from "react";
import {
  X,
  CheckCircle,
  XCircle,
  ArrowCounterClockwise,
  Trophy,
  Star,
  Lightning,
  Flag,
  Question,
} from "@phosphor-icons/react";
import type { LessonQuizQuestion } from "@/data/courses/types";

const LABELS = ["A", "B", "C", "D", "E", "F"];

interface CheckpointQuizModalProps {
  courseSlug: string;
  courseTitle: string;
  questions: LessonQuizQuestion[];
  accentColor: string;
  onClose: () => void;
  onPass: (courseSlug: string, score: number, total: number) => void;
}

export default function CheckpointQuizModal({
  courseSlug,
  courseTitle,
  questions,
  accentColor,
  onClose,
  onPass,
}: CheckpointQuizModalProps) {
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);
  const [saving, setSaving] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);

  const q = questions[current];
  const isCorrect = selected === q.answer;
  const done = results.length === questions.length;
  const correctCount = results.filter(Boolean).length;
  const passed = done && correctCount / questions.length >= 0.8;
  const isLastQuestion = current === questions.length - 1;

  // Progress: each answered question is a filled segment
  const progressPct = ((results.length + (submitted ? 1 : 0)) / questions.length) * 100;

  // Running XP earned (15 per correct answer)
  const xpEarned = results.filter(Boolean).length * 15 + (submitted && isCorrect ? 15 : 0);

  const handleSelect = (idx: number) => {
    if (submitted) return;
    setSelected(idx);
  };

  const handleCheck = () => {
    if (selected === null) return;
    setSubmitted(true);
    setShowExplanation(false);
  };

  const handleContinue = useCallback(() => {
    const newResults = [...results, isCorrect];
    setResults(newResults);
    setSelected(null);
    setSubmitted(false);
    setShowExplanation(false);

    if (current < questions.length - 1) {
      setCurrent(current + 1);
    }
  }, [results, isCorrect, current, questions.length]);

  const handleFinish = useCallback(async () => {
    const finalResults = [...results, isCorrect];
    setResults(finalResults);
    setSubmitted(false);
    setSelected(null);
    setShowExplanation(false);

    const finalScore = finalResults.filter(Boolean).length;
    if (finalScore / questions.length >= 0.8) {
      setSaving(true);
      try {
        await fetch("/api/courses/checkpoint", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            courseSlug,
            score: finalScore,
            total: questions.length,
          }),
        });
        onPass(courseSlug, finalScore, questions.length);
      } finally {
        setSaving(false);
      }
    }
  }, [results, isCorrect, courseSlug, questions.length, onPass]);

  const handleRetry = () => {
    setCurrent(0);
    setSelected(null);
    setSubmitted(false);
    setResults([]);
    setShowExplanation(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white">
      {/* ── Top Bar ── */}
      <div className="flex items-center gap-4 px-6 py-4 max-md:px-4 max-md:py-3">
        {/* Close */}
        <button
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
        >
          <X size={22} weight="bold" />
        </button>

        {/* Progress bar */}
        <div className="flex-1">
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 max-md:h-2.5">
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${progressPct}%`,
                backgroundColor: accentColor,
              }}
            />
          </div>
        </div>

        {/* Score / XP counter */}
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-sm font-bold text-slate-500 max-md:text-xs">{xpEarned}</span>
          <Star size={18} weight="fill" className="text-amber-400 max-md:!size-[15px]" />
        </div>
      </div>

      {/* ── Main Content ── */}
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 pb-32 max-md:px-4 max-md:pb-28">
        <div className="w-full max-w-xl">
          {done ? (
            /* ── Results Screen ── */
            <div className="flex flex-col items-center text-center">
              <div
                className="mb-6 flex h-20 w-20 items-center justify-center rounded-full max-md:mb-4 max-md:h-16 max-md:w-16"
                style={{
                  backgroundColor: passed ? `${accentColor}15` : "#fef2f2",
                }}
              >
                {passed ? (
                  <Trophy size={40} weight="duotone" style={{ color: accentColor }} className="max-md:!size-[32px]" />
                ) : (
                  <XCircle size={40} weight="duotone" className="text-red-400 max-md:!size-[32px]" />
                )}
              </div>

              <h2 className="text-3xl font-black text-foreground max-md:text-2xl">
                {passed ? "Checkpoint Cleared!" : "Not Quite..."}
              </h2>

              <p className="mt-3 text-lg text-slate-500 max-md:text-base">
                {correctCount}/{questions.length} correct
              </p>

              {passed && (
                <div
                  className="mt-4 flex items-center gap-2 rounded-full px-4 py-2"
                  style={{ backgroundColor: `${accentColor}10` }}
                >
                  <Lightning size={18} weight="fill" style={{ color: accentColor }} />
                  <span className="text-sm font-bold" style={{ color: accentColor }}>
                    +100 XP Bonus
                  </span>
                </div>
              )}

              {!passed && (
                <p className="mt-3 text-sm text-slate-400">
                  You need {Math.ceil(questions.length * 0.8)}/{questions.length} to pass. Keep practicing!
                </p>
              )}
            </div>
          ) : (
            /* ── Quiz Question ── */
            <>
              <p className="mb-8 text-xl font-bold leading-snug text-foreground max-md:mb-6 max-md:text-lg">
                {q.q}
              </p>

              {/* Choices */}
              <div className="space-y-3 max-md:space-y-2">
                {q.choices.map((choice, idx) => {
                  let border = "2px solid #e2e8f0";
                  let bg = "transparent";
                  let opacity = 1;
                  let shadow = "none";

                  if (submitted) {
                    if (idx === q.answer) {
                      border = `2px solid ${accentColor}`;
                      bg = `${accentColor}08`;
                      shadow = `0 0 0 1px ${accentColor}40`;
                    } else if (idx === selected && !isCorrect) {
                      border = "2px solid #f87171";
                      bg = "#fef2f2";
                    } else {
                      opacity = 0.35;
                    }
                  } else if (idx === selected) {
                    border = `2px solid ${accentColor}`;
                    bg = `${accentColor}05`;
                    shadow = `0 0 0 1px ${accentColor}30`;
                  }

                  return (
                    <button
                      key={idx}
                      onClick={() => handleSelect(idx)}
                      disabled={submitted}
                      className="flex w-full items-center gap-4 rounded-2xl px-5 py-4 text-left transition-all max-md:gap-3 max-md:rounded-xl max-md:px-4 max-md:py-3"
                      style={{ border, backgroundColor: bg, opacity, boxShadow: shadow }}
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold transition-colors max-md:h-7 max-md:w-7 max-md:text-xs"
                        style={{
                          backgroundColor:
                            submitted && idx === q.answer
                              ? accentColor
                              : submitted && idx === selected && !isCorrect
                                ? "#f87171"
                                : idx === selected
                                  ? accentColor
                                  : "#f1f5f9",
                          color:
                            (submitted && idx === q.answer) ||
                            (submitted && idx === selected && !isCorrect) ||
                            idx === selected
                              ? "#fff"
                              : "#94a3b8",
                        }}
                      >
                        {LABELS[idx]}
                      </span>
                      <span className="text-[15px] font-medium text-foreground max-md:text-sm">
                        {choice}
                      </span>

                      {/* Feedback icon */}
                      {submitted && idx === q.answer && (
                        <CheckCircle
                          size={22}
                          weight="fill"
                          className="ml-auto shrink-0"
                          style={{ color: accentColor }}
                        />
                      )}
                      {submitted && idx === selected && !isCorrect && (
                        <XCircle
                          size={22}
                          weight="fill"
                          className="ml-auto shrink-0 text-red-400"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Explanation popover */}
              {showExplanation && submitted && q.explanation && (
                <div
                  className="mt-5 rounded-2xl border-l-4 p-5 max-md:mt-4 max-md:rounded-xl max-md:p-4"
                  style={{
                    borderLeftColor: isCorrect ? accentColor : "#f87171",
                    backgroundColor: isCorrect ? `${accentColor}06` : "#fef2f208",
                  }}
                >
                  <p className="text-sm leading-relaxed text-foreground max-md:text-xs">
                    {q.explanation}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Bottom Bar ── */}
      <div
        className="fixed inset-x-0 bottom-0 border-t"
        style={{
          borderTopColor: submitted
            ? isCorrect
              ? `${accentColor}30`
              : "#fecaca"
            : "#f1f5f9",
          backgroundColor: submitted
            ? isCorrect
              ? `${accentColor}08`
              : "#fef2f2"
            : "#fff",
        }}
      >
        <div className="mx-auto flex max-w-xl items-center justify-between px-6 py-4 max-md:px-4 max-md:py-3">
          {done ? (
            /* Results bottom bar */
            <>
              <div />
              <div className="flex items-center gap-3">
                {!passed && (
                  <button
                    onClick={handleRetry}
                    className="flex items-center gap-2 rounded-2xl border-2 border-slate-200 px-6 py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50 max-md:px-4 max-md:py-2.5 max-md:text-xs max-md:rounded-xl"
                  >
                    <ArrowCounterClockwise size={16} weight="bold" />
                    Try Again
                  </button>
                )}
                <button
                  onClick={onClose}
                  disabled={saving}
                  className="rounded-2xl px-8 py-3 text-sm font-bold text-white transition-all hover:opacity-90 max-md:px-6 max-md:py-2.5 max-md:text-xs max-md:rounded-xl"
                  style={{ backgroundColor: passed ? accentColor : "#94a3b8" }}
                >
                  {saving ? "Saving..." : passed ? "Continue" : "Close"}
                </button>
              </div>
            </>
          ) : !submitted ? (
            /* Check button */
            <>
              <div />
              <button
                onClick={handleCheck}
                disabled={selected === null}
                className="rounded-2xl px-8 py-3 text-sm font-bold text-white transition-all disabled:opacity-30 max-md:px-6 max-md:py-2.5 max-md:text-xs max-md:rounded-xl"
                style={{ backgroundColor: selected !== null ? accentColor : "#94a3b8" }}
              >
                Check
              </button>
            </>
          ) : (
            /* Feedback bar — matches Duolingo style */
            <>
              {/* Left: feedback message */}
              <div className="flex items-center gap-3 max-md:gap-2">
                {isCorrect ? (
                  <>
                    <CheckCircle size={28} weight="fill" style={{ color: accentColor }} className="max-md:!size-[22px]" />
                    <div>
                      <p className="text-lg font-black max-md:text-base" style={{ color: accentColor }}>
                        Correct!
                      </p>
                      <div className="flex items-center gap-1">
                        <Lightning size={13} weight="fill" style={{ color: accentColor }} />
                        <span className="text-xs font-bold" style={{ color: accentColor }}>
                          +15 XP
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <XCircle size={28} weight="fill" className="text-red-500 max-md:!size-[22px]" />
                    <div>
                      <p className="text-lg font-black text-red-500 max-md:text-base">
                        Incorrect
                      </p>
                      <p className="text-xs text-red-400">
                        Correct answer: {q.choices[q.answer]}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Right: Why? + Continue */}
              <div className="flex items-center gap-2 max-md:gap-1.5">
                {q.explanation && (
                  <button
                    onClick={() => setShowExplanation(!showExplanation)}
                    className="flex items-center gap-1.5 rounded-2xl border-2 px-4 py-2.5 text-sm font-bold transition-all max-md:px-3 max-md:py-2 max-md:text-xs max-md:rounded-xl"
                    style={{
                      borderColor: isCorrect ? `${accentColor}40` : "#fca5a5",
                      color: isCorrect ? accentColor : "#ef4444",
                    }}
                  >
                    <Question size={16} weight="bold" className="max-md:!size-[13px]" />
                    Why?
                  </button>
                )}
                <button
                  onClick={isLastQuestion ? handleFinish : handleContinue}
                  disabled={saving}
                  className="rounded-2xl px-6 py-2.5 text-sm font-bold text-white transition-all hover:opacity-90 max-md:px-4 max-md:py-2 max-md:text-xs max-md:rounded-xl"
                  style={{
                    backgroundColor: isCorrect ? accentColor : "#ef4444",
                  }}
                >
                  {saving ? "Saving..." : "Continue"}
                </button>

                {/* Flag button */}
                <button className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 transition-colors hover:text-slate-400 max-md:h-8 max-md:w-8">
                  <Flag size={18} weight="bold" className="max-md:!size-[15px]" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
