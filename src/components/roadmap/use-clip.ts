"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Play one rendered clip at a time.
 *
 * One `<audio>` per step, reused, because a reader tapping "listen" twice must
 * hear the word once from the start rather than two overlapping voices.
 * `playing` is the URL on air, so a button can light up while its own clip is
 * the one speaking.
 */
export function useClip() {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    // `pause()` in `play` queues its "pause" event, which lands after the next
    // clip has already started; only clear when the element is really idle.
    const stop = () => {
      if (audio.paused) setPlaying(null);
    };
    audio.addEventListener("ended", stop);
    audio.addEventListener("pause", stop);
    ref.current = audio;
    return () => {
      audio.pause();
      audio.removeEventListener("ended", stop);
      audio.removeEventListener("pause", stop);
      ref.current = null;
    };
  }, []);

  const play = useCallback((url: string | undefined) => {
    const audio = ref.current;
    if (!audio || !url) return;
    audio.pause();
    if (audio.src !== url) audio.src = url;
    audio.currentTime = 0;
    setPlaying(url);
    void audio.play().catch(() => setPlaying(null));
  }, []);

  return { play, playing };
}
