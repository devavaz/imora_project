"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, Check, Microphone, Quotes, SpeakerHigh } from "@phosphor-icons/react";

import { playCorrect, playWrong } from "@/lib/sound";
import { parseStress, type RoadmapAudio, type RoadmapWord } from "@/lib/roadmap/types";
import { cn } from "@/lib/utils";
import StepShell, { StepDone } from "../step-shell";
import { useClip } from "../use-clip";
import type { StepProps } from "./types";

/**
 * Pronunciation: find the stress, hear it, say it.
 *
 * Three moves per word, in the order a teacher would take them. **Tap the
 * loud syllable** before hearing anything — a guess made first is what shows
 * the reader their habit (Uzbek stresses the last syllable; English mostly
 * does not, and "re-new-a-BLE" is a word an examiner has to reconstruct).
 * Then the rendered voice confirms it, alone and inside the unit's sentence.
 * Then the reader **says it** and the browser's recogniser listens. That only
 * proves the word was recognisable — recognisers guess the intended word, so a
 * wrong stress usually still passes — and the copy says "recognised", never
 * "correct".
 *
 * The recogniser is a Chrome-and-Safari thing, and Brave and Telegram's
 * in-app browser expose one that fails every time. Without a working one the
 * third move becomes "say it three times" and the step still finishes — the
 * stress tap is the graded half, and it needs no microphone.
 */

type Stage = "tap" | "say";
type Heard = "idle" | "listening" | "yes" | "no" | "silent" | "blocked" | "offline";

interface Recognizer {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}

function recognizer(): (new () => Recognizer) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognizer;
    webkitSpeechRecognition?: new () => Recognizer;
    TelegramWebviewProxy?: unknown;
  };
  // Both expose the API and then fail with a network or permission error.
  const brave = "brave" in navigator;
  const telegram = w.TelegramWebviewProxy !== undefined || /Telegram/i.test(navigator.userAgent);
  if (brave || telegram) return null;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const bare = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

const noSubscribe = () => () => {};

export default function PronunciationStep({
  unit,
  audio,
  onComplete,
  onBack,
}: StepProps & { audio: RoadmapAudio | null }) {
  const words = unit.words;
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<Stage>("tap");
  const [tapped, setTapped] = useState<number | null>(null);
  const [heard, setHeard] = useState<Heard>("idle");
  const [said, setSaid] = useState("");
  const [finished, setFinished] = useState(false);
  const [stressHits, setStressHits] = useState(0);
  const [sayHits, setSayHits] = useState(0);
  const recRef = useRef<Recognizer | null>(null);
  const clip = useClip();
  // A browser fact that never changes, read without an effect; the server
  // assumes a recogniser so the microphone does not flash in on hydration.
  const canListen = useSyncExternalStore(
    noSubscribe,
    () => recognizer() !== null,
    () => true,
  );
  useEffect(() => () => recRef.current?.abort(), []);

  const word: RoadmapWord | undefined = words[index];
  const { syllables, stressed } = parseStress(word?.stress ?? "");
  const clips = word ? audio?.words[word.word] : undefined;

  const tap = (i: number) => {
    if (tapped !== null || !word) return;
    setTapped(i);
    if (i === stressed) {
      setStressHits((n) => n + 1);
      playCorrect();
    } else {
      playWrong();
    }
    clip.play(clips?.word);
  };

  const listen = useCallback(() => {
    const SR = recognizer();
    if (!SR || !word) return;
    recRef.current?.abort();
    const rec = new SR();
    rec.lang = "en-GB";
    rec.interimResults = false;
    rec.maxAlternatives = 5;
    let settled = false;
    // An aborted recogniser still fires its events; only the live one may
    // write state, or a stale "no" lands on the next word.
    const live = () => recRef.current === rec;
    rec.onresult = (e) => {
      if (!live()) return;
      const alts = Array.from(e.results[0] ?? []).map((a) => a.transcript);
      const hit = alts.some((t) => t.toLowerCase().split(/\s+/).some((x) => bare(x) === bare(word.word)));
      settled = true;
      setSaid(alts[0] ?? "");
      setHeard(hit ? "yes" : "no");
      if (hit) playCorrect();
    };
    rec.onerror = (e) => {
      if (!live() || e.error === "aborted") return;
      settled = true;
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        setHeard("blocked");
      } else if (e.error === "network") {
        setHeard("offline");
      } else {
        setHeard("silent");
      }
    };
    rec.onend = () => {
      if (live() && !settled) setHeard("silent");
    };
    recRef.current = rec;
    setSaid("");
    setHeard("listening");
    try {
      rec.start();
    } catch {
      setHeard("blocked");
    }
  }, [word]);

  const next = () => {
    if (heard === "yes") setSayHits((n) => n + 1);
    recRef.current?.abort();
    if (index + 1 >= words.length) {
      setFinished(true);
      onComplete({
        score: stressHits / words.length,
        label: `${stressHits}/${words.length} stress`,
      });
      return;
    }
    setIndex(index + 1);
    setStage("tap");
    setTapped(null);
    setHeard("idle");
    setSaid("");
  };

  if (finished) {
    return (
      <StepShell slug="pronunciation" title="Pronunciation" current={words.length} total={words.length} onBack={onBack}>
        <StepDone
          title={stressHits === words.length ? "Every stress, first time" : "Stress, found"}
          stats={[
            { label: "Stress found", value: `${stressHits}/${words.length}` },
            canListen
              ? { label: "Recognised", value: `${sayHits}/${words.length}` }
              : { label: "Words spoken", value: String(words.length) },
          ]}
          onContinue={onBack}
        />
      </StepShell>
    );
  }

  if (!word) return null;
  const tappedRight = tapped === stressed;

  return (
    <StepShell slug="pronunciation" title="Pronunciation" current={index} total={words.length} onBack={onBack}>
      <div className="flex flex-1 flex-col items-center justify-center px-5 py-8">
        <div className="w-full max-w-md space-y-7 text-center">
          <p className="text-[13px] font-semibold text-muted">
            {stage === "tap" ? "Which part is loudest?" : "Now say it"}
          </p>

          {/* The syllables are the answer buttons: the word *is* the question. */}
          <div className="flex flex-wrap items-end justify-center gap-1.5">
            {syllables.map((s, i) => {
              const isStress = i === stressed;
              const reveal = tapped !== null;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={reveal}
                  onClick={() => tap(i)}
                  className={cn(
                    "rounded-xl px-3 py-2 font-semibold tracking-tight transition-all",
                    reveal && isStress
                      ? "bg-[var(--rm-accent)] text-white text-[34px] leading-none"
                      : "text-[28px] leading-none",
                    !reveal && "bg-surface text-foreground hover:bg-[var(--rm-surface)] hover:text-[var(--rm-accent)] active:scale-95",
                    reveal && !isStress && i === tapped && "bg-coral/10 text-coral line-through decoration-2",
                    reveal && !isStress && i !== tapped && "text-foreground/60",
                  )}
                >
                  {reveal && isStress ? s.toUpperCase() : s}
                </button>
              );
            })}
          </div>
          <p className="font-mono text-sm text-muted">{word.ipa}</p>

          {tapped !== null && (
            <p className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", tappedRight ? "text-foreground" : "text-coral")}>
              {tappedRight && <Check size={15} weight="bold" className="text-primary" />}
              {tappedRight ? word.stress : `It's “${syllables[stressed]}” — ${word.stress}`}
            </p>
          )}

          {tapped !== null && (
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => clip.play(clips?.word)}
                disabled={!clips}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-border transition-colors hover:bg-surface",
                  clip.playing === clips?.word && "bg-primary/10 text-primary ring-primary/30",
                )}
              >
                <SpeakerHigh size={15} weight="fill" /> Word
              </button>
              <button
                type="button"
                onClick={() => clip.play(clips?.example)}
                disabled={!clips}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-border transition-colors hover:bg-surface",
                  clip.playing === clips?.example && "bg-primary/10 text-primary ring-primary/30",
                )}
              >
                <Quotes size={15} weight="fill" /> In a sentence
              </button>
            </div>
          )}
          {clip.playing === clips?.example && (
            <p className="text-[15px] leading-relaxed text-foreground/85">{word.example}</p>
          )}

          {stage === "say" && (
            <div className="space-y-3">
              {canListen ? (
                <>
                  <button
                    type="button"
                    onClick={listen}
                    disabled={heard === "listening"}
                    className={cn(
                      "mx-auto grid h-16 w-16 place-items-center rounded-full text-white shadow-md transition-transform active:scale-95",
                      heard === "listening" ? "animate-pulse bg-coral" : "bg-module-speaking",
                    )}
                    aria-label={heard === "listening" ? "Listening" : "Say the word"}
                  >
                    <Microphone size={28} weight="fill" />
                  </button>
                  <p
                    className={cn(
                      "text-sm",
                      heard === "yes" ? "font-semibold text-foreground" : heard === "idle" || heard === "listening" ? "text-muted" : "text-coral",
                    )}
                  >
                    {heard === "idle" && "Tap and say it."}
                    {heard === "listening" && "Listening…"}
                    {heard === "yes" && `Recognised. Check you leaned on “${syllables[stressed]}”.`}
                    {heard === "no" && `Heard “${said}”. Listen once more, lean on the stress, and try again.`}
                    {heard === "silent" && "Nothing came through. Try again, a little louder."}
                    {heard === "blocked" && "The microphone is blocked. Allow it in your browser, or just say the word out loud."}
                    {heard === "offline" && "Speech check needs an internet connection. Say the word out loud and move on."}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted">
                  Say it out loud three times, leaning on <span className="font-semibold text-foreground">{syllables[stressed]}</span>.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {tapped !== null && (
        <footer className="shrink-0 border-t border-border/70 px-5 py-4 max-md:px-4">
          <div className="mx-auto flex max-w-md justify-center">
            {stage === "tap" ? (
              <button type="button" onClick={() => setStage("say")} className="btn-solid inline-flex items-center gap-2 px-6 text-sm font-bold">
                Say it <ArrowRight size={15} weight="bold" />
              </button>
            ) : (
              <button type="button" onClick={next} className="btn-solid inline-flex items-center gap-2 px-6 text-sm font-bold">
                {index + 1 >= words.length ? "Finish" : "Next word"} <ArrowRight size={15} weight="bold" />
              </button>
            )}
          </div>
        </footer>
      )}
    </StepShell>
  );
}
