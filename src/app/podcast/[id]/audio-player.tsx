"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CircleNotch,
  Pause,
  Play,
  ArrowCounterClockwise,
  ArrowClockwise,
  SpeakerHigh,
  SpeakerX,
} from "@phosphor-icons/react";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;
const SKIP_SECONDS = 10;

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/**
 * Episode player: a single transport bar that pins to the top of the viewport,
 * so the controls stay reachable while the karaoke transcript runs below.
 *
 * It owns the real <audio> element — the shell hands the same ref to Dictation,
 * which drives `currentTime`/`playbackRate` directly — so the UI state here is
 * read back off media events rather than from our own button presses, and an
 * outside seek stays in sync.
 *
 * `sticky` only works because the page passes `overflow-y-visible` to
 * PageShell: its default `overflow-y-auto` is an auto-height scrollport that
 * never scrolls, which leaves sticky children with nothing to stick to.
 */
export function PodcastPlayer({
  audioRef,
  src,
  onTimeUpdate,
  startAt = 0,
}: {
  audioRef: React.RefObject<HTMLAudioElement | null>;
  src: string;
  onTimeUpdate: (seconds: number) => void;
  /**
   * Where the lesson starts (`lessonStart`): past the BBC's download line, the
   * hello and the website plug. The player treats it as 0:00 — time, length,
   * scrubber and "back 10s" all begin there — and never plays what is before it.
   */
  startAt?: number;
}) {
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [rate, setRate] = useState(1);
  const [muted, setMuted] = useState(false);
  /** Non-null while the user drags the scrubber — the thumb follows the drag, not the audio. */
  const [scrub, setScrub] = useState<number | null>(null);

  // Open at the conversation, not the repeated intro — and come back to it
  // rather than to the intro when an ended episode is played again.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !startAt) return;
    const jump = () => {
      if (audio.currentTime < startAt - 0.5) audio.currentTime = startAt;
    };
    if (audio.readyState >= 1) jump();
    else audio.addEventListener("loadedmetadata", jump, { once: true });
    return () => audio.removeEventListener("loadedmetadata", jump);
  }, [audioRef, startAt]);

  // Mirror the media element's state. Dictation seeks and re-rates the same
  // element, so listening beats tracking our own button presses.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const syncTime = () => {
      if (startAt && audio.currentTime < startAt - 0.5) {
        audio.currentTime = startAt;
        return;
      }
      setCurrentTime(audio.currentTime);
      onTimeUpdate(audio.currentTime);
    };
    const syncMeta = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const syncBuffered = () => {
      const ranges = audio.buffered;
      setBuffered(ranges.length ? ranges.end(ranges.length - 1) : 0);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => setPlaying(false);
    const onRate = () => setRate(audio.playbackRate);
    const onVolume = () => setMuted(audio.muted || audio.volume === 0);
    const onWaiting = () => setWaiting(true);
    const onPlaying = () => setWaiting(false);

    audio.addEventListener("timeupdate", syncTime);
    audio.addEventListener("seeked", syncTime);
    audio.addEventListener("loadedmetadata", syncMeta);
    audio.addEventListener("durationchange", syncMeta);
    audio.addEventListener("progress", syncBuffered);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("ratechange", onRate);
    audio.addEventListener("volumechange", onVolume);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("canplay", onPlaying);

    // The element may already have metadata when this effect runs (cached audio).
    syncMeta();
    syncBuffered();

    return () => {
      audio.removeEventListener("timeupdate", syncTime);
      audio.removeEventListener("seeked", syncTime);
      audio.removeEventListener("loadedmetadata", syncMeta);
      audio.removeEventListener("durationchange", syncMeta);
      audio.removeEventListener("progress", syncBuffered);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("ratechange", onRate);
      audio.removeEventListener("volumechange", onVolume);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("canplay", onPlaying);
    };
  }, [audioRef, onTimeUpdate, startAt]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => {});
    else audio.pause();
  }, [audioRef]);

  const skip = useCallback(
    (delta: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const max = Number.isFinite(audio.duration) ? audio.duration : Infinity;
      audio.currentTime = Math.min(Math.max(audio.currentTime + delta, startAt), max);
    },
    [audioRef, startAt],
  );

  const cycleSpeed = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const i = SPEEDS.findIndex((s) => s >= audio.playbackRate);
    audio.playbackRate = SPEEDS[(i < 0 ? 0 : i + 1) % SPEEDS.length];
  }, [audioRef]);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
  }, [audioRef]);

  // Everything on screen is lesson time: seconds since `startAt`.
  const length = Math.max(0, duration - startAt);
  const shown = scrub ?? Math.max(0, currentTime - startAt);
  const pct = length > 0 ? Math.min(shown / length, 1) * 100 : 0;
  const bufferedPct = length > 0 ? Math.min(Math.max(0, buffered - startAt) / length, 1) * 100 : 0;

  return (
    // The wrapper carries the page background so transcript lines slide out of
    // sight behind the bar instead of peeking above its rounded corners.
    <div className="sticky top-[56px] z-30 -mt-1 bg-background py-2 min-[901px]:top-0">
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-2 shadow-sm sm:gap-3 sm:p-2.5">
        <audio ref={audioRef} preload="metadata" src={src} className="hidden">
          Your browser does not support audio playback.
        </audio>

        <SkipButton
          label={`Back ${SKIP_SECONDS} seconds`}
          onClick={() => skip(-SKIP_SECONDS)}
          icon={<ArrowCounterClockwise className="h-[18px] w-[18px]" />}
        />
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-primary text-white shadow-sm shadow-brand-primary/30 transition-transform hover:scale-[1.04] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >
          {waiting && playing ? (
            <CircleNotch className="h-[18px] w-[18px] animate-spin" />
          ) : playing ? (
            <Pause className="h-[18px] w-[18px] fill-current" />
          ) : (
            <Play className="h-[18px] w-[18px] translate-x-px fill-current" />
          )}
        </button>
        <SkipButton
          label={`Forward ${SKIP_SECONDS} seconds`}
          onClick={() => skip(SKIP_SECONDS)}
          icon={<ArrowClockwise className="h-[18px] w-[18px]" />}
        />

        <span className="shrink-0 pl-1 text-[11px] font-semibold tabular-nums text-foreground">
          {formatTime(shown)}
        </span>
        <Scrubber
          value={shown}
          duration={length}
          pct={pct}
          bufferedPct={bufferedPct}
          onScrub={setScrub}
          onCommit={(v) => {
            const audio = audioRef.current;
            if (audio) {
              audio.currentTime = v + startAt;
              setCurrentTime(v + startAt);
            }
            setScrub(null);
          }}
        />
        {/* Total runtime is the first thing to go when the bar gets narrow. */}
        <span className="hidden shrink-0 text-[11px] font-semibold tabular-nums text-muted-foreground/80 sm:inline">
          {length > 0 ? formatTime(length) : "--:--"}
        </span>

        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={`Playback speed ${rate}×, tap to change`}
          className="shrink-0 rounded-full border border-border px-2 py-1 text-[11px] font-bold tabular-nums text-muted-foreground transition-colors hover:border-brand-primary/40 hover:text-brand-primary"
        >
          {rate}×
        </button>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? "Unmute" : "Mute"}
          className="hidden h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:grid"
        >
          {muted ? <SpeakerX className="h-4 w-4" /> : <SpeakerHigh className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

/**
 * Progress bar with a buffered underlay. The visuals are plain divs; a
 * transparent range input sits on top so dragging, tapping and arrow keys all
 * come free from the platform.
 */
function Scrubber({
  value,
  duration,
  pct,
  bufferedPct,
  onScrub,
  onCommit,
}: {
  value: number;
  duration: number;
  pct: number;
  bufferedPct: number;
  onScrub: (seconds: number) => void;
  onCommit: (seconds: number) => void;
}) {
  return (
    <div className="group relative flex h-6 min-w-0 flex-1 items-center">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-border" style={{ width: `${bufferedPct}%` }} />
      </div>
      <div
        className="pointer-events-none absolute left-0 h-1.5 rounded-full bg-brand-primary"
        style={{ width: `${pct}%` }}
      />
      <div
        className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full border-2 border-brand-primary bg-card shadow-sm transition-opacity group-hover:opacity-100 sm:opacity-0"
        style={{ left: `${pct}%` }}
      />
      <input
        type="range"
        min={0}
        max={duration || 0}
        // 1s steps: fine enough that dragging still feels continuous, coarse
        // enough that arrow keys actually move through a ten-minute episode.
        step={1}
        value={value}
        disabled={duration === 0}
        aria-label="Seek"
        aria-valuetext={`${formatTime(value)} of ${formatTime(duration)}`}
        onChange={(e) => onScrub(Number(e.currentTarget.value))}
        onPointerUp={(e) => onCommit(Number(e.currentTarget.value))}
        onKeyUp={(e) => onCommit(Number(e.currentTarget.value))}
        onBlur={(e) => onCommit(Number(e.currentTarget.value))}
        className="absolute inset-0 w-full cursor-pointer appearance-none bg-transparent opacity-0 disabled:cursor-default"
      />
    </div>
  );
}

function SkipButton({
  label,
  onClick,
  icon,
}: {
  label: string;
  onClick: () => void;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
    >
      {icon}
      <span aria-hidden className="pointer-events-none absolute text-[8px] font-bold leading-none">
        {SKIP_SECONDS}
      </span>
    </button>
  );
}
