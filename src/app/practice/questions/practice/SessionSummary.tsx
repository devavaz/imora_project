"use client";

import { useState, useEffect } from "react";
import {
  Target,
  ArrowCounterClockwise,
  Lightning,
} from "@phosphor-icons/react";
import { type Question } from "../data";

export type QStatus = "unanswered" | "correct" | "incorrect";
export interface QState {
  status: QStatus;
  selected: string | null;
  markedForReview: boolean;
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function SessionSummary({
  answeredCount,
  correctCount,
  timerSeconds,
  qStates,
  onRestart,
  onReviewMistakes,
  questions,
}: {
  answeredCount: number;
  correctCount: number;
  timerSeconds: number;
  qStates: Record<number, QState>;
  onRestart: () => void;
  onReviewMistakes: () => void;
  questions: Question[];
}) {
  const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
  const [displayAcc, setDisplayAcc] = useState(0);
  const [displayXp, setDisplayXp] = useState(0);
  const xpEarned = correctCount * 12;

  useEffect(() => {
    let frame: number;
    const start = performance.now();
    const duration = 1200;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayAcc(Math.round(eased * accuracy));
      setDisplayXp(Math.round(eased * xpEarned));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [accuracy, xpEarned]);

  const grade = accuracy >= 90 ? "S" : accuracy >= 75 ? "A" : accuracy >= 60 ? "B" : "C";
  const gradeColor =
    grade === "S" ? "text-primary border-primary/40 bg-primary/10" :
    grade === "A" ? "text-violet-500 border-violet-300 bg-violet-50" :
    grade === "B" ? "text-amber-500 border-amber-300 bg-amber-50" :
    "text-muted border-border bg-surface";
  const gradeGlow =
    grade === "S" ? "shadow-[0_0_30px_rgba(46,204,113,0.25)]" :
    grade === "A" ? "shadow-[0_0_30px_rgba(167,139,250,0.25)]" : "";

  const skillErrors: Record<string, number> = {};
  Object.entries(qStates).forEach(([idStr, state]) => {
    if (state.status === "incorrect") {
      const q = questions.find((q) => q.id === Number(idStr));
      if (q) skillErrors[q.skill] = (skillErrors[q.skill] ?? 0) + 1;
    }
  });
  const weakSpots = Object.entries(skillErrors)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([skill]) => skill);

  const streakKept = accuracy >= 60;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="animate-summary-in w-full max-w-md rounded-3xl border border-border/60 bg-white shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-primary via-emerald-400 to-teal-400" />

        <div className="p-7">
          <div className="mb-6 text-center">
            <div className={`mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-2xl border-2 text-4xl font-black ${gradeColor} ${gradeGlow}`}>
              {grade}
            </div>
            <h2 className="text-xl font-black text-foreground">Session Complete!</h2>
            <p className="mt-1 text-sm text-muted">{answeredCount} questions answered</p>
          </div>

          <div className="mb-5 grid grid-cols-3 gap-3">
            {[
              { label: "Accuracy", value: `${displayAcc}%`, color: "text-primary" },
              { label: "XP Earned", value: `+${displayXp}`, color: "text-amber-500" },
              { label: "Time", value: formatTime(timerSeconds), color: "text-blue-500" },
            ].map((s) => (
              <div key={s.label} className="flex flex-col items-center rounded-xl border border-border/60 bg-surface py-3">
                <span className={`text-2xl font-black ${s.color}`}>{s.value}</span>
                <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-muted">{s.label}</span>
              </div>
            ))}
          </div>

          <div className="mb-5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-muted">
              <span>{correctCount} correct</span>
              <span>{answeredCount - correctCount} incorrect</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-primary transition-all duration-1000"
                style={{ width: `${displayAcc}%` }}
              />
            </div>
          </div>

          <div className={`mb-4 flex items-center gap-3 rounded-xl border px-4 py-3 ${streakKept ? "border-primary/25 bg-primary/5" : "border-red-200 bg-red-50"}`}>
            <span className="text-xl">{streakKept ? "🔥" : "💔"}</span>
            <div>
              <p className={`text-sm font-bold ${streakKept ? "text-primary" : "text-red-500"}`}>
                {streakKept ? "Streak maintained! 3 days 🎉" : "Streak broken — come back tomorrow"}
              </p>
              <p className="text-xs text-muted">{streakKept ? "Keep going tomorrow to hit 4 days" : "Practice daily to build your streak"}</p>
            </div>
          </div>

          {weakSpots.length > 0 && (
            <div className="mb-5 rounded-xl border border-amber-200/70 bg-amber-50/70 p-3.5">
              <div className="mb-1.5 flex items-center gap-1.5">
                <Target size={13} weight="fill" className="text-amber-500" />
                <span className="text-xs font-bold text-amber-600">Needs work</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {weakSpots.map((s) => (
                  <span key={s} className="rounded-lg bg-white border border-amber-200 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2.5">
            <button
              onClick={onReviewMistakes}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border/70 bg-surface py-3 text-sm font-bold text-foreground transition-all hover:bg-border/30 hover:border-border"
            >
              <ArrowCounterClockwise size={15} weight="bold" />
              Review Mistakes
            </button>
            <button
              onClick={onRestart}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-black text-white shadow-lg shadow-primary/20 transition-all hover:bg-primary-hover hover:shadow-xl hover:shadow-primary/25 active:scale-[0.98]"
            >
              <Lightning size={15} weight="fill" />
              Run Another Round
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
