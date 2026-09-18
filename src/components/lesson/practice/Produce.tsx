"use client";

import { useEffect, useRef } from "react";
import { CheckCircle, Circle } from "@phosphor-icons/react";

import { produceSource } from "@/lib/exercises/check";
import { runChecks } from "@/lib/exercises/produce";
import type { ExtendExercise, TransformExercise } from "@/lib/exercises/types";

/**
 * The production tier's one screen: what you were given, a box, and a list of
 * what the sentence has to do.
 *
 * `transform` and `extend` share it because they are the same act from the
 * reader's side — read something, type a sentence of your own underneath it —
 * and differ only in what is withheld (see `types.ts`). Two components would be
 * two layouts to keep in step for no difference the reader can see.
 *
 * **The checklist is the teaching, and it runs live.** It is not a marking
 * scheme shown afterwards; it is under the box from the first keystroke,
 * ticking as each thing lands. A reader who has never written a complex
 * sentence on purpose finds out what one is by watching "Starts with Although"
 * go green, then watching "Keeps both ideas" stay grey because they dropped
 * half the meaning getting there. That is a lesson no explanation delivers as
 * fast, and it costs nothing to run — every check is a string scan.
 *
 * **Nothing here says "correct".** The band at the foot of the deck says
 * *checks passed*, and the model answer appears the moment the exercise
 * settles, directly under the reader's own sentence. A constraint can prove a
 * job was done; only the comparison can show how well, so the comparison is
 * always offered. See the head of `types.ts` for the argument.
 *
 * The box is an ordinary textarea, not the test-day reconstruction `Typing`
 * uses. That box exists to measure keystrokes against a target and has to
 * refuse every convenience to do it honestly. This one is a place to think,
 * and a reader composing a sentence of their own is entitled to a spellchecker
 * — what is being graded here is the structure, and the exam's own box is
 * already drilled one rung below.
 */
const COPY = {
  given: "You are given",
  claim: "The argument so far",
  task: "Your job",
  placeholder: "Write your sentence here.",
  checklist: "Your sentence has to:",
  model: "A band 7 answer",
  compare: "Yours is not meant to match it. Read the two next to each other.",
};

export default function Produce({
  exercise,
  typed,
  settled,
  revealed,
  size = "md",
  onType,
}: {
  exercise: TransformExercise | ExtendExercise;
  /** What the reader has typed. Held by the deck, like every other answer. */
  typed: string;
  settled: boolean;
  revealed: boolean;
  size?: "md" | "lg";
  onType: (next: string) => void;
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const given = exercise.kind === "transform" ? exercise.source : [exercise.claim];
  const instruction = exercise.kind === "transform" ? exercise.instruction : exercise.move;
  const states = runChecks(typed, exercise.checks, produceSource(exercise));
  const text = size === "lg" ? "text-[15px]" : "text-sm";

  useEffect(() => {
    if (!settled) inputRef.current?.focus();
  }, [settled]);

  return (
    <div className="space-y-4">
      {/* What the reader is working from. Quoted rather than boxed as a
          question: it is material, and the thing they are about to write is
          the question. */}
      <div>
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
          {exercise.kind === "transform" ? COPY.given : COPY.claim}
        </p>
        <div className="space-y-1.5 border-l-2 border-border pl-3.5">
          {given.map((line, i) => (
            <p key={i} className={`leading-relaxed text-foreground/85 ${text}`}>
              {line}
            </p>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-primary">
          {COPY.task}
        </p>
        <p className={`font-semibold leading-relaxed text-foreground ${text}`}>{instruction}</p>
      </div>

      <textarea
        ref={inputRef}
        value={typed}
        readOnly={settled}
        onChange={(e) => onType(e.target.value.replace(/[\r\n]+/g, " "))}
        onKeyDown={(e) => {
          // Enter would submit nothing and Tab would take the focus out of an
          // exercise the reader is in the middle of. The deck's Check button
          // is the only way out.
          if (e.key === "Enter" || e.key === "Tab") e.preventDefault();
        }}
        rows={3}
        placeholder={COPY.placeholder}
        aria-label={instruction}
        className={`w-full resize-none rounded-2xl border border-border bg-surface px-4 py-3.5 leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted/60 focus:border-primary/50 ${text} ${
          settled ? "opacity-80" : ""
        }`}
      />

      <div>
        <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted">
          {COPY.checklist}
        </p>
        <ul className="space-y-1.5">
          {exercise.checks.map((check, i) => {
            const ok = states[i];
            return (
              <li key={i} className="flex items-start gap-2">
                {ok ? (
                  <CheckCircle size={16} weight="fill" className="mt-px shrink-0 text-primary" />
                ) : (
                  <Circle size={16} weight="bold" className="mt-px shrink-0 text-muted/40" />
                )}
                <span
                  className={`text-[13px] leading-snug ${
                    ok ? "font-semibold text-foreground" : "text-muted"
                  }`}
                >
                  {check.label}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {settled && (
        <div className="practice-rise rounded-2xl bg-secondary/40 px-4 py-3.5 ring-1 ring-border">
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
            {COPY.model}
          </p>
          <p className={`leading-relaxed text-foreground ${text}`}>{exercise.model}</p>
          {/* Only where the reader wrote something of their own. After a
              reveal the box already holds this exact sentence, and inviting
              them to compare it with itself is the screen talking to nobody. */}
          {!revealed && <p className="mt-2 text-xs leading-snug text-muted">{COPY.compare}</p>}
        </div>
      )}
    </div>
  );
}
