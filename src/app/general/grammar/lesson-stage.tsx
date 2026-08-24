"use client";

import { useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowRight,
  Check,
  PenNib,
  SealCheck,
  Trophy,
  X,
} from "@phosphor-icons/react";
import { CHAPTERS, LESSONS, type Lesson } from "./grammar-data";

/**
 * The board — where the lesson is played.
 *
 * One lesson is: the rule in a sentence, the same structure shown right and
 * wrong side by side, then three drills. The wrong specimen is not decoration;
 * it is the sentence learners actually write, which is the thing worth looking
 * at.
 *
 * Answer state resets by remount — the parent keys this component on the
 * lesson id rather than syncing it in an effect.
 */

/** `**particle**` → the highlighted span. Sentences are authored, not input. */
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
  onCleared: (id: string) => void;
  onNext: () => void;
}) {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [hits, setHits] = useState<boolean[]>([]);

  const drill = lesson.drills[step];
  const cleared = step >= lesson.drills.length;
  const answered = picked !== null;
  const correct = answered && picked === drill?.answer;
  const score = hits.filter(Boolean).length;
  const last = index === LESSONS.length - 1;

  const answer = (option: number) => {
    if (answered) return;
    setPicked(option);
    setHits((prev) => [...prev, option === drill.answer]);
  };

  const advance = () => {
    const next = step + 1;
    setPicked(null);
    setStep(next);
    // Cleared in the handler, not an effect: this is a user action, and an
    // effect here would cascade a parent render on every lesson change.
    if (next >= lesson.drills.length) onCleared(lesson.id);
  };

  const replay = () => {
    setHits([]);
    setPicked(null);
    setStep(0);
  };

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden">
      <header className="flex items-center gap-2 border-b border-border/60 px-6 py-3.5 max-md:px-4">
        <PenNib size={16} weight="duotone" className="text-violet-500" />
        <span className="text-sm font-bold text-foreground">
          {CHAPTERS[lesson.chapter].label}
        </span>
        <span className="tag">
          Lesson {index + 1} of {LESSONS.length}
        </span>
        {wasDone && (
          <span className="tag ml-auto text-primary">
            <SealCheck size={13} weight="fill" />
            Cleared
          </span>
        )}
      </header>

      <div className="flex flex-1 flex-col justify-center overflow-y-auto p-6 max-md:p-4">
        <h1 className="text-2xl font-bold tracking-tight text-foreground max-md:text-xl">
          {lesson.title}
        </h1>
        <p className="mt-2 max-w-[56ch] text-sm leading-relaxed text-muted">{lesson.rule}</p>

        {/* The pair: what to write, and the sentence learners write instead. */}
        <div className="mt-5 grid gap-2.5 md:grid-cols-2">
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
          <div className="mt-6 rounded-lg bg-primary/[0.06] px-6 py-8 text-center ring-1 ring-primary/15">
            <div className="mx-auto flex h-14 w-14 items-center justify-center">
              <span className="gp-pop grid h-12 w-12 rotate-45 place-items-center rounded-[14px] bg-primary shadow-[0_10px_28px_-10px_var(--brand-glow)]">
                {last ? (
                  <Trophy size={19} weight="fill" className="-rotate-45 text-white" />
                ) : (
                  <Check size={20} weight="bold" className="-rotate-45 text-white" />
                )}
              </span>
            </div>
            <h2 className="mt-4 text-lg font-bold text-foreground">
              {last ? "Path complete" : "Lesson cleared"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {score} of {lesson.drills.length} first time
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={replay}
                className="flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-bold text-muted ring-1 ring-black/[0.07] transition-all hover:text-foreground active:scale-[0.97]"
              >
                <ArrowCounterClockwise size={15} weight="bold" />
                Play again
              </button>
              {!last && (
                <button
                  type="button"
                  onClick={onNext}
                  className="flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
                >
                  Next lesson
                  <ArrowRight size={15} weight="bold" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 border-t border-dashed border-border pt-5">
            <div
              className="flex items-center gap-1.5"
              aria-label={`Question ${step + 1} of ${lesson.drills.length}`}
            >
              {lesson.drills.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 w-7 rounded-full transition-colors ${
                    i < hits.length
                      ? hits[i]
                        ? "bg-primary"
                        : "bg-coral"
                      : i === step
                        ? "bg-primary/40"
                        : "bg-border"
                  }`}
                />
              ))}
              <span className="tag ml-auto">
                {step + 1}/{lesson.drills.length}
              </span>
            </div>

            <p className="mt-4 text-lg font-semibold leading-relaxed text-foreground max-md:text-base">
              {drill.prompt.split("___").map((part, i, all) => (
                <span key={i}>
                  {part}
                  {i < all.length - 1 && (
                    <span
                      className={`mx-1 inline-block min-w-[84px] border-b-2 text-center font-bold ${
                        answered
                          ? correct
                            ? "border-primary text-primary"
                            : "border-coral text-coral"
                          : "border-foreground/70 text-muted"
                      }`}
                    >
                      {answered ? drill.options[picked] : "?"}
                    </span>
                  )}
                </span>
              ))}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {drill.options.map((option, i) => {
                const isAnswer = i === drill.answer;
                const tone = !answered
                  ? "bg-white text-foreground ring-black/[0.07] hover:ring-primary/45"
                  : i === picked
                    ? correct
                      ? "bg-primary/10 text-primary ring-primary"
                      : "bg-coral/10 text-coral ring-coral gp-shake"
                    : isAnswer
                      ? "bg-primary/10 text-primary ring-primary/40"
                      : "bg-white text-muted/60 ring-black/[0.05]";
                return (
                  <button
                    key={option}
                    type="button"
                    disabled={answered}
                    data-drill-option={i === 0 ? "first" : undefined}
                    onClick={() => answer(i)}
                    className={`rounded-lg px-5 py-2.5 text-sm font-bold ring-1 transition-all active:scale-[0.97] disabled:active:scale-100 ${tone}`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 min-h-[124px] max-md:min-h-0">
              {answered && (
                <div className="gp-rise">
                  <p
                    className={`flex gap-2.5 rounded-lg px-4 py-3 text-[13px] leading-relaxed ring-1 ${
                    correct
                        ? "bg-primary/[0.06] text-foreground/80 ring-primary/15"
                        : "bg-coral/[0.06] text-foreground/80 ring-coral/15"
                    }`}
                  >
                    <span className={correct ? "text-primary" : "text-coral"} aria-hidden>
                      {correct ? <Check size={15} weight="bold" /> : <X size={15} weight="bold" />}
                    </span>
                    <span>{drill.why}</span>
                  </p>
                  <button
                    type="button"
                    onClick={advance}
                    className="mt-4 flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
                  >
                    {step === lesson.drills.length - 1 ? "Finish lesson" : "Next question"}
                    <ArrowRight size={15} weight="bold" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
