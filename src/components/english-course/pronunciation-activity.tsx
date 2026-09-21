"use client";

import { useCallback, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle, Microphone, SpeakerHigh, XCircle } from "@phosphor-icons/react";
import type { PronunciationItem } from "@/lib/english-course/types";
import ActivityShell from "./activity-shell";

function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.9;
  window.speechSynthesis.speak(u);
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "").trim();
}

type Verdict = "idle" | "listening" | "correct" | "wrong" | "unsupported";

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  readonly length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  results: { [index: number]: BrowserSpeechRecognitionResult };
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onnomatch: (() => void) | null;
  start: () => void;
}

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

declare global {
  interface Window {
    SpeechRecognition?: BrowserSpeechRecognitionConstructor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
  }
}

export default function PronunciationActivity({
  words,
  onBack,
  onDone,
}: {
  words: PronunciationItem[];
  onBack: () => void;
  onDone: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [verdict, setVerdict] = useState<Verdict>("idle");
  const [transcript, setTranscript] = useState("");

  const total = words.length;
  const word = words[index];
  const isLast = index >= total - 1;

  const handleSpeak = useCallback(() => speak(word.word), [word.word]);

  const handleRecord = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVerdict("unsupported");
      return;
    }

    setVerdict("listening");
    setTranscript("");

    const recognition = new SR();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;

    recognition.onresult = (event) => {
      let matched = false;
      for (let i = 0; i < event.results[0].length; i++) {
        const said = event.results[0][i].transcript;
        setTranscript(said);
        if (normalize(said) === normalize(word.word)) {
          matched = true;
          break;
        }
      }
      setVerdict(matched ? "correct" : "wrong");
    };

    recognition.onerror = () => setVerdict("wrong");
    recognition.onnomatch = () => setVerdict("wrong");
    recognition.start();
  }, [word.word]);

  const advance = () => {
    if (isLast) {
      onDone();
      return;
    }
    setIndex((i) => i + 1);
    setVerdict("idle");
    setTranscript("");
  };

  const retry = () => {
    setVerdict("idle");
    setTranscript("");
  };

  const ringColor =
    verdict === "correct"
      ? "ring-primary/40 shadow-[0_0_0_4px_rgba(var(--brand-rgb),0.12)]"
      : verdict === "wrong"
        ? "ring-coral/40 shadow-[0_0_0_4px_rgba(239,68,68,0.12)]"
        : "ring-border";

  const settled = verdict === "correct" || verdict === "wrong";

  return (
    <ActivityShell title="Pronunciation" current={index + 1} total={total} onBack={onBack}>
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-8">
        <div className="w-full max-w-[28rem] space-y-8">
          {/* Word display */}
          <div className={`rounded-2xl bg-white px-6 py-10 text-center ring-1 transition-all ${ringColor}`}>
            <p className="text-[32px] font-bold tracking-tight text-foreground">
              {word.word}
            </p>
            {word.phonetic && (
              <p className="mt-2 text-[15px] text-muted">{word.phonetic}</p>
            )}
          </div>

          {/* Transcript feedback */}
          {transcript && settled && (
            <div className="flex items-center justify-center gap-2">
              {verdict === "correct" ? (
                <CheckCircle size={18} weight="fill" className="text-primary" />
              ) : (
                <XCircle size={18} weight="fill" className="text-coral" />
              )}
              <span className={`text-sm font-semibold ${verdict === "correct" ? "text-primary" : "text-coral"}`}>
                You said: &ldquo;{transcript}&rdquo;
              </span>
            </div>
          )}

          {verdict === "unsupported" && (
            <p className="text-center text-[13px] text-muted">
              Speech recognition is not supported in this browser. Try Chrome.
            </p>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={handleSpeak}
              className="grid h-12 w-12 place-items-center rounded-full bg-surface text-muted ring-1 ring-border transition-transform active:scale-95"
              aria-label="Listen to the word"
            >
              <SpeakerHigh size={20} weight="fill" />
            </button>

            {verdict !== "unsupported" && (
              <button
                type="button"
                onClick={verdict === "listening" ? undefined : handleRecord}
                disabled={verdict === "listening"}
                className={`grid h-16 w-16 place-items-center rounded-full text-white shadow-md transition-transform active:scale-95 ${
                  verdict === "listening"
                    ? "animate-pulse bg-coral"
                    : "bg-primary"
                }`}
                aria-label={verdict === "listening" ? "Listening…" : "Record your pronunciation"}
              >
                <Microphone size={28} weight="fill" />
              </button>
            )}
          </div>

          {verdict === "idle" && (
            <p className="text-center text-[13px] text-muted">
              Say the word above to get pronunciation feedback.
            </p>
          )}
          {verdict === "listening" && (
            <p className="text-center text-[13px] text-muted">Listening…</p>
          )}

          {/* Prev / Next */}
          <div className="flex items-center justify-center gap-6">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => {
                if (index > 0) { setIndex(index - 1); setVerdict("idle"); setTranscript(""); }
              }}
              className="grid h-10 w-10 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground disabled:opacity-30"
            >
              <ArrowLeft size={18} weight="bold" />
            </button>
            <button
              type="button"
              disabled={index >= total - 1 && !settled}
              onClick={settled ? advance : () => { setIndex(index + 1); setVerdict("idle"); setTranscript(""); }}
              className="grid h-10 w-10 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground disabled:opacity-30"
            >
              <ArrowRight size={18} weight="bold" />
            </button>
          </div>
        </div>
      </div>

      {/* Footer */}
      {settled && (
        <footer
          className={`shrink-0 border-t px-5 py-4 max-md:px-4 ${
            verdict === "correct" ? "border-primary/20 bg-primary/[0.04]" : "border-coral/20 bg-coral/[0.04]"
          }`}
        >
          <div className="mx-auto flex max-w-[28rem] items-center gap-4">
            <span className={`text-sm font-bold ${verdict === "correct" ? "text-primary" : "text-coral"}`}>
              {verdict === "correct" ? "Well done!" : "Try again."}
            </span>
            <div className="ml-auto flex gap-2">
              {verdict === "wrong" && (
                <button type="button" onClick={retry} className="btn-ghost px-4 text-sm font-bold">
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={advance}
                className="btn-solid flex items-center gap-2 px-6 text-sm font-bold"
              >
                {isLast ? "Finish" : "Next"}
                <ArrowRight size={15} weight="bold" />
              </button>
            </div>
          </div>
        </footer>
      )}
    </ActivityShell>
  );
}
