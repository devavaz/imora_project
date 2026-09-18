"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { ShadowClip } from "@/data/drills/productive/shadowing-clips";
import { speak, stopSpeaking } from "./use-speech";

/**
 * The voice the shadowing drill reads its model answer in, and the clock the
 * drill scores against.
 *
 * Two backends behind one shape. A set with a rendered clip plays that MP3 and
 * reports which token is being spoken from the word times measured off it; a
 * set without one falls back to `window.speechSynthesis` and its boundary
 * events, which is how the whole drill used to work.
 *
 * The fallback is kept rather than deleted because `SHADOWING` is a corpus
 * someone will add to, and a set authored between two render runs should read
 * imperfectly rather than not at all. It is a fallback, though, not a peer:
 * the browser path has no stable pace, no stable voice, and on Safari and
 * Firefox often no boundary events at all — which is the reason the renders
 * exist.
 *
 * `play` resolves when the model has finished speaking, and calls `onWord`
 * once per token with *when the model says it*. That callback is what stamps
 * the model's timeline for `shadow-match.ts`, so it fires on the same clock
 * the highlight moves on — one source for what the reader sees and what they
 * are scored against.
 */
export interface ModelVoice {
  /**
   * Speak the script from the top. Resolves when it ends.
   *
   * `onWord(index, at)` fires once for every token, in order, with `at` in
   * seconds from the moment the model started speaking. Every token, not every
   * token the highlight happened to land on: the two are different whenever
   * the poll is coarse, and a skipped token is a hole in the timeline the
   * score is computed from.
   */
  play: (onWord?: (index: number, at: number) => void) => Promise<void>;
  stop: () => void;
  playing: boolean;
  /** The token being spoken. `-1` before the first play, `tokens` once done. */
  at: number;
  /** How long the model takes. Known before it plays for a clip; measured for the fallback. */
  seconds: number;
  /** Is this our render, or the browser reading it aloud? */
  rendered: boolean;
  /** Why the clip would not play, if it would not. */
  error: string | null;
}

export function useModelVoice(script: string, clip: ShadowClip | null): ModelVoice {
  const [at, setAt] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [spoken, setSpoken] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);

  /** Where each drawn token starts in the string — the fallback's charIndex → index map. */
  const starts = useMemo(
    () => [...script.matchAll(/\S+/g)].map((m) => m.index ?? 0),
    [script],
  );

  // Fetch the clip while the reader is still on the brief. Pressing record and
  // then waiting on a 300KB download is the one thing this drill cannot do:
  // the model starts as the reader does, so a late start is scored as the
  // reader failing to come in.
  useEffect(() => {
    if (!clip) {
      audioRef.current = null;
      return;
    }
    const a = new Audio(clip.url);
    a.preload = "auto";
    audioRef.current = a;
    return () => {
      a.pause();
      audioRef.current = null;
    };
  }, [clip]);

  /**
   * Back to the top: silence the model and forget where it had got to.
   *
   * This is also how a new round clears the last one — the caller changes the
   * set and calls `stop`, rather than the clip-loading effect resetting state
   * as a side effect of the URL changing.
   */
  const stop = useCallback(() => {
    if (timerRef.current != null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    const a = audioRef.current;
    if (a) {
      a.pause();
      try {
        a.currentTime = 0;
      } catch {
        /* not seekable yet */
      }
    }
    stopSpeaking();
    setPlaying(false);
    setAt(-1);
    setError(null);
  }, []);

  useEffect(() => stop, [stop]);

  const play = useCallback(
    async (onWord?: (index: number, at: number) => void) => {
      const audio = audioRef.current;
      setError(null);

      if (clip && audio) {
        const times = clip.words;
        setPlaying(true);
        setAt(0);
        onWord?.(0, times[0] ?? 0);
        try {
          audio.currentTime = 0;
          await audio.play();
        } catch {
          // Autoplay policy, or the fetch failed. Say so rather than sitting
          // on a silent screen the reader is supposed to speak over.
          setPlaying(false);
          setError("The model answer would not play. Tap play again.");
          return;
        }

        // Followed on the audio's own clock, so a stall or a slow decode moves
        // the highlight *with* the sound rather than away from it.
        //
        // Polled on an interval rather than `requestAnimationFrame`, which the
        // browser pauses outright in a background tab: the highlight would
        // freeze mid-sentence and, worse, `onWord` would stop firing, leaving
        // a hole in the timeline the in-step score is computed from — a reader
        // who had talked throughout would be told they went silent. A timer is
        // throttled in the background but never stops, so the loop catches up.
        // 40ms is a quarter of the gap between two spoken words.
        let idx = 0;
        const advance = () => {
          const t = audio.currentTime;
          let k = idx;
          while (k + 1 < times.length && times[k + 1] <= t) k++;
          if (k === idx) return;
          // Every token passed, not only the one landed on — a throttled tick
          // can step over several, and each is a word the model spoke.
          for (let i = idx + 1; i <= k; i++) onWord?.(i, times[i]);
          idx = k;
          setAt(k);
        };
        const timer = window.setInterval(advance, 40);
        timerRef.current = timer;

        await new Promise<void>((resolve) => {
          const done = () => {
            audio.removeEventListener("ended", done);
            audio.removeEventListener("error", done);
            resolve();
          };
          audio.addEventListener("ended", done);
          audio.addEventListener("error", done);
        });

        window.clearInterval(timer);
        timerRef.current = null;
        // Close the timeline out: whatever the poll missed, the model still
        // said, and the score reads the marks rather than the highlight.
        for (let i = idx + 1; i < times.length; i++) onWord?.(i, times[i]);
        setSpoken(clip.seconds);
        setPlaying(false);
        setAt(times.length);
        return;
      }

      // No render for this set — the browser reads it.
      const startedAt = Date.now();
      setPlaying(true);
      setAt(0);
      await speak(script, {
        rate: 0.92,
        onWord: (charIndex) => {
          let idx = 0;
          for (let i = 0; i < starts.length; i++) if (starts[i] <= charIndex) idx = i;
          setAt(idx);
          onWord?.(idx, (Date.now() - startedAt) / 1000);
        },
      });
      setSpoken((Date.now() - startedAt) / 1000);
      setPlaying(false);
      setAt(starts.length);
    },
    [clip, script, starts],
  );

  return {
    play,
    stop,
    playing,
    at,
    seconds: clip?.seconds ?? spoken,
    rendered: Boolean(clip),
    error,
  };
}
