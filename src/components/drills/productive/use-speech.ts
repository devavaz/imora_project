"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useMediaRecorder } from "@/lib/speaking/use-media-recorder";

/**
 * Microphone plus the browser's own speech recogniser, as one thing.
 *
 * Every speaking drill records a clip and grades the transcript on the
 * device, so they share the wiring: start opens the mic and the recogniser
 * together, stop closes both, and the transcript accumulates final results
 * only (interim ones flicker and would double-count fillers). `supported`
 * says whether a recogniser exists at all — Safari and Firefox ship none —
 * so a drill can fall back to a typed transcript instead of grading silence.
 */
type Recognizer = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

function recognizerCtor(): (new () => Recognizer) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognizer;
    webkitSpeechRecognition?: new () => Recognizer;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeech() {
  const recorder = useMediaRecorder();
  const [transcript, setTranscript] = useState("");
  // Assume support on the server so the first paint matches; the client
  // snapshot corrects it without a hydration mismatch.
  const supported = useSyncExternalStore(
    () => () => {},
    () => recognizerCtor() !== null,
    () => true,
  );
  const recRef = useRef<Recognizer | null>(null);
  const wantRef = useRef(false);

  const stopRecognition = useCallback(() => {
    wantRef.current = false;
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    recRef.current = null;
  }, []);

  const startRecognition = useCallback(() => {
    const Ctor = recognizerCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = "en-US";
      rec.onresult = (e) => {
        let chunk = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i]!;
          if (r.isFinal) chunk += r[0].transcript;
        }
        const t = chunk.trim();
        if (t) setTranscript((prev) => (prev ? `${prev} ${t}` : t));
      };
      // Chrome ends a continuous session after silence; restart while the
      // clip is still being recorded so a pause does not lose the rest.
      rec.onend = () => {
        if (wantRef.current) {
          try {
            rec.start();
          } catch {
            /* give up quietly */
          }
        }
      };
      wantRef.current = true;
      rec.start();
      recRef.current = rec;
    } catch {
      /* optional */
    }
  }, []);

  const start = useCallback(async () => {
    stopRecognition();
    setTranscript("");
    const ok = await recorder.start();
    if (ok) startRecognition();
    return ok;
  }, [recorder, startRecognition, stopRecognition]);

  const stop = useCallback(() => {
    stopRecognition();
    recorder.stop();
  }, [recorder, stopRecognition]);

  const reset = useCallback(() => {
    stopRecognition();
    recorder.reset();
    setTranscript("");
  }, [recorder, stopRecognition]);

  useEffect(() => () => stopRecognition(), [stopRecognition]);

  return {
    ...recorder,
    transcript,
    setTranscript,
    supported,
    start,
    stop,
    reset,
  };
}

/**
 * Read a line aloud with the browser's own voice. Resolves when it ends.
 * `onWord` gets the character offset of each word as it is spoken (Chrome
 * and Safari fire boundary events; where a voice does not, the caller's
 * highlight simply stays on the first word).
 */
export function speak(
  text: string,
  opts: { rate?: number; onWord?: (charIndex: number) => void; female?: boolean } = {},
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB";
    u.rate = opts.rate ?? 0.95;
    const voices = window.speechSynthesis.getVoices();
    const en =
      (opts.female && femaleVoice(voices)) ||
      voices.find((v) => /en-GB/i.test(v.lang)) ||
      voices.find((v) => /^en/i.test(v.lang));
    if (en) u.voice = en;
    if (opts.onWord) {
      u.onboundary = (e) => {
        if (e.name === "word") opts.onWord?.(e.charIndex);
      };
    }
    u.onend = () => resolve();
    u.onerror = () => resolve();
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  });
}

/**
 * A woman's English voice, for a speaker drawn as one.
 *
 * The first en-GB voice is usually a man's — "Daniel" on every Mac and
 * iPhone — so the examiner used to ask in a voice that did not match her
 * face. The Web Speech API reports no gender, so this goes by the names the
 * platforms actually ship, preferring British, then the neural voices
 * (Edge's "Online (Natural)", Apple's "Enhanced"/"Premium"), which sound far
 * less like a machine than the compact defaults.
 */
const FEMALE = /female|sonia|libby|maisie|hazel|susan|kate|serena|stephanie|martha|fiona|moira|karen|tessa|samantha|ava|allison|zira|aria|jenny/i;
const MALE = /\bmale|daniel|arthur|george|ryan|oliver|thomas|james|alex|fred|david|mark|guy/i;

function femaleVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const score = (v: SpeechSynthesisVoice) =>
    (/en-GB/i.test(v.lang) ? 4 : 0) + (/natural|online|enhanced|premium/i.test(v.name) ? 2 : 0);
  return voices
    .filter((v) => /^en/i.test(v.lang) && FEMALE.test(v.name) && !MALE.test(v.name.replace(/female/i, "")))
    .sort((a, b) => score(b) - score(a))[0];
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
