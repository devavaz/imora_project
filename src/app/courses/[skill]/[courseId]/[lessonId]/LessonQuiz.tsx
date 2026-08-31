"use client";

import { useRef, useState } from "react";
import { ArrowClockwise, CheckCircle, XCircle, Sparkle } from "@phosphor-icons/react";
import type { LessonQuizQuestion } from "@/data/courses/types";
import { playCorrect, playWrong } from "@/lib/sound";

/**
 * Knowledge-check quiz shown in the lesson practice pane.
 * One question at a time: pick → see why → continue. Any score can finish.
 */
export default function LessonQuiz({
  questions,
  barClass,
  tintClass,
  onResult,
}: {
  questions: LessonQuizQuestion[];
  /** Solid skill colour, e.g. "bg-coral" (from SKILL_META.bar). */
  barClass: string;
  /** Skill text tint, e.g. "text-coral". */
  tintClass: string;
  /** `null` while in progress / after retry; otherwise the final correct count. */
  onResult: (correct: number | null) => void;
}) {
  const [current, setCurrent] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const scoreRef = useRef(0);

  const finished = current >= questions.length;
  const q = finished ? null : questions[current];

  const reset = () => {
    setCurrent(0);
    setPicked(null);
    setCorrectCount(0);
    scoreRef.current = 0;
    onResult(null);
  };

  const pick = (ci: number) => {
    if (picked !== null || !q) return;
    setPicked(ci);
    const scored = ci === q.answer;
    if (scored) {
      scoreRef.current += 1;
      setCorrectCount(scoreRef.current);
      playCorrect();
    } else {
      playWrong();
    }
  };

  const advance = () => {
    if (picked === null || !q) return;
    const next = current + 1;
    if (next >= questions.length) onResult(scoreRef.current);
    setCurrent(next);
    setPicked(null);
  };

  const answeredSoFar = finished ? questions.length : current;
  const progress = Math.round((answeredSoFar / questions.length) * 100);

  return (
    <section>
      <div className="mb-5">
        <p className="text-[11px] font-black uppercase tracking-wider text-muted">
          Bilimni tekshirish
        </p>
        <p className="mt-0.5 text-xs font-medium text-muted">
          {finished ? "Yakunlandi" : `${current + 1}-savol, jami ${questions.length} ta`}
        </p>
      </div>

      <div className="mb-6 h-1 overflow-hidden rounded-full bg-border/60">
        <div className={`h-full rounded-full ${barClass} transition-all duration-500`} style={{ width: `${progress}%` }} />
      </div>

      {!finished && q ? (
        <div key={current} className="animate-in fade-in slide-in-from-right-4 duration-300">
          <h2 className="mb-2 text-lg font-semibold tracking-tight text-foreground">{q.q}</h2>
          <p className="mb-6 text-[13px] italic text-muted">Davom etish uchun javobni tanlang.</p>

          <div className="space-y-3">
            {q.choices.map((choice, ci) => {
              const answered = picked !== null;
              const isPicked = picked === ci;
              const isKey = ci === q.answer;
              let box = "border-border bg-background hover:border-foreground/25 hover:bg-surface";
              if (answered) {
                if (isKey) box = "border-primary/40 bg-primary/8 text-foreground";
                else if (isPicked) box = "border-coral/40 bg-coral/8 text-foreground";
                else box = "border-border bg-background opacity-50";
              }
              return (
                <button
                  key={ci}
                  type="button"
                  onClick={() => pick(ci)}
                  disabled={answered}
                  className={`flex w-full items-center gap-3 ${answered ? "cursor-default" : "cursor-pointer"}`}
                >
                  <span
                    className={`w-5 shrink-0 text-center text-sm font-bold tabular-nums ${
                      answered && isKey
                        ? "text-primary"
                        : answered && isPicked
                          ? "text-coral"
                          : "text-muted"
                    }`}
                  >
                    {ci + 1}
                  </span>
                  <span
                    className={`flex min-h-[3rem] flex-1 items-center justify-center rounded-lg border px-4 py-3 text-center text-sm font-medium text-foreground/85 transition-all ${box}`}
                  >
                    {choice}
                  </span>
                </button>
              );
            })}
          </div>

          {picked !== null && (
            <div className="mt-4 space-y-3">
              <div
                className={`flex items-center gap-2 text-[13px] font-bold ${
                  picked === q.answer ? "text-primary" : "text-coral"
                }`}
              >
                {picked === q.answer ? (
                  <CheckCircle size={16} weight="fill" />
                ) : (
                  <XCircle size={16} weight="fill" />
                )}
                {picked === q.answer ? "To'g'ri" : "Afsuski, yo'q"}
              </div>
              {q.explanation && (
                <p className="text-sm leading-relaxed text-muted">{q.explanation}</p>
              )}
              <button
                type="button"
                onClick={advance}
                className="inline-flex items-center rounded-lg bg-foreground px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-foreground/90"
              >
                {current + 1 >= questions.length ? "Natijani ko'rish" : "Davom etish"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="animate-in fade-in zoom-in-95 duration-300 flex flex-col items-center gap-2 py-10 text-center">
          <Sparkle size={28} weight="fill" className={tintClass} />
          <p className="text-lg font-black text-foreground">
            {correctCount}/{questions.length} ta to&apos;g&apos;ri javob
          </p>
          <p className="text-sm font-medium text-muted">Endi darsni yakunlashingiz mumkin.</p>
          <button
            type="button"
            onClick={reset}
            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-surface"
          >
            <ArrowClockwise size={15} weight="bold" />
            Qayta urinish
          </button>
        </div>
      )}
    </section>
  );
}
