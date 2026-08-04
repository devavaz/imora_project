"use client";

import { useMemo, useState } from "react";
import { Check, X as XIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import {
  articleQuestionCount,
  scoreArticleAnswers,
  type ArticleQuestionSet,
  type ArticleScoreResult,
  type TfngAnswer,
} from "./questions";

const TFNG_OPTIONS: TfngAnswer[] = ["TRUE", "FALSE", "NOT GIVEN"];

export interface ArticlePracticePanelProps {
  questions: ArticleQuestionSet;
  hue: string;
  answers: Record<string, string>;
  onAnswer: (id: string, value: string) => void;
}

export function ArticlePracticePanel({
  questions,
  hue,
  answers,
  onAnswer,
}: ArticlePracticePanelProps) {
  const { tfng, summary } = questions;
  const total = articleQuestionCount(questions);
  const [submitted, setSubmitted] = useState(false);
  const [results, setResults] = useState<ArticleScoreResult | null>(null);

  const answeredCount = useMemo(() => {
    const ids = [...tfng.items, ...summary.items].map((item) => item.id);
    return ids.filter((id) => (answers[id] ?? "").trim()).length;
  }, [answers, summary.items, tfng.items]);

  const handleSubmit = () => {
    const scored = scoreArticleAnswers(questions, answers);
    setResults(scored);
    setSubmitted(true);
  };

  const handleRetry = () => {
    setSubmitted(false);
    setResults(null);
  };

  const itemState = (id: string) => {
    if (!submitted || !results) return "idle" as const;
    return results.byId[id] ? ("correct" as const) : ("wrong" as const);
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex-1 px-5 py-8 lg:px-6 lg:py-10">
        <header className="border-b border-border pb-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
            Practice questions
          </p>
          <h2 className="mt-2 font-display text-[22px] font-bold leading-[1.15] tracking-[-0.015em] text-foreground">
            Answer while the article stays open
          </h2>
          {submitted && results && (
            <div
              className="mt-4 rounded-lg border px-4 py-3 animate-in fade-in slide-in-from-top-2 duration-300"
              style={{
                borderColor: `color-mix(in oklab, ${hue} 30%, var(--color-border))`,
                backgroundColor: `color-mix(in oklab, ${hue} 8%, transparent)`,
              }}
            >
              <p className="font-display text-[20px] font-bold text-foreground">
                {results.correct} / {results.total} correct
              </p>
              <p className="mt-0.5 font-reading text-[13px] text-foreground/75">
                {results.correct === results.total
                  ? "Perfect — every answer matches the article."
                  : "Review the marked answers against the text on the left."}
              </p>
            </div>
          )}
        </header>

        <section className="mt-8">
          <p className="font-reading text-[13px] leading-[1.55] text-foreground/75">{tfng.instructions}</p>
          <ol className="mt-5 space-y-5">
            {tfng.items.map((item, index) => {
              const state = itemState(item.id);
              return (
                <li key={item.id} className="space-y-2.5">
                  <p className="font-reading text-[14px] leading-[1.55] text-foreground">
                    <span className="mr-2 font-mono text-[12px] font-bold text-muted">{index + 1}.</span>
                    {item.statement}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pl-5">
                    {TFNG_OPTIONS.map((option) => {
                      const selected = answers[item.id] === option;
                      const showCorrect = submitted && option === item.answer;
                      const showWrong = submitted && selected && !results?.byId[item.id];
                      return (
                        <button
                          key={option}
                          type="button"
                          disabled={submitted}
                          onClick={() => onAnswer(item.id, option)}
                          className={cn(
                            "rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition-all duration-200 disabled:cursor-default",
                            selected && !submitted && "border-transparent text-white shadow-sm",
                            !selected && !submitted && "border-border bg-background text-muted hover:border-foreground/20 hover:text-foreground",
                            showCorrect && "border-emerald-500 bg-emerald-500/15 text-emerald-800",
                            showWrong && "border-red-500 bg-red-500/15 text-red-800",
                            submitted && !selected && !showCorrect && "opacity-50",
                          )}
                          style={selected && !submitted ? { backgroundColor: hue } : undefined}
                        >
                          {option}
                        </button>
                      );
                    })}
                    {state === "wrong" && (
                      <span className="ml-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <Check size={12} weight="bold" />
                        {item.answer}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <p className="font-reading text-[13px] leading-[1.55] text-foreground/75">{summary.instructions}</p>
          <h3 className="mt-4 font-display text-[16px] font-bold text-foreground">{summary.title}</h3>
          <ol className="mt-5 space-y-4">
            {summary.items.map((item, index) => {
              const state = itemState(item.id);
              const qNum = tfng.items.length + index + 1;
              return (
                <li key={item.id} className="font-reading text-[14px] leading-[1.7] text-foreground">
                  <span className="mr-1 font-mono text-[12px] font-bold text-muted">{qNum}.</span>
                  {item.before}
                  <span className="relative inline-block">
                    <input
                      type="text"
                      value={answers[item.id] ?? ""}
                      disabled={submitted}
                      onChange={(e) => onAnswer(item.id, e.target.value)}
                      aria-label={`Answer ${qNum}`}
                      className={cn(
                        "mx-1 inline-block min-w-[7rem] max-w-[12rem] border-b-2 bg-transparent px-1 py-0.5 font-reading text-[14px] outline-none transition-colors focus:border-brand-primary disabled:cursor-default",
                        state === "correct" && "border-emerald-500 text-emerald-800",
                        state === "wrong" && "border-red-500 text-red-800",
                      )}
                      style={
                        state === "idle"
                          ? { borderColor: `color-mix(in oklab, ${hue} 35%, var(--color-border))` }
                          : undefined
                      }
                    />
                    {state === "correct" && (
                      <Check
                        size={12}
                        weight="bold"
                        className="absolute -right-3 top-1/2 -translate-y-1/2 text-emerald-600"
                      />
                    )}
                    {state === "wrong" && (
                      <XIcon
                        size={12}
                        weight="bold"
                        className="absolute -right-3 top-1/2 -translate-y-1/2 text-red-600"
                      />
                    )}
                  </span>
                  {item.after}
                  {state === "wrong" && (
                    <span className="mt-1 block pl-5 text-[12px] font-semibold text-emerald-700">
                      Answer: {item.answer}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <div className="sticky bottom-0 border-t border-border bg-background/95 px-5 py-4 backdrop-blur-sm lg:px-6">
        {!submitted ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12px] text-muted">
              {answeredCount} of {total} answered
            </p>
            <button
              type="button"
              onClick={handleSubmit}
              className="rounded-lg bg-brand-primary px-5 py-2.5 text-[13px] font-bold text-white transition-all duration-200 hover:bg-brand-wine hover:scale-[1.02] active:scale-[0.98]"
            >
              Submit answers
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-display text-[15px] font-bold text-foreground">
              {results?.correct} / {results?.total}
            </p>
            <button
              type="button"
              onClick={handleRetry}
              className="rounded-lg border border-border px-4 py-2.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-surface"
            >
              Try again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
