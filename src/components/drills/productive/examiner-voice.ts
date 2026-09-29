"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

import { examinerClip } from "@/data/drills/productive/examiner-clips";
import { speak, stopSpeaking } from "./use-speech";

/**
 * The examiner's voice: her rendered clip for a line, or the browser reading
 * it when the line has none.
 *
 * `say` resolves when she stops — at the end of the line, or when `stop` cuts
 * her off, so a caller awaiting a line is never left hanging on audio that was
 * paused. `onWord` gets the character offset of each word as she reaches it,
 * the same contract the browser voice's boundary events have, so the room's
 * subtitles and her mouth do not care which backend spoke. For a clip those
 * offsets come off the audio's own clock, polled rather than on
 * `requestAnimationFrame` for the reason `model-voice.ts` gives.
 *
 * `preload` is the lines she is about to need; each is fetched ahead so the
 * question does not start half a second after the reader presses the button.
 */
export function useExaminerVoice(preload: string[]) {
  const cache = useRef(new Map<string, HTMLAudioElement>());
  const current = useRef<(() => void) | null>(null);

  const audioFor = useCallback((url: string) => {
    let a = cache.current.get(url);
    if (!a) {
      a = new Audio(url);
      a.preload = "auto";
      cache.current.set(url, a);
    }
    return a;
  }, []);

  const preloadKey = preload.join("\n");
  useEffect(() => {
    for (const line of preloadKey.split("\n")) {
      const clip = examinerClip(line);
      if (clip) audioFor(clip.url);
    }
  }, [preloadKey, audioFor]);

  const stop = useCallback(() => {
    current.current?.();
    stopSpeaking();
  }, []);

  useEffect(() => {
    const clips = cache.current;
    return () => {
      current.current?.();
      stopSpeaking();
      for (const a of clips.values()) a.pause();
    };
  }, []);

  const say = useCallback(
    async (text: string, onWord: (charIndex: number) => void) => {
      stop();
      const clip = examinerClip(text);
      if (clip) {
        const audio = audioFor(clip.url);
        const starts = [...text.matchAll(/\S+/g)].map((m) => m.index ?? 0);
        const played = await new Promise<boolean>((resolve) => {
          let idx = -1;
          const timer = window.setInterval(() => {
            let k = idx;
            while (k + 1 < clip.words.length && clip.words[k + 1]! <= audio.currentTime) k++;
            if (k === idx) return;
            idx = k;
            onWord(starts[k] ?? 0);
          }, 40);
          const finish = (ok: boolean) => {
            window.clearInterval(timer);
            audio.removeEventListener("ended", ended);
            audio.removeEventListener("error", failed);
            audio.pause();
            if (current.current === cut) current.current = null;
            resolve(ok);
          };
          const ended = () => finish(true);
          const failed = () => finish(false);
          const cut = () => finish(true);
          current.current = cut;
          audio.addEventListener("ended", ended);
          audio.addEventListener("error", failed);
          try {
            audio.currentTime = 0;
          } catch {
            /* not seekable yet */
          }
          audio.play().catch(failed);
        });
        // A clip that would not load or play is still a line the reader
        // needs to hear; the browser voice reads it instead of silence.
        if (played) return;
      }
      await speak(text, { rate: 0.95, female: true, onWord });
    },
    [audioFor, stop],
  );

  return useMemo(() => ({ say, stop }), [say, stop]);
}
