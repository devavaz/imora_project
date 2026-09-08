"use client";

import { useEffect, useRef, useState } from "react";

import { accuracyPct, charStates, correctChars, netWpm } from "@/lib/exercises/typing";
import type { TypingExercise } from "@/lib/exercises/types";

/**
 * Write — the top rung. The sentence is on screen; type it out.
 *
 * The box is a reconstruction of the test-day answer box rather than a
 * textarea with a nice border: Arial, no spellchecker, no autocorrect, no
 * autocapitalise, no paste. A drill that quietly fixed "recieve" would be
 * training hands for a box that will not.
 *
 * The input lies *over* the sentence with transparent letters and a
 * transparent caret, so the only cursor on screen is the one drawn under the
 * next character to type. That is what lets the marking live in the sentence
 * itself — correct characters darken as they land, a mistyped one is marked
 * and left standing — instead of in a second copy of the text underneath.
 *
 * The clock is the component's own, and starts on the first keystroke rather
 * than on the exercise appearing: reading the sentence first is free. The
 * speed it produces is the only number on this screen the exam will also
 * collect, so it stays on screen after the exercise settles.
 */
const COPY = {
  aria: "Type the sentence",
  hint: "Type it out. A wrong letter is marked and left standing — the box you get on test day has no spellchecker either.",
  wpm: "wpm",
  accurate: "accurate",
  mistyped: "mistyped",
  /**
   * The box is full and the copy still does not match.
   *
   * Without this the reader is stranded: the caret has run off the end, the
   * counter reads 69 / 69, and the only thing on screen saying why nothing
   * happened is a single coral letter somewhere in the middle. The exercise
   * settles on an exact match and cannot be talked out of it, so the least it
   * owes them is a count of what is left.
   */
  fix: (n: number) => `${n} letter${n === 1 ? "" : "s"} still wrong — go back and fix ${n === 1 ? "it" : "them"}.`,
};

export default function Typing({
  exercise,
  typed,
  slips,
  settled,
  revealed,
  size = "md",
  onType,
}: {
  exercise: TypingExercise;
  /** What the reader has typed so far. Held by the deck, like every answer. */
  typed: string;
  /** Positions mistyped at any point — the deck's record, drawn here. */
  slips: ReadonlySet<number>;
  settled: boolean;
  revealed: boolean;
  size?: "md" | "lg";
  onType: (next: string) => void;
}) {
  const target = exercise.text;
  const states = charStates(target, typed);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const startedRef = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  /**
   * Where the real caret is.
   *
   * The textarea's own caret is transparent — the visible one is drawn under a
   * character of the sentence — so this has to follow `selectionStart` rather
   * than assume the end of the typed text. Assuming the end is what made the
   * arrow keys look broken: the caret moved, nothing on screen did, and a
   * reader trying to repair one letter had no way to see where they were and
   * no choice but to delete back to the mistake.
   */
  const [caret, setCaret] = useState(0);
  const syncCaret = () => setCaret(inputRef.current?.selectionStart ?? 0);

  useEffect(() => {
    if (!settled) inputRef.current?.focus();
  }, [settled]);


  // The clock starts on the first keystroke, not on the exercise appearing:
  // reading the sentence before starting is free. In an effect rather than in
  // the render that observed the keystroke, because a ref written during
  // render is a ref that lies on a re-render React throws away.
  const started = typed.length > 0;
  useEffect(() => {
    if (started && startedRef.current === null) startedRef.current = Date.now();
  }, [started]);

  useEffect(() => {
    if (settled) return;
    const id = setInterval(() => {
      if (startedRef.current) setElapsed((Date.now() - startedRef.current) / 1000);
    }, 250);
    return () => clearInterval(id);
  }, [settled]);

  const wpm = netWpm(correctChars(target, typed), elapsed);
  // Wrong *now*, not ever — what the reader still has to repair, as against
  // `slips`, which is what the run cost them and never comes back down.
  const wrongNow = states.filter((state) => state === "bad").length;
  const full = typed.length === target.length;
  const accuracy = accuracyPct(settled ? target.length : typed.length || 1, slips.size);
  const text = size === "lg" ? "text-[19px] leading-[1.85]" : "text-[16px] leading-[1.8]";

  return (
    <div className="space-y-4">
      <div
        className="relative cursor-text rounded-2xl border border-border bg-surface px-4 py-4"
        // The textarea already covers the box, so a tap lands on it and focuses
        // by itself. This catches the padding only, and must not preventDefault:
        // on iOS a prevented touch is a soft keyboard that never opens.
        onClick={() => inputRef.current?.focus()}
      >
        <p
          className={`whitespace-pre-wrap break-words tracking-[0.01em] ${text}`}
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
          aria-hidden
        >
          {target.split("").map((ch, i) => {
            const state = states[i];
            const cursor = i === caret && !settled;
            return (
              <span
                key={i}
                className={[
                  "relative",
                  state === "ok" ? "text-foreground" : "",
                  state === "todo" ? "text-muted/45" : "",
                  state === "bad"
                    ? ch === " "
                      ? "bg-coral/25"
                      : "rounded-[2px] bg-coral/15 text-coral underline decoration-coral/70"
                    : "",
                  cursor
                    ? "before:absolute before:-left-px before:top-[0.15em] before:h-[1.15em] before:w-0.5 before:animate-pulse before:rounded-full before:bg-primary before:content-['']"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {ch}
              </span>
            );
          })}
          {/* The caret at the very end has no character to sit under. It only
              happens on a full box that still does not match — the state the
              reader is in when they are hunting the last wrong letter — so it
              is exactly when they need to see it. */}
          {caret >= target.length && !settled && (
            <span className="relative inline-block w-0 align-baseline before:absolute before:-left-px before:top-[0.15em] before:h-[1.15em] before:w-0.5 before:animate-pulse before:rounded-full before:bg-primary before:content-['']" />
          )}
        </p>

        <textarea
          ref={inputRef}
          value={typed}
          readOnly={settled}
          onChange={(e) => {
            onType(e.target.value);
            syncCaret();
          }}
          // Every way a caret can move: typing, arrows, Home/End, a click on
          // the sentence, tabbing back in. `onSelect` covers most of them and
          // the rest are cheap insurance — a caret drawn in the wrong place is
          // worse than no caret at all.
          onSelect={syncCaret}
          onKeyUp={syncCaret}
          onClick={syncCaret}
          onFocus={syncCaret}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            // A newline is never in the sentence, and Tab would take the focus
            // out of an exercise the reader is in the middle of.
            if (e.key === "Enter" || e.key === "Tab") e.preventDefault();
          }}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          autoComplete="off"
          aria-label={`${COPY.aria}: ${target}`}
          className={`absolute inset-0 h-full w-full resize-none rounded-2xl bg-transparent px-4 py-4 tracking-[0.01em] text-transparent caret-transparent outline-none selection:bg-primary/20 ${text}`}
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
        />
      </div>

      {settled && !revealed ? (
        <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-muted">
          <span>
            <span className="text-base font-bold tabular-nums text-foreground">{wpm}</span> {COPY.wpm}
          </span>
          <span>
            <span className="text-base font-bold tabular-nums text-foreground">{accuracy}%</span> {COPY.accurate}
          </span>
          {slips.size > 0 && (
            <span className="text-muted/80">
              {slips.size} {COPY.mistyped}
            </span>
          )}
        </p>
      ) : settled ? null : (
        <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted">
          <span className="tabular-nums">
            {typed.length} / {target.length}
          </span>
          {typed.length > 0 && (
            <span className="tabular-nums">
              {wpm} {COPY.wpm}
            </span>
          )}
          {full && wrongNow > 0 ? (
            <span className="min-w-0 flex-1 font-semibold text-coral">{COPY.fix(wrongNow)}</span>
          ) : (
            <span className="min-w-0 flex-1 text-muted/70">{COPY.hint}</span>
          )}
        </p>
      )}
    </div>
  );
}
