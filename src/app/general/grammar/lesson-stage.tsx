"use client";

import { useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowRight,
  Check,
  SealCheck,
  Trophy,
  X,
} from "@phosphor-icons/react";
import { LESSONS, type Lesson } from "./grammar-data";

/**
 * Opening lesson shell — Imora pieces, laid out like a focused player:
 * progress on the top, the work in the middle, one action on the bottom.
 *
 * The path rail is a different surface. Don't restyle it from here.
 */

function marked(text: string, key: string, tone: "good" | "bad") {
  return text.split(/(\*\*[^*]+\*\*)/g).map((chunk, i) =>
    chunk.startsWith("**") && chunk.endsWith("**") ? (
      <span
        key={`${key}-${i}`}
        className={`rounded px-1 font-bold ${
          tone === "good" ? "bg-primary/12 text-primary" : "bg-coral/12 text-coral line-through"
        }`}
      >
        {chunk.slice(2, -2)}
      </span>
    ) : (
      <span key={`${key}-${i}`}>{chunk}</span>
    ),
  );
}

export default function LessonStage({
  lesson,
  index,
  wasDone,
  onCleared,
  onNext,
}: {
  lesson: Lesson;
  index: number;
  wasDone: boolean;
  /** Receives the pressed button so the XP badge can fly out of it. */
  onCleared: (id: string, source: HTMLElement) => void;
  onNext: () => void;
}) {
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [hits, setHits] = useState<boolean[]>([]);

  const drill = lesson.drills[step];
  const cleared = step >= lesson.drills.length;
  const correct = checked && choice === drill?.answer;
  const score = hits.filter(Boolean).length;
  const last = index === LESSONS.length - 1;

  const check = () => {
    if (choice === null || checked) return;
    setChecked(true);
    setHits((prev) => [...prev, choice === drill.answer]);
  };

  const tryAgain = () => {
    setChoice(null);
    setChecked(false);
  };

  const advance = (source: HTMLElement) => {
    const next = step + 1;
    setChoice(null);
    setChecked(false);
    setStep(next);
    if (next >= lesson.drills.length) onCleared(lesson.id, source);
  };

  const replay = () => {
    setHits([]);
    setChoice(null);
    setChecked(false);
    setStep(0);
  };

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
      <header className="flex shrink-0 items-center gap-3 px-5 py-3.5 max-md:px-4">
        <div
          className="flex min-w-0 flex-1 items-center gap-1.5"
          aria-label={`Question ${Math.min(step + 1, lesson.drills.length)} of ${lesson.drills.length}`}
        >
          {lesson.drills.map((_, i) => {
            const done = i < hits.length;
            const live = i === step && !cleared;
            return (
              <span
                key={i}
                className={`h-2 rounded-full transition-colors ${
                  done
                    ? hits[i]
                      ? "flex-1 bg-primary"
                      : "flex-1 bg-coral"
                    : live
                      ? "flex-[1.4] bg-primary/35"
                      : "w-2 shrink-0 bg-border"
                }`}
              />
            );
          })}
        </div>
        {wasDone && (
          <span className="tag text-primary">
            <SealCheck size={13} weight="fill" />
            Cleared
          </span>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 py-4 max-md:px-4">
        <div className="my-auto w-full max-w-[34rem] text-center">
          <h1 className="text-[1.75rem] font-bold tracking-tight text-foreground max-md:text-xl">
            {lesson.title}
          </h1>
          <p className="mx-auto mt-2 max-w-[42ch] text-sm leading-relaxed text-muted">
            {lesson.rule}
          </p>

          <div className="mt-6 grid gap-2 text-left sm:grid-cols-2">
            {(
              [
                { tone: "good", data: lesson.right, Icon: Check },
                { tone: "bad", data: lesson.wrong, Icon: X },
              ] as const
            ).map(({ tone, data, Icon }) => (
              <div
                key={tone}
                className="flex gap-3 rounded-lg bg-surface/50 p-4 ring-1 ring-black/[0.05]"
              >
                <Icon
                  size={14}
                  weight="bold"
                  className={`mt-1 shrink-0 ${tone === "good" ? "text-primary" : "text-coral"}`}
                />
                <p
                  className={`text-[15px] font-semibold leading-relaxed ${
                    tone === "good" ? "text-foreground" : "text-foreground/55"
                  }`}
                >
                  {marked(data.sentence, tone, tone)}
                </p>
              </div>
            ))}
          </div>

          {cleared ? (
            <div className="mt-8">
              <span className="gp-pop mx-auto grid h-12 w-12 rotate-45 place-items-center rounded-[14px] bg-primary shadow-[0_10px_28px_-10px_var(--brand-glow)]">
                {last ? (
                  <Trophy size={19} weight="fill" className="-rotate-45 text-white" />
                ) : (
                  <Check size={20} weight="bold" className="-rotate-45 text-white" />
                )}
              </span>
              <h2 className="mt-4 text-lg font-bold text-foreground">
                {last ? "Path complete" : "Lesson cleared"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {score} of {lesson.drills.length} first time
              </p>
            </div>
          ) : (
            <div className="mt-8">
              <p className="text-lg font-semibold leading-relaxed text-foreground max-md:text-base">
                {drill.prompt.split("___").map((part, i, all) => (
                  <span key={i}>
                    {part}
                    {i < all.length - 1 && (
                      <span
                        className={`mx-1 inline-block min-w-[84px] border-b-2 text-center font-bold ${
                          checked
                            ? correct
                              ? "border-primary text-primary"
                              : "border-coral text-coral"
                            : "border-foreground/70 text-muted"
                        }`}
                      >
                        {checked && choice !== null ? drill.options[choice] : "?"}
                      </span>
                    )}
                  </span>
                ))}
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {drill.options.map((option, i) => {
                  const selected = choice === i;
                  const tone = !checked
                    ? selected
                      ? "bg-primary/10 text-primary ring-primary"
                      : "bg-white text-foreground ring-black/[0.07] hover:ring-primary/45"
                    : i === drill.answer
                      ? "bg-primary/10 text-primary ring-primary"
                      : selected
                        ? "bg-coral/10 text-coral ring-coral gp-shake"
                        : "bg-white text-muted/60 ring-black/[0.05]";
                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={checked}
                      data-drill-option={i === 0 ? "first" : undefined}
                      onClick={() => setChoice(i)}
                      className={`rounded-lg px-5 py-2.5 text-sm font-bold ring-1 transition-all active:scale-[0.97] disabled:active:scale-100 ${tone}`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={replay}
                className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-foreground"
              >
                <ArrowCounterClockwise size={13} weight="bold" />
                Start over
              </button>
            </div>
          )}
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-center gap-2 border-t border-border/50 px-5 py-4 max-md:px-4">
        {cleared ? (
          <>
            <button
              type="button"
              onClick={replay}
              className="rounded-lg bg-surface px-5 py-3 text-sm font-bold text-foreground ring-1 ring-black/[0.06] transition-all hover:bg-white active:scale-[0.97]"
            >
              Play again
            </button>
            {!last && (
              <button
                type="button"
                onClick={onNext}
                className="flex items-center gap-2 rounded-lg bg-primary px-8 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
              >
                Next lesson
                <ArrowRight size={15} weight="bold" />
              </button>
            )}
          </>
        ) : checked && !correct ? (
          <>
            <p className="mr-auto rounded-lg bg-surface px-3 py-2 text-[13px] font-semibold text-foreground">
              Not quite right.
            </p>
            <button
              type="button"
              onClick={tryAgain}
              className="rounded-lg bg-primary px-8 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
            >
              Try again
            </button>
          </>
        ) : checked && correct ? (
          <div className="flex w-full flex-col items-center gap-2 sm:flex-row sm:justify-center">
            <p className="text-[13px] leading-snug text-muted max-sm:text-center">{drill.why}</p>
            <button
              type="button"
              onClick={(e) => advance(e.currentTarget)}
              className="flex shrink-0 items-center gap-2 rounded-lg bg-primary px-8 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
            >
              {step === lesson.drills.length - 1 ? "Finish" : "Continue"}
              <ArrowRight size={15} weight="bold" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={choice === null}
            onClick={check}
            className="rounded-lg bg-primary px-16 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97] disabled:bg-surface disabled:text-muted disabled:ring-1 disabled:ring-black/[0.06]"
          >
            Check
          </button>
        )}
      </footer>
    </section>
  );
}
