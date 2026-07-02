"use client";

import { useState } from "react";
import { Check, X, Lightbulb, ArrowsClockwise } from "@phosphor-icons/react";

import type { PracticeQuestion } from "@/data/bbc/transcript";
import { normalizeAnswer } from "@/data/bbc/transcript";
import { markDone } from "@/lib/completed-episodes";

const LABELS = ["A", "B", "C"];

function isCorrect(q: PracticeQuestion, answer: string): boolean {
  if (q.type === "gap_fill") return normalizeAnswer(answer) === normalizeAnswer(q.answer);
  if (q.type === "multiple_choice") return normalizeAnswer(answer) === normalizeAnswer(q.answer);
  return answer === q.answer;
}

function Feedback({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${
      ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"
    }`}>
      {ok
        ? <Check size={13} weight="bold" className="mt-0.5 shrink-0" />
        : <Lightbulb size={13} weight="fill" className="mt-0.5 shrink-0 text-amber-500" />}
      <span>{label}</span>
    </div>
  );
}

function GapFillItem({
  q, value, onChange, submitted,
}: {
  q: Extract<PracticeQuestion, { type: "gap_fill" }>;
  value: string; onChange: (v: string) => void; submitted: boolean;
}) {
  const ok = submitted && isCorrect(q, value);
  const bad = submitted && !ok;

  return (
    <div className="space-y-2">
      <p className="text-sm text-foreground leading-relaxed">{q.prompt}</p>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={submitted}
        className={`w-full rounded-lg border px-3 py-2 text-sm outline-none transition-colors focus:border-primary ${
          ok  ? "border-emerald-400 bg-emerald-50 text-emerald-800"
          : bad ? "border-rose-400 bg-rose-50"
          : "border-border bg-background"
        }`}
        placeholder="Type the word…"
      />
      {submitted && (
        <Feedback ok={ok} label={ok ? `Correct — ${q.answer}` : `Answer: ${q.answer}`} />
      )}
    </div>
  );
}

function MultipleChoiceItem({
  q, selected, onSelect, submitted,
}: {
  q: Extract<PracticeQuestion, { type: "multiple_choice" }>;
  selected: string | null; onSelect: (v: string) => void; submitted: boolean;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground leading-relaxed">{q.prompt}</p>
      <div className="space-y-1.5">
        {q.options.map((opt, i) => {
          const isAnswer = normalizeAnswer(opt) === normalizeAnswer(q.answer);
          const isSelected = selected === opt;
          let cls = "border-border bg-card text-foreground/80 hover:border-foreground/25";
          if (submitted) {
            if (isAnswer)        cls = "border-emerald-400 bg-emerald-50 text-emerald-800";
            else if (isSelected) cls = "border-rose-400 bg-rose-50 text-rose-700";
          } else if (isSelected) cls = "border-primary bg-primary/5 text-primary";
          return (
            <button
              key={i}
              type="button"
              disabled={submitted}
              onClick={() => onSelect(opt)}
              className={`flex w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors ${cls}`}
            >
              <span className="shrink-0 flex h-5 w-5 items-center justify-center rounded-full border border-current text-[10px] font-black">
                {LABELS[i]}
              </span>
              <span className="flex-1">{opt}</span>
              {submitted && isAnswer   && <Check size={14} weight="bold" className="shrink-0 text-emerald-600" />}
              {submitted && isSelected && !isAnswer && <X size={14} weight="bold" className="shrink-0 text-rose-500" />}
            </button>
          );
        })}
      </div>
      {submitted && selected && !isCorrect(q, selected) && (
        <Feedback ok={false} label={q.hint} />
      )}
    </div>
  );
}

function TrueFalseItem({
  q, selected, onSelect, submitted,
}: {
  q: Extract<PracticeQuestion, { type: "true_false" }>;
  selected: "True" | "False" | null; onSelect: (v: "True" | "False") => void; submitted: boolean;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-foreground leading-relaxed">{q.prompt}</p>
      <div className="flex gap-2">
        {(["True", "False"] as const).map((val) => {
          const isAnswer   = val === q.answer;
          const isSelected = selected === val;
          let cls = "border-border bg-card text-foreground/70 hover:border-foreground/25";
          if (submitted) {
            if (isAnswer)        cls = "border-emerald-400 bg-emerald-50 text-emerald-800";
            else if (isSelected) cls = "border-rose-400 bg-rose-50 text-rose-700";
          } else if (isSelected) cls = "border-primary bg-primary/5 text-primary";
          return (
            <button
              key={val}
              type="button"
              disabled={submitted}
              onClick={() => onSelect(val)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-semibold transition-colors ${cls}`}
            >
              {submitted && isAnswer   && <Check size={13} weight="bold" />}
              {submitted && isSelected && !isAnswer && <X size={13} weight="bold" />}
              {val}
            </button>
          );
        })}
      </div>
      {submitted && selected && !isCorrect(q, selected) && (
        <Feedback ok={false} label={q.explanation} />
      )}
    </div>
  );
}

type Answers = Record<number, string>;

export function ClozePractice({ items, episodeId }: { items: PracticeQuestion[]; episodeId: string }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [submitted, setSubmitted] = useState(false);

  if (!items.length) {
    return <p className="text-xs text-muted-foreground">No questions available for this episode.</p>;
  }

  const setAnswer = (i: number, v: string) => setAnswers((a) => ({ ...a, [i]: v }));
  const allAnswered = items.every((_, i) => answers[i] !== undefined && answers[i] !== "");
  const score = submitted ? items.filter((q, i) => isCorrect(q, answers[i] ?? "")).length : 0;

  function handleSubmit() {
    const correctCount = items.filter((q, i) => isCorrect(q, answers[i] ?? "")).length;
    setSubmitted(true);
    markDone(episodeId);
    fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        module: "podcast",
        topic: episodeId,
        total_questions: items.length,
        correct_count: correctCount,
        skill: "listening",
      }),
    }).catch(() => {});
  }

  function reset() {
    setAnswers({});
    setSubmitted(false);
  }

  const isGapFill = items.every((q) => q.type === "gap_fill");

  return (
    <div className="space-y-4">
      {isGapFill ? (
        // All gap-fill items in a single card
        <div className="rounded-2xl border border-border bg-card p-4 divide-y divide-border">
          {items.map((q, i) => (
            <div key={i} className={i > 0 ? "pt-4 mt-4" : ""}>
              <GapFillItem
                q={q as Extract<PracticeQuestion, { type: "gap_fill" }>}
                value={answers[i] ?? ""}
                onChange={(v) => setAnswer(i, v)}
                submitted={submitted}
              />
            </div>
          ))}
        </div>
      ) : (
        items.map((q, i) => (
          <div key={i} className="rounded-2xl border border-border bg-card p-4 space-y-3">
            {q.type === "multiple_choice" && (
              <MultipleChoiceItem
                q={q}
                selected={answers[i] ?? null}
                onSelect={(v) => setAnswer(i, v)}
                submitted={submitted}
              />
            )}
            {q.type === "true_false" && (
              <TrueFalseItem
                q={q}
                selected={(answers[i] as "True" | "False") ?? null}
                onSelect={(v) => setAnswer(i, v)}
                submitted={submitted}
              />
            )}
          </div>
        ))
      )}

      <div className="flex items-center gap-4">
        {!submitted ? (
          <button
            type="button"
            disabled={!allAnswered}
            onClick={handleSubmit}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity disabled:opacity-30 disabled:pointer-events-none"
          >
            Check answers
          </button>
        ) : (
          <>
            <span className="text-sm font-semibold text-foreground">{score}/{items.length} correct</span>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-secondary transition-colors"
            >
              <ArrowsClockwise size={14} weight="bold" /> Try again
            </button>
          </>
        )}
      </div>
    </div>
  );
}
