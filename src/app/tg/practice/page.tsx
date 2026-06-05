"use client";

import { useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTelegramNav } from "@/hooks/useTelegramNav";
import { useTelegram } from "@/context/TelegramContext";
import { useProgressSaver } from "@/hooks/useProgressSaver";
import { questions, passages, type Question, type Passage } from "@/app/practice/questions/data";
import {
  CheckCircle,
  XCircle,
  Lightning,
  Trophy,
  Target,
  ArrowRight,
} from "@phosphor-icons/react";

const DRILL_SIZE = 5;

function pickRandom(arr: Question[], n: number): Question[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

type Phase = "answering" | "feedback" | "summary";

export default function TgPractice() {
  const router = useRouter();
  const { haptic } = useTelegram();
  const { saveQuestion, saveSession } = useProgressSaver();

  const drillQuestions = useMemo(() => pickRandom(questions, DRILL_SIZE), []);
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("answering");
  const [results, setResults] = useState<boolean[]>([]);
  const [xpEarned, setXpEarned] = useState(0);
  const startTime = useRef(Date.now());
  const questionStart = useRef(Date.now());

  const q = drillQuestions[current];
  const passage = q ? passages.find((p) => p.id === q.passageId) : null;
  const correctCount = results.filter(Boolean).length;

  const handleSelect = useCallback(
    (choice: string) => {
      if (phase !== "answering" || !q) return;

      setSelected(choice);
      setPhase("feedback");

      const isCorrect = choice === q.correct;
      const timeSpent = Math.round((Date.now() - questionStart.current) / 1000);

      if (isCorrect) {
        haptic.notify("success");
        setXpEarned((prev) => prev + (q.difficulty === "Hard" ? 15 : q.difficulty === "Medium" ? 10 : 5));
      } else {
        haptic.notify("error");
      }

      setResults((prev) => [...prev, isCorrect]);

      saveQuestion({
        question_id: q.id,
        topic: q.topic,
        subTopic: q.subTopic,
        correct: isCorrect,
        time_spent_seconds: timeSpent,
        difficulty: q.difficulty,
      });
    },
    [phase, q, haptic, saveQuestion]
  );

  const handleNext = useCallback(() => {
    if (current < DRILL_SIZE - 1) {
      setCurrent((prev) => prev + 1);
      setSelected(null);
      setPhase("answering");
      questionStart.current = Date.now();
    } else {
      setPhase("summary");
      saveSession({
        mode: "telegram-drill",
        topic: "Mixed",
        total_questions: DRILL_SIZE,
        correct_count: results.filter(Boolean).length + (selected === q?.correct ? 1 : 0),
      });
    }
  }, [current, results, selected, q, saveSession]);

  useTelegramNav({
    backPath: "/tg",
    showBack: phase !== "summary",
    mainButton:
      phase === "feedback"
        ? {
            text: current < DRILL_SIZE - 1 ? "Next Question" : "See Results",
            onClick: handleNext,
          }
        : phase === "summary"
        ? {
            text: "Back to Home",
            onClick: () => router.push("/tg"),
          }
        : undefined,
  });

  // ── Summary screen ──
  if (phase === "summary") {
    const accuracy = Math.round((correctCount / DRILL_SIZE) * 100);
    return (
      <div className="flex min-h-[80vh] flex-col items-center justify-center p-6 animate-fade-up">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-primary to-emerald-400 shadow-[0_8px_32px_rgba(46,204,113,0.25)]">
          <Trophy size={32} weight="fill" className="text-white" />
        </div>
        <h2 className="mt-5 text-xl font-black text-foreground">Drill Complete!</h2>
        <p className="mt-1 text-sm text-muted">Nice work finishing that round.</p>

        <div className="mt-6 grid w-full max-w-xs grid-cols-3 gap-3">
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3 text-center">
            <p className="text-lg font-black text-primary">{correctCount}/{DRILL_SIZE}</p>
            <p className="text-[10px] font-semibold text-muted">Correct</p>
          </div>
          <div className="rounded-2xl border border-amber-200/60 bg-amber-50 p-3 text-center">
            <p className="text-lg font-black text-amber-600">{accuracy}%</p>
            <p className="text-[10px] font-semibold text-muted">Accuracy</p>
          </div>
          <div className="rounded-2xl border border-orange-200/60 bg-orange-50 p-3 text-center">
            <p className="text-lg font-black text-orange-500">+{xpEarned}</p>
            <p className="text-[10px] font-semibold text-muted">XP</p>
          </div>
        </div>

        {/* Question review */}
        <div className="mt-6 w-full max-w-xs space-y-2">
          {drillQuestions.map((dq, i) => (
            <div
              key={dq.id}
              className={`flex items-center gap-2.5 rounded-xl border p-3 ${
                results[i] ? "border-primary/20 bg-primary/5" : "border-coral/20 bg-coral/5"
              }`}
            >
              {results[i] ? (
                <CheckCircle size={16} weight="fill" className="shrink-0 text-primary" />
              ) : (
                <XCircle size={16} weight="fill" className="shrink-0 text-coral" />
              )}
              <span className="text-xs font-medium text-foreground line-clamp-1">
                Q{i + 1}: {dq.skill}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Question screen ──
  if (!q) return null;

  return (
    <div className="flex min-h-[80vh] flex-col p-5 animate-fade-up">
      {/* Progress dots */}
      <div className="flex items-center justify-center gap-2 mb-5">
        {drillQuestions.map((_, i) => (
          <div
            key={i}
            className={`h-2 rounded-full transition-all duration-300 ${
              i < current
                ? results[i]
                  ? "w-6 bg-primary"
                  : "w-6 bg-coral"
                : i === current
                ? "w-8 bg-primary"
                : "w-2 bg-border"
            }`}
          />
        ))}
      </div>

      {/* Question meta */}
      <div className="flex items-center gap-2 mb-3">
        <span className="rounded-md bg-surface px-2 py-0.5 text-[10px] font-bold text-muted ring-1 ring-border/50">
          {q.topic}
        </span>
        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
          q.difficulty === "Hard"
            ? "bg-coral/10 text-coral"
            : q.difficulty === "Medium"
            ? "bg-amber-50 text-amber-600"
            : "bg-primary/10 text-primary"
        }`}>
          {q.difficulty}
        </span>
      </div>

      {/* Passage (if applicable) */}
      {passage && passage.id !== 0 && passage.id !== 5 && (
        <div className="mb-4 max-h-32 overflow-y-auto rounded-xl border border-border bg-surface/50 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted mb-1">{passage.title}</p>
          <p className="text-xs leading-relaxed text-muted whitespace-pre-line">{passage.content}</p>
        </div>
      )}

      {/* Question */}
      <p className="text-sm font-bold leading-snug text-foreground mb-4">
        {q.question}
      </p>

      {/* Choices */}
      <div className="space-y-2.5 flex-1">
        {q.choices.map((c) => {
          const isSelected = selected === c.label;
          const isCorrect = c.label === q.correct;
          const showResult = phase === "feedback";

          let style = "border-border bg-white";
          if (showResult && isCorrect) {
            style = "border-primary bg-primary/5 ring-1 ring-primary/20";
          } else if (showResult && isSelected && !isCorrect) {
            style = "border-coral bg-coral/5 ring-1 ring-coral/20 animate-shake";
          } else if (isSelected && !showResult) {
            style = "border-primary/40 bg-primary/5";
          }

          return (
            <button
              key={c.label}
              onClick={() => handleSelect(c.label)}
              disabled={phase !== "answering"}
              className={`flex w-full items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all active:scale-[0.98] ${style}`}
            >
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  showResult && isCorrect
                    ? "bg-primary text-white"
                    : showResult && isSelected && !isCorrect
                    ? "bg-coral text-white"
                    : "bg-surface text-muted ring-1 ring-border"
                }`}
              >
                {showResult && isCorrect ? (
                  <CheckCircle size={14} weight="fill" />
                ) : showResult && isSelected && !isCorrect ? (
                  <XCircle size={14} weight="fill" />
                ) : (
                  c.label
                )}
              </span>
              <span className="text-[13px] leading-snug text-foreground">{c.text}</span>
            </button>
          );
        })}
      </div>

      {/* Explanation (shown on feedback) */}
      {phase === "feedback" && (
        <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3.5 animate-slide-up-in">
          <p className="text-[10px] font-bold uppercase tracking-wider text-primary mb-1">Explanation</p>
          <p className="text-xs leading-relaxed text-foreground">{q.explanation}</p>
        </div>
      )}
    </div>
  );
}
