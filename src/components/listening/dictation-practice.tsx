"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowsClockwise,
  Check,
  Ear,
  Lightbulb,
  Play,
  SkipForward,
  Trophy,
} from "@phosphor-icons/react";

import {
  bareDictationWord,
  buildDictationChunks,
  gradeDictation,
  type DictationResult,
} from "@/data/bbc/dictation";
import type { TimedTranscript } from "@/data/bbc/timings";
import { speakerColor, speakerOrder } from "@/data/bbc/transcript";
import { recordPracticeSession } from "@/lib/activity/record";
import { markDone } from "@/lib/completed-episodes";

const STORAGE_PREFIX = "bbc-dictation:";
const PASS_ACCURACY = 0.8;
const RECORD_BATCH = 10;

interface SavedProgress {
  index: number;
  accuracies: Record<number, number>;
}

function loadProgress(id: string): SavedProgress | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + id);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedProgress;
    if (typeof parsed.index !== "number" || typeof parsed.accuracies !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveProgress(id: string, progress: SavedProgress) {
  try {
    localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(progress));
  } catch {
    /* storage full / private mode */
  }
}

/** First letter + one dot per remaining letter: "Football" → "F······". */
function hintWord(word: string): string {
  const bare = bareDictationWord(word);
  if (!bare) return word;
  return bare[0] + "·".repeat(Math.max(bare.length - 1, 1));
}

/**
 * Sentence-by-sentence dictation over any timed clip.
 *
 * Written for podcast episodes and shared with the Roadmap's dictation step,
 * which plays a talk we rendered ourselves. The difference between the two is
 * only what finishing means: an episode is marked listened-to and its attempts
 * are logged as podcast practice, while a caller passing `onComplete` owns its
 * own completion and its attempts are logged as a listening drill.
 */
export function DictationPractice({
  timings,
  episodeId,
  audioRef,
  onComplete,
  doneAction,
  bare,
}: {
  timings: TimedTranscript;
  /** Stable id for resume and session logging. */
  episodeId: string;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  /** Called once when the last sentence settles, with the average accuracy (0–1). */
  onComplete?: (accuracy: number) => void;
  /** Extra control on the results screen — the Roadmap's "Continue". */
  doneAction?: React.ReactNode;
  /** Drop the clip's word count and the keyboard hint — the Roadmap's clean view. */
  bare?: boolean;
}) {
  const chunks = useMemo(() => buildDictationChunks(timings), [timings]);
  const order = useMemo(() => speakerOrder(timings.segments), [timings]);

  // Resume where the user left off (per episode, per device). Safe as a lazy
  // initializer: this component only mounts client-side, on tab click.
  const [restored] = useState(() =>
    typeof window === "undefined" ? null : loadProgress(episodeId),
  );
  const [index, setIndex] = useState(() =>
    restored && restored.index > 0 && restored.index <= chunks.length ? restored.index : 0,
  );
  const [accuracies, setAccuracies] = useState<Record<number, number>>(
    () => (restored && restored.index <= chunks.length ? restored.accuracies : {}),
  );
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<DictationResult | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [slow, setSlow] = useState(false);
  const [replays, setReplays] = useState(0);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const rafRef = useRef<number>(0);
  // End of the clip currently guarded by the rAF watchdog (null = no clip).
  const stopAtRef = useRef<number | null>(null);
  // Attempts not yet flushed to /api/sessions: [attempted, passed].
  const pendingRef = useRef<[number, number]>([0, 0]);

  const flushSessions = useCallback(
    (force: boolean, keepalive = false) => {
      const [attempted, passed] = pendingRef.current;
      if (!attempted || (!force && attempted < RECORD_BATCH)) return;
      pendingRef.current = [0, 0];
      void recordPracticeSession({
        module: onComplete ? "drill" : "podcast",
        label: episodeId,
        skill: "listening",
        source: episodeId,
        activityType: "dictation",
        total: attempted,
        correct: passed,
        keepalive,
      });
    },
    [episodeId, onComplete],
  );

  // On unmount: stop a clip mid-play (the watchdog dies with the component,
  // so the shared player would otherwise run on past the sentence, possibly
  // at 0.75×), restore speed, and flush any graded-but-unrecorded attempts.
  useEffect(() => {
    const audio = audioRef.current;
    const flush = flushSessions;
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (audio) {
        if (stopAtRef.current !== null) audio.pause();
        audio.playbackRate = 1;
      }
      flush(true, true);
    };
  }, [audioRef, flushSessions]);

  const playClip = useCallback(
    (start: number, end: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      cancelAnimationFrame(rafRef.current);
      audio.currentTime = start;
      audio.playbackRate = slow ? 0.75 : 1;
      const stopAt = end + 0.15;
      stopAtRef.current = stopAt;
      const tick = () => {
        // Stay armed through a manual pause so resuming still stops at the
        // boundary; disarm only when done or the user scrubbed off the clip.
        if (stopAtRef.current !== stopAt) return;
        if (audio.currentTime >= stopAt || audio.currentTime < start - 1) {
          if (audio.currentTime >= stopAt) audio.pause();
          audio.playbackRate = 1;
          stopAtRef.current = null;
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      void audio.play().then(() => {
        rafRef.current = requestAnimationFrame(tick);
      }).catch(() => {});
    },
    [audioRef, slow],
  );

  const replayChunk = useCallback(() => {
    const chunk = chunks[index];
    if (!chunk) return;
    setReplays((r) => r + 1);
    playClip(chunk.start, chunk.end);
  }, [chunks, index, playClip]);

  const done = index >= chunks.length;
  const attempted = Object.keys(accuracies).length;
  const avgAccuracy = attempted
    ? Object.values(accuracies).reduce((a, b) => a + b, 0) / attempted
    : 0;

  const check = useCallback(() => {
    const chunk = chunks[index];
    if (!chunk || !typed.trim()) return;
    const graded = gradeDictation(chunk.words, typed);
    setResult(graded);
    const next = { ...accuracies, [index]: graded.accuracy };
    setAccuracies(next);
    saveProgress(episodeId, { index, accuracies: next });
    pendingRef.current = [
      pendingRef.current[0] + 1,
      pendingRef.current[1] + (graded.accuracy >= PASS_ACCURACY ? 1 : 0),
    ];
    flushSessions(false);
  }, [chunks, index, typed, accuracies, episodeId, flushSessions]);

  const advance = useCallback(
    (skipped: boolean) => {
      const nextIndex = index + 1;
      const next = skipped
        ? { ...accuracies, [index]: accuracies[index] ?? 0 }
        : accuracies;
      if (skipped) setAccuracies(next);
      saveProgress(episodeId, { index: nextIndex, accuracies: next });
      setIndex(nextIndex);
      setTyped("");
      setResult(null);
      setShowHint(false);
      setReplays(0);
      if (nextIndex >= chunks.length) {
        flushSessions(true);
        if (onComplete) {
          const scores = Object.values(next);
          onComplete(scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0);
        } else {
          markDone(episodeId);
        }
      } else {
        playClip(chunks[nextIndex].start, chunks[nextIndex].end);
      }
    },
    [index, chunks, accuracies, episodeId, flushSessions, playClip, onComplete],
  );

  // Refocus the typing box once it (re)mounts after Next/Skip — calling
  // focus() inside advance() is a no-op while the diff view is up.
  useEffect(() => {
    if (!done && result === null) inputRef.current?.focus();
  }, [index, done, result]);

  const restart = useCallback(() => {
    setIndex(0);
    setTyped("");
    setResult(null);
    setShowHint(false);
    setReplays(0);
    setAccuracies({});
    saveProgress(episodeId, { index: 0, accuracies: {} });
  }, [episodeId]);

  if (!chunks.length) {
    return <p className="text-xs text-muted-foreground">Dictation is not available for this episode.</p>;
  }

  if (done) {
    const weakest = Object.entries(accuracies)
      .map(([i, acc]) => ({ i: Number(i), acc }))
      // Guard stale indices: re-aligned timings can shrink the chunk list
      // after progress was saved.
      .filter((w) => w.i < chunks.length && w.acc < 1)
      .sort((a, b) => a.acc - b.acc)
      .slice(0, 3);
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-card p-6 text-center space-y-2">
          <Trophy size={28} weight="fill" className="mx-auto text-amber-400" />
          <p className="text-lg font-bold text-foreground">Dictation complete</p>
          <p className="text-sm text-muted-foreground">
            {chunks.length} sentences · average accuracy{" "}
            <span className="font-semibold text-foreground">{Math.round(avgAccuracy * 100)}%</span>
          </p>
        </div>
        {weakest.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Listen again to your hardest sentences
            </h3>
            {weakest.map(({ i, acc }) => (
              <div key={i} className="flex items-center gap-3 text-sm">
                <button
                  type="button"
                  onClick={() => playClip(chunks[i].start, chunks[i].end)}
                  className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full bg-brand-primary/10 text-brand-primary hover:bg-brand-primary/20 transition-colors"
                  aria-label="Play sentence"
                >
                  <Play size={12} weight="fill" />
                </button>
                <span className="flex-1 text-foreground/80 leading-relaxed">{chunks[i].text}</span>
                <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                  {Math.round(acc * 100)}%
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {doneAction}
          <button
            type="button"
            onClick={restart}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-secondary transition-colors"
          >
            <ArrowsClockwise size={14} weight="bold" /> Practice again
          </button>
        </div>
      </div>
    );
  }

  const chunk = chunks[index];
  if (!chunk) return null;

  const checked = result !== null;
  const accuracyPct = checked ? Math.round(result.accuracy * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Progress */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-foreground">
            Sentence {index + 1} of {chunks.length}
          </span>
          {attempted > 0 && (
            <span className="text-muted-foreground">
              avg accuracy <span className="font-semibold text-foreground">{Math.round(avgAccuracy * 100)}%</span>
            </span>
          )}
        </div>
        <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
          <div
            className="h-full rounded-full bg-brand-primary transition-all"
            style={{ width: `${(index / chunks.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 space-y-4">
        {/* Clip info + controls */}
        <div className="flex flex-wrap items-center gap-2">
          {chunk.speaker && (
            <span
              className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${speakerColor(chunk.speaker, order)}`}
            >
              {chunk.speaker}
            </span>
          )}
          {!bare && (
            <span className="text-[11px] text-muted-foreground">
              {chunk.words.length} words · {Math.round(chunk.end - chunk.start)}s
            </span>
          )}
          {replays > 1 && (
            <span className="text-[11px] text-muted-foreground/70">played ×{replays}</span>
          )}
          <div className={`${bare ? "mx-auto" : "ml-auto"} flex items-center gap-1.5`}>
            <button
              type="button"
              onClick={replayChunk}
              className="btn-solid btn-solid-sm inline-flex items-center gap-1.5 px-3 text-xs font-bold"
            >
              <Play size={12} weight="fill" />
              {replays === 0 ? "Play sentence" : "Replay"}
            </button>
            <button
              type="button"
              onClick={() => setSlow((s) => !s)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                slow
                  ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
              title="Slow playback"
            >
              0.75×
            </button>
          </div>
        </div>

        {/* Input / diff */}
        {!checked ? (
          <>
            <textarea
              ref={inputRef}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.repeat) return;
                if (e.metaKey || e.ctrlKey) {
                  e.preventDefault();
                  replayChunk();
                } else if (!e.shiftKey) {
                  e.preventDefault();
                  check();
                }
              }}
              rows={2}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Type what you hear…"
              className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-brand-primary"
            />
            {showHint && (
              <p className="rounded-lg bg-secondary/60 px-3 py-2 font-mono text-sm tracking-wide text-muted-foreground">
                {chunk.words.map(hintWord).join(" ")}
              </p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!typed.trim()}
                onClick={check}
                className="btn-solid inline-flex items-center gap-1.5 px-5 text-sm font-bold"
              >
                <Check size={14} weight="bold" /> Check
              </button>
              <button
                type="button"
                onClick={() => setShowHint((h) => !h)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                <Lightbulb size={13} weight="fill" className="text-amber-500" />
                {showHint ? "Hide hint" : "Hint"}
              </button>
              <button
                type="button"
                onClick={() => advance(true)}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                <SkipForward size={13} weight="bold" /> Skip
              </button>
            </div>
            {!bare && (
              <p className="text-[11px] text-muted-foreground/60">
                Enter to check · Ctrl/⌘+Enter to replay
              </p>
            )}
          </>
        ) : (
          <>
            <div
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                result.accuracy >= PASS_ACCURACY
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-amber-50 text-amber-900"
              }`}
            >
              {accuracyPct === 100
                ? "Perfect! Every word correct."
                : `${result.correct}/${result.total} words correct (${accuracyPct}%)`}
            </div>
            <p className="text-sm leading-loose">
              {result.tokens.map((t, i) => (
                <span key={i}>
                  {t.status === "correct" && (
                    <span className="text-emerald-700">{t.expected}</span>
                  )}
                  {t.status === "wrong" && (
                    <span className="rounded bg-rose-50 px-1 text-rose-700">
                      <s className="opacity-60">{t.typed}</s> {t.expected}
                    </span>
                  )}
                  {t.status === "missing" && (
                    <span className="rounded bg-amber-50 px-1 font-semibold text-amber-800 underline decoration-dotted underline-offset-2">
                      {t.expected}
                    </span>
                  )}{" "}
                </span>
              ))}
            </p>
            {result.extra.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Extra words: {result.extra.map((w, i) => (
                  <s key={i} className="mr-1 text-rose-600/70">{w}</s>
                ))}
              </p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => advance(false)}
                onKeyDown={(e) => {
                  // Ignore key-repeat: a held Enter from the check keystroke
                  // must not blow straight past the graded diff.
                  if (e.key === "Enter" && !e.repeat) {
                    e.preventDefault();
                    advance(false);
                  }
                }}
                className="btn-solid inline-flex items-center gap-1.5 px-5 text-sm font-bold"
              >
                Next sentence <SkipForward size={13} weight="bold" />
              </button>
              <button
                type="button"
                onClick={replayChunk}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                <Ear size={13} weight="bold" /> Listen again
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
