"use client";

import { useState } from "react";
import { CaretRight, ArrowCounterClockwise, CheckCircle } from "@phosphor-icons/react";
import type { LessonQuizQuestion } from "@/data/courses/types";

const LABELS = ["A", "B", "C", "D", "E", "F"];

export default function LessonQuiz({ questions, onPass }: { questions: LessonQuizQuestion[]; onPass?: () => void }) {
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);

  const q = questions[current];
  const isCorrect = selected === q.answer;
  const done = results.length === questions.length;

  const handleSelect = (idx: number) => {
    if (submitted) return;
    setSelected(idx);
  };

  const handleCheck = () => {
    if (selected === null) return;
    setSubmitted(true);
  };

  const handleNext = () => {
    const newResults = [...results, isCorrect];
    setResults(newResults);
    setSelected(null);
    setSubmitted(false);
    if (current < questions.length - 1) {
      setCurrent(current + 1);
    } else if (newResults.every(Boolean)) {
      onPass?.();
    }
  };

  const handleRetry = () => {
    setCurrent(0);
    setSelected(null);
    setSubmitted(false);
    setResults([]);
  };

  const correctCount = results.filter(Boolean).length;

  // Finished state
  if (done) {
    return (
      <section className="mt-12 border-t border-border/50 pt-10">
        <div className="flex items-center gap-2 mb-5">
          <CheckCircle size={18} weight="duotone" className="text-primary" />
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Quiz Complete
          </p>
        </div>

        <p className="text-xl font-black text-foreground">
          {correctCount}/{questions.length} correct
        </p>
        <p className="text-sm text-muted mt-1.5">
          {correctCount === questions.length
            ? "Perfect score. You nailed it."
            : correctCount >= questions.length * 0.7
              ? "Solid work. Review what you missed."
              : "Worth another pass. Give it another try."}
        </p>
        {correctCount < questions.length && (
          <button
            onClick={handleRetry}
            className="mt-5 flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-all hover:bg-surface"
          >
            <ArrowCounterClockwise size={15} weight="bold" />
            Try again
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="mt-12 border-t border-border/50 pt-10">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
          Check yourself
        </p>
        <div className="flex items-center gap-1">
          {questions.map((_, i) => (
            <div
              key={i}
              className={`h-1.5 w-6 rounded-full transition-all ${
                i < results.length
                  ? results[i] ? "bg-primary" : "bg-red-400"
                  : i === current
                    ? "bg-primary shadow-[0_0_6px_rgba(46,204,113,0.3)]"
                    : "bg-border"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Question */}
      <p className="text-[15px] font-semibold leading-snug text-foreground mb-5">
        {q.q}
      </p>

      {/* Choices */}
      <div className="space-y-2">
        {q.choices.map((choice, idx) => {
          let stateClass = "";
          if (submitted) {
            if (idx === q.answer) {
              stateClass = "border-primary bg-primary/8 text-foreground dark:bg-primary/10";
            } else if (idx === selected && !isCorrect) {
              stateClass = "border-red-400 bg-red-50 text-foreground dark:bg-red-950/30";
            } else {
              stateClass = "border-border/40 text-muted/50";
            }
          } else if (idx === selected) {
            stateClass = "border-primary bg-primary/5 text-foreground";
          } else {
            stateClass = "border-border text-foreground hover:border-primary/40 hover:bg-primary/3";
          }

          return (
            <button
              key={idx}
              onClick={() => handleSelect(idx)}
              disabled={submitted}
              className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-[14px] leading-relaxed transition-colors ${stateClass}`}
            >
              <span
                className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold transition-colors ${
                  submitted && idx === q.answer
                    ? "bg-primary text-white"
                    : submitted && idx === selected && !isCorrect
                      ? "bg-red-400 text-white"
                      : idx === selected
                        ? "bg-primary text-white"
                        : "bg-surface text-muted"
                }`}
              >
                {LABELS[idx]}
              </span>
              <span>{choice}</span>
            </button>
          );
        })}
      </div>

      {/* Explanation */}
      {submitted && q.explanation && (
        <div className="mt-4 flex gap-3 rounded-xl border-l-4 border-primary bg-primary/5 p-4">
          <CheckCircle size={18} weight="duotone" className="mt-0.5 shrink-0 text-primary" />
          <p className="text-[13px] leading-relaxed text-foreground">
            {q.explanation}
          </p>
        </div>
      )}

      {/* Action */}
      <div className="mt-6 flex justify-end">
        {!submitted ? (
          <button
            onClick={handleCheck}
            disabled={selected === null}
            className="flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white transition-all hover:shadow-[0_0_16px_rgba(46,204,113,0.3)] disabled:opacity-30"
          >
            Check
          </button>
        ) : (
          <button
            onClick={handleNext}
            className="flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white transition-all hover:shadow-[0_0_16px_rgba(46,204,113,0.3)]"
          >
            {current < questions.length - 1 ? "Next" : "See results"}
            <CaretRight size={15} weight="bold" />
          </button>
        )}
      </div>
    </section>
  );
}
