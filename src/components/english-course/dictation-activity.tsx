"use client";

import { useCallback, useRef, useState } from "react";
import { ArrowRight, Check, Eye, EyeSlash, SpeakerHigh } from "@phosphor-icons/react";
import type { DictationItem } from "@/lib/english-course/types";
import ActivityShell from "./activity-shell";

function speak(text: string, rate = 1) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = rate;
  window.speechSynthesis.speak(u);
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
}

type ItemState = "idle" | "checking" | "correct" | "wrong";

export default function DictationActivity({
  sentences,
  onBack,
  onDone,
}: {
  sentences: DictationItem[];
  onBack: () => void;
  onDone: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [state, setState] = useState<ItemState>("idle");
  const [showAnswer, setShowAnswer] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const total = sentences.length;
  const current = sentences[index];
  const isLast = index >= total - 1;

  const handleSpeak = useCallback(
    (rate = 1) => speak(current.sentence, rate),
    [current.sentence],
  );

  const handleCheck = () => {
    if (!typed.trim()) return;
    const match = normalize(typed) === normalize(current.sentence);
    setState(match ? "correct" : "wrong");
  };

  const advance = () => {
    if (isLast) {
      onDone();
      return;
    }
    setIndex((i) => i + 1);
    setTyped("");
    setState("idle");
    setShowAnswer(false);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const retry = () => {
    setTyped("");
    setState("idle");
    inputRef.current?.focus();
  };

  const settled = state === "correct" || state === "wrong";

  return (
    <ActivityShell title="Dictation" current={index + 1} total={total} onBack={onBack}>
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-8">
        <div className="w-full max-w-[28rem] space-y-6">
          {/* Speaker buttons */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleSpeak(1)}
              className="grid h-14 w-14 place-items-center rounded-full bg-primary text-white shadow-md transition-transform active:scale-95"
              aria-label="Play at normal speed"
            >
              <SpeakerHigh size={24} weight="fill" />
            </button>
            <button
              type="button"
              onClick={() => handleSpeak(0.7)}
              className="grid h-10 w-10 place-items-center rounded-full bg-surface text-muted ring-1 ring-border transition-transform active:scale-95"
              aria-label="Play slowly"
            >
              <SpeakerHigh size={16} weight="bold" />
            </button>
          </div>

          <p className="text-center text-[13px] text-muted">
            Listen and type what you hear.
          </p>

          {/* Input */}
          <div className="relative">
            <textarea
              ref={inputRef}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={settled}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (!settled) handleCheck();
                }
              }}
              rows={2}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Type what you hear…"
              className={`w-full resize-none rounded-xl border bg-white px-4 py-3 text-[16px] leading-relaxed outline-none transition-colors placeholder:text-muted/50 ${
                state === "correct"
                  ? "border-primary/40 text-primary"
                  : state === "wrong"
                    ? "border-coral/40 text-coral"
                    : "border-border focus:border-primary/40"
              }`}
            />
          </div>

          {/* Show/hide answer */}
          {settled && (
            <button
              type="button"
              onClick={() => setShowAnswer((v) => !v)}
              className="mx-auto flex items-center gap-1.5 text-[12px] font-semibold text-muted transition-colors hover:text-foreground"
            >
              {showAnswer ? <EyeSlash size={13} weight="bold" /> : <Eye size={13} weight="bold" />}
              {showAnswer ? "Hide answer" : "Show answer"}
            </button>
          )}

          {showAnswer && (
            <div className="rounded-xl bg-primary/[0.05] px-4 py-3 text-[15px] leading-relaxed text-foreground ring-1 ring-primary/15">
              {current.sentence}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      {!settled ? (
        <footer className="shrink-0 border-t border-border/50 px-5 py-4 max-md:px-4">
          <div className="mx-auto flex max-w-[28rem] justify-center">
            <button
              type="button"
              onClick={handleCheck}
              disabled={!typed.trim()}
              className="btn-solid flex items-center gap-2 px-10 text-sm font-bold disabled:opacity-40"
            >
              <Check size={16} weight="bold" />
              Check
            </button>
          </div>
        </footer>
      ) : (
        <footer
          className={`shrink-0 border-t px-5 py-4 max-md:px-4 ${
            state === "correct" ? "border-primary/20 bg-primary/[0.04]" : "border-coral/20 bg-coral/[0.04]"
          }`}
        >
          <div className="mx-auto flex max-w-[28rem] items-center gap-4">
            <span className={`text-sm font-bold ${state === "correct" ? "text-primary" : "text-coral"}`}>
              {state === "correct" ? "Correct!" : "Not quite."}
            </span>
            <div className="ml-auto flex gap-2">
              {state === "wrong" && (
                <button type="button" onClick={retry} className="btn-ghost px-4 text-sm font-bold">
                  Try again
                </button>
              )}
              <button
                type="button"
                onClick={advance}
                className="btn-solid flex items-center gap-2 px-6 text-sm font-bold"
              >
                {isLast ? "Finish" : "Continue"}
                <ArrowRight size={15} weight="bold" />
              </button>
            </div>
          </div>
        </footer>
      )}
    </ActivityShell>
  );
}
