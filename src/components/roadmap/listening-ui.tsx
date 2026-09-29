"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ArrowCounterClockwise, ArrowRight, Pause, Play } from "@phosphor-icons/react";

import { bareDictationWord, buildDictationChunks, gradeDictation, type DictationResult } from "@/data/bbc/dictation";
import type { TimedSegment } from "@/data/bbc/timings";
import { recordPracticeSession } from "@/lib/activity/record";
import { cn } from "@/lib/utils";

/**
 * The daily Challenge's listening controls: the recording player and the
 * dictation screen.
 *
 * Deliberately the Challenge's own rather than a restyle of
 * `DictationPractice`, which the podcast page also draws — that page keeps its
 * look. The grading (`gradeDictation`) and the sentence cutting
 * (`buildDictationChunks`) are shared, so a sentence is marked the same way
 * wherever it is typed.
 *
 * The look: one white card, one green control (the primary action), ink for
 * everything that measures — the played part of the waveform, the score.
 */

/* ─────────────────────────── the recording ─────────────────────────── */

export function useAudioClock(audioRef: RefObject<HTMLAudioElement | null>) {
  const [state, setState] = useState({ playing: false, time: 0, duration: 0 });
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    let raf = 0;
    const read = () =>
      setState({ playing: !a.paused, time: a.currentTime, duration: Number.isFinite(a.duration) ? a.duration : 0 });
    // rAF while playing so the waveform glides; events cover seeks and loads.
    const loop = () => {
      read();
      if (!a.paused) raf = requestAnimationFrame(loop);
    };
    const onPlay = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    };
    read();
    const events = ["pause", "seeked", "loadedmetadata", "durationchange", "ended"] as const;
    a.addEventListener("play", onPlay);
    for (const e of events) a.addEventListener(e, read);
    return () => {
      cancelAnimationFrame(raf);
      a.removeEventListener("play", onPlay);
      for (const e of events) a.removeEventListener(e, read);
    };
  }, [audioRef]);
  return state;
}

/** A waveform's worth of bar heights, fixed per recording: decoration, not a measurement. */
function bars(seed: string, count: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const raw = Array.from({ length: count }, () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  });
  // Smoothed, so it reads as speech rather than static.
  return raw.map((_, i) => {
    const w = raw.slice(Math.max(0, i - 2), i + 3);
    return 0.28 + 0.72 * (w.reduce((a, b) => a + b, 0) / w.length);
  });
}

function clock(s: number) {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

export function RecordingPlayer({
  audioRef,
  seed,
}: {
  audioRef: RefObject<HTMLAudioElement | null>;
  /** Stable per recording, so its waveform does not change between visits. */
  seed: string;
}) {
  const { playing, time, duration } = useAudioClock(audioRef);
  const [slow, setSlow] = useState(false);
  const heights = useMemo(() => bars(seed, 64), [seed]);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const share = duration ? Math.min(1, time / duration) : 0;

  const seekTo = (clientX: number) => {
    const a = audioRef.current;
    const el = trackRef.current;
    if (!a || !el || !duration) return;
    const r = el.getBoundingClientRect();
    a.currentTime = Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * duration;
  };
  const nudge = (by: number) => {
    const a = audioRef.current;
    if (a) a.currentTime = Math.min(duration || Infinity, Math.max(0, a.currentTime + by));
  };
  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => {});
    else a.pause();
  };

  useEffect(() => {
    const a = audioRef.current;
    if (a) a.playbackRate = slow ? 0.75 : 1;
  }, [audioRef, slow]);

  return (
    <div className="flex items-center gap-3 rounded-full bg-white py-1.5 pl-1.5 pr-3 ring-1 ring-black/[0.06]">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause" : "Play the recording"}
        className="btn-solid grid h-9 w-9 shrink-0 place-items-center !rounded-full !p-0"
      >
        {playing ? <Pause size={15} weight="fill" /> : <Play size={15} weight="fill" className="translate-x-[1px]" />}
      </button>

      <div className="min-w-0 flex-1">
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Position in the recording"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(time)}
          aria-valuetext={`${clock(time)} of ${clock(duration)}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            seekTo(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) seekTo(e.clientX);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") nudge(5);
            else if (e.key === "ArrowLeft") nudge(-5);
            else return;
            e.preventDefault();
          }}
          className="group flex h-5 cursor-pointer touch-none items-center gap-[2px] rounded outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
        >
          {heights.map((h, i) => (
            <span
              key={i}
              aria-hidden
              className={cn(
                "flex-1 rounded-full transition-colors duration-150",
                (i + 0.5) / heights.length <= share ? "bg-foreground" : "bg-foreground/15 group-hover:bg-foreground/25",
              )}
              style={{ height: `${Math.round(h * 100)}%` }}
            />
          ))}
        </div>
      </div>

      <span className="hidden w-[76px] shrink-0 text-right text-[12px] font-semibold tabular-nums text-muted sm:block">
        {clock(time)} <span className="text-foreground/25">/</span> {clock(duration)}
      </span>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => nudge(-5)}
          aria-label="Back 5 seconds"
          className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground"
        >
          <ArrowCounterClockwise size={15} weight="bold" />
        </button>
        <button
          type="button"
          onClick={() => setSlow((s) => !s)}
          aria-pressed={slow}
          aria-label="Slower playback"
          className={cn(
            "h-7 rounded-full px-2 text-[12px] font-bold tabular-nums transition-colors",
            slow ? "bg-foreground/[0.07] text-foreground" : "text-muted hover:text-foreground",
          )}
        >
          {slow ? "0.75×" : "1×"}
        </button>
      </div>
    </div>
  );
}

/* ─────────────────────────── one clip ─────────────────────────── */

/**
 * Which clip owns each audio element. Every card that plays a clip has its own
 * hook, and they share one `<audio>`: without an owner, the watchdog of a clip
 * the reader has moved past kept running, saw the playhead beyond *its* end,
 * and paused the next card's sentence the moment it began.
 */
const owners = new WeakMap<HTMLAudioElement, symbol>();

/** A clip that has not started within this long is re-requested once. */
const STALL_MS = 2500;

/**
 * Play `from`→`to` of the shared recording and stop there, at the chosen speed.
 * Returns the player and whether a clip is sounding, for the orb's pulse.
 */
export function useClipPlayer(audioRef: RefObject<HTMLAudioElement | null>) {
  const mine = useRef<symbol | null>(null);
  const raf = useRef(0);
  const stall = useRef<number | undefined>(undefined);
  /** The `timeupdate` watchdog, kept so it can be taken off again. */
  const onTime = useRef<(() => void) | null>(null);
  const [sounding, setSounding] = useState(false);

  const disarm = useCallback(() => {
    cancelAnimationFrame(raf.current);
    window.clearTimeout(stall.current);
    if (onTime.current) audioRef.current?.removeEventListener("timeupdate", onTime.current);
    onTime.current = null;
  }, [audioRef]);

  const release = useCallback(() => {
    disarm();
    mine.current = null;
    setSounding(false);
  }, [disarm]);

  useEffect(() => {
    const a = audioRef.current;
    return () => {
      disarm();
      // Stop the sentence only if it is still ours; a newer card may own it.
      if (a && mine.current && owners.get(a) === mine.current) {
        a.pause();
        a.playbackRate = 1;
      }
    };
  }, [audioRef, disarm]);

  const play = useCallback(
    (from: number, to: number, rate = 1) => {
      const a = audioRef.current;
      if (!a) return;
      disarm();
      const token = Symbol("clip");
      mine.current = token;
      owners.set(a, token);
      const end = to + 0.15;
      const ours = () => mine.current === token && owners.get(a) === token;

      /** True once the clip is over, and stops it. */
      const settle = () => {
        if (!ours()) return true;
        if (a.currentTime < end && !a.paused) return false;
        if (a.currentTime >= end) a.pause();
        a.playbackRate = 1;
        release();
        return true;
      };
      // rAF stops on the word; `timeupdate` is the backstop, because a
      // hidden tab freezes rAF and the sentence would otherwise run on.
      const tick = () => {
        if (!settle()) raf.current = requestAnimationFrame(tick);
      };
      onTime.current = () => void settle();
      a.addEventListener("timeupdate", onTime.current);
      const start = () => {
        a.currentTime = from;
        a.playbackRate = rate;
        return a.play().then(() => {
          if (ours()) raf.current = requestAnimationFrame(tick);
        });
      };

      setSounding(true);
      start().catch(() => ours() && release());
      // A seek into a part of the file the browser has not fetched can hang
      // with no error. Ask for the file again once, from the same place.
      stall.current = window.setTimeout(() => {
        if (!ours() || a.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return;
        a.load();
        start().catch(() => ours() && release());
      }, STALL_MS);
    },
    [audioRef, disarm, release],
  );

  return { play, sounding };
}

/** The round play button the listening cards share. White, so the page keeps one green control. */
export function PlayOrb({
  onClick,
  sounding,
  size = 72,
  label = "Play",
}: {
  onClick: () => void;
  sounding: boolean;
  size?: number;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="group relative grid shrink-0 place-items-center rounded-full bg-white text-foreground ring-1 ring-black/[0.07] shadow-[0_10px_28px_-12px_rgba(16,24,40,0.35)] transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0"
      style={{ width: size, height: size }}
    >
      {sounding && (
        <span aria-hidden className="absolute inset-0 animate-ping rounded-full ring-2 ring-foreground/15 [animation-duration:1.6s]" />
      )}
      {sounding ? (
        <span aria-hidden className="flex h-5 items-end gap-[3px]">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="w-[3px] animate-pulse rounded-full bg-foreground"
              style={{ height: `${[55, 100, 70, 40][i]}%`, animationDelay: `${i * 120}ms` }}
            />
          ))}
        </span>
      ) : (
        <Play size={size * 0.3} weight="fill" className="translate-x-[2px]" />
      )}
    </button>
  );
}

/* ─────────────────────────── dictation ─────────────────────────── */

/** First letter, then a dot per letter: "Thursday" → "T·······". */
function hintWord(word: string): string {
  const bare = bareDictationWord(word);
  return bare ? bare[0] + "·".repeat(Math.max(bare.length - 1, 1)) : word;
}

export function Dictation({
  sentences,
  audioRef,
  sessionId,
  onComplete,
}: {
  sentences: TimedSegment[];
  audioRef: RefObject<HTMLAudioElement | null>;
  /** Names the practice session this run is logged as. */
  sessionId: string;
  /** Once, after the last sentence, with the average accuracy (0–1). */
  onComplete: (accuracy: number) => void;
}) {
  const chunks = useMemo(
    () => buildDictationChunks({ id: sessionId, model: "whisper", matchRate: 1, segments: sentences }),
    [sentences, sessionId],
  );
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<DictationResult | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const [hint, setHint] = useState(false);
  const [slow, setSlow] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const { play, sounding } = useClipPlayer(audioRef);
  const chunk = chunks[index];

  const listen = useCallback(() => {
    if (chunk) play(chunk.start, chunk.end, slow ? 0.75 : 1);
  }, [chunk, play, slow]);

  // Each sentence plays as it arrives — the screen is about the sound.
  useEffect(() => {
    const c = chunks[index];
    if (c) play(c.start, c.end, slow ? 0.75 : 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per sentence, not per speed change
  }, [index, chunks]);

  useEffect(() => {
    if (!result) inputRef.current?.focus();
  }, [index, result]);

  // Enter moves on from a marked sentence, wherever focus landed: the typing
  // box is gone by then, and a focused button cannot be relied on to catch it.
  const nextRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!result) return;
    nextRef.current = () => next(result.accuracy);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.defaultPrevented) return;
      // A focused button already answers Enter with its own click.
      if ((e.target as HTMLElement | null)?.closest("button")) return;
      e.preventDefault();
      nextRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const check = () => {
    if (!chunk || !typed.trim()) return;
    setResult(gradeDictation(chunk.words, typed));
  };

  const next = (accuracy: number) => {
    const all = [...scores, accuracy];
    setScores(all);
    setTyped("");
    setResult(null);
    setHint(false);
    if (index + 1 < chunks.length) {
      setIndex(index + 1);
      return;
    }
    const avg = all.reduce((a, b) => a + b, 0) / all.length;
    void recordPracticeSession({
      module: "drill",
      label: sessionId,
      skill: "listening",
      source: sessionId,
      activityType: "dictation",
      total: all.length,
      correct: all.filter((s) => s >= 0.8).length,
    });
    onComplete(avg);
  };

  if (!chunk) return null;
  const pct = result ? Math.round(result.accuracy * 100) : 0;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-6">
      <div className="mb-8 flex items-center gap-1.5" aria-label={`Sentence ${index + 1} of ${chunks.length}`}>
        {chunks.map((_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-300",
              i < index || (i === index && result) ? "bg-foreground" : i === index ? "bg-foreground/35" : "bg-foreground/10",
            )}
          />
        ))}
      </div>

      <div className="flex flex-col items-center">
        {chunk.speaker && <p className="mb-4 text-[13px] font-semibold text-muted">{chunk.speaker}</p>}
        <div className="flex items-center gap-3">
          <span className="w-12" aria-hidden />
          <PlayOrb onClick={listen} sounding={sounding} label="Play the sentence" />
          <button
            type="button"
            onClick={() => setSlow((s) => !s)}
            aria-pressed={slow}
            aria-label="Slower playback"
            className={cn(
              "h-8 w-12 rounded-full text-[12px] font-bold tabular-nums transition-colors",
              slow ? "bg-foreground/[0.07] text-foreground" : "text-muted hover:text-foreground",
            )}
          >
            {slow ? "0.75×" : "1×"}
          </button>
        </div>
      </div>

      <div className="mt-10 min-h-[132px]">
        {!result ? (
          <>
            <textarea
              ref={inputRef}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.repeat) return;
                e.preventDefault();
                if (e.metaKey || e.ctrlKey) listen();
                else check();
              }}
              rows={2}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Type what you hear"
              aria-label="Type what you hear"
              className="w-full resize-none border-0 border-b-2 border-foreground/10 bg-transparent px-0 pb-3 text-center text-[21px] font-medium leading-snug text-foreground outline-none transition-colors placeholder:text-foreground/25 focus:border-foreground/60"
            />
            {hint && (
              <p className="mt-3 text-center font-mono text-[14px] tracking-wider text-muted">
                {chunk.words.map(hintWord).join("  ")}
              </p>
            )}
          </>
        ) : (
          <div className="text-center">
            <p className="text-[40px] font-bold leading-none tracking-tight tabular-nums">{pct}%</p>
            <p className="mt-5 text-[20px] leading-[1.7]">
              {result.tokens.map((t, i) => (
                <span key={i}>
                  {t.status === "correct" && <span className="text-foreground">{t.expected}</span>}
                  {t.status === "wrong" && (
                    <span className="relative inline-flex flex-col items-center align-bottom leading-tight">
                      <span className="text-[12px] text-coral line-through decoration-coral/60">{t.typed}</span>
                      <span className="font-semibold text-foreground underline decoration-coral decoration-2 underline-offset-4">
                        {t.expected}
                      </span>
                    </span>
                  )}
                  {t.status === "missing" && (
                    <span className="font-semibold text-foreground underline decoration-foreground/30 decoration-dotted decoration-2 underline-offset-4">
                      {t.expected}
                    </span>
                  )}{" "}
                </span>
              ))}
            </p>
          </div>
        )}
      </div>

      <div className="mt-8 flex items-center gap-2">
        {!result ? (
          <>
            <button
              type="button"
              onClick={() => setHint((h) => !h)}
              className="h-10 rounded-full px-4 text-[13px] font-semibold text-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              {hint ? "Hide hint" : "Hint"}
            </button>
            <button
              type="button"
              onClick={() => next(0)}
              className="h-10 rounded-full px-4 text-[13px] font-semibold text-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={check}
              disabled={!typed.trim()}
              className="btn-solid ml-auto px-7 text-sm font-bold disabled:opacity-40"
            >
              Check
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={listen}
              className="h-10 rounded-full px-4 text-[13px] font-semibold text-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              Listen again
            </button>
            <button
              type="button"
              onClick={() => next(result.accuracy)}
              className="btn-solid ml-auto inline-flex items-center gap-1.5 px-7 text-sm font-bold"
            >
              {index + 1 < chunks.length ? "Next" : "Finish"} <ArrowRight size={14} weight="bold" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
