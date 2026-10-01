"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, SpeakerHigh } from "@phosphor-icons/react";

import {
  bareDictationWord,
  buildDictationChunks,
  gradeDictation,
  planDictation,
  type DictationResult,
} from "@/data/bbc/dictation";
import { inRanges, type TimeRange, type TimedTranscript } from "@/data/bbc/timings";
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

function WeakestList({
  chunks,
  accuracies,
  from,
  to,
  onPlay,
}: {
  chunks: { start: number; end: number; text: string }[];
  accuracies: Record<number, number>;
  from: number;
  to: number;
  onPlay: (start: number, end: number) => void;
}) {
  const weakest = Object.entries(accuracies)
    .map(([i, acc]) => ({ i: Number(i), acc }))
    // Guard stale indices: re-aligned timings can shrink the chunk list
    // after progress was saved.
    .filter((w) => w.i >= from && w.i < to && w.i < chunks.length && w.acc < 1)
    .sort((a, b) => a.acc - b.acc)
    .slice(0, 3);
  if (!weakest.length) return null;
  return (
    <div className="space-y-1 text-left">
      <p className="text-xs font-semibold text-muted-foreground">Listen again</p>
      {weakest.map(({ i }) => (
        <button
          key={i}
          type="button"
          onClick={() => onPlay(chunks[i].start, chunks[i].end)}
          className="flex w-full items-start gap-3 rounded-lg px-2 py-2 text-left text-sm text-foreground/80 hover:bg-secondary transition-colors"
        >
          <Play size={14} weight="fill" className="mt-0.5 shrink-0 text-brand-primary" />
          <span className="leading-relaxed">{chunks[i].text}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Sentence-by-sentence dictation over any timed clip.
 *
 * Written for podcast episodes and shared with the Roadmap's dictation step,
 * which plays a talk we rendered ourselves. The difference between the two is
 * only what finishing means: an episode is marked listened-to and its attempts
 * are logged as podcast practice, while a caller passing `onComplete` owns its
 * own completion and its attempts are logged as a listening drill.
 *
 * With `setSize`, the clip is worked in sets of about that many sentences, with
 * a stop after each. An episode is a median 88 sentences; typing all of them in
 * one go is what students gave up on. Finishing the first set is what marks an
 * episode done — the rest are there for a student who wants more.
 */
export function DictationPractice({
  timings,
  episodeId,
  audioRef,
  onComplete,
  doneAction,
  skipBefore = 0,
  skipRanges,
  setSize,
  vocab,
}: {
  timings: TimedTranscript;
  /** Stable id for resume and session logging. */
  episodeId: string;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  /** Called once when the last sentence settles, with the average accuracy (0–1). */
  onComplete?: (accuracy: number) => void;
  /** Extra control on the results screen — the Roadmap's "Continue". */
  doneAction?: React.ReactNode;
  /** Seconds of repeated BBC intro to leave out — nobody should type "This is a download from…" twice. */
  skipBefore?: number;
  /** The website plug after the hello — no one should type "…bbclearningenglish.com" either. */
  skipRanges?: TimeRange[];
  /** Work the clip in sets of about this many sentences. Omitted: one run through. */
  setSize?: number;
  /** The episode's vocabulary — with `setSize`, sentences carrying it come first. */
  vocab?: { word: string }[];
}) {
  const { chunks, sets } = useMemo(() => {
    const all = buildDictationChunks(timings).filter(
      (c) => c.start >= skipBefore - 0.5 && !(skipRanges && (inRanges(c.start, skipRanges) || inRanges(c.end, skipRanges))),
    );
    return setSize
      ? planDictation(all, vocab ?? [], setSize)
      : { chunks: all, sets: [{ start: 0, end: all.length }] };
  }, [timings, skipBefore, skipRanges, setSize, vocab]);

  // Planned sets reorder the sentences, so their progress lives under its own
  // key — an index saved against the spoken order would land mid-set.
  const progressKey = setSize ? `${episodeId}:sets` : episodeId;
  // Resume where the user left off (per episode, per device). Safe as a lazy
  // initializer: this component only mounts client-side, on tab click.
  const [restored] = useState(() =>
    typeof window === "undefined" ? null : loadProgress(progressKey),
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
  const [playing, setPlaying] = useState(false);
  // The set just finished, while its summary is up (null = typing).
  const [setBreak, setSetBreak] = useState<number | null>(null);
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

  // A pause from anywhere (the main player, the end of a clip) ends "playing".
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const off = () => setPlaying(false);
    audio.addEventListener("pause", off);
    return () => audio.removeEventListener("pause", off);
  }, [audioRef]);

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
          setPlaying(false);
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      void audio.play().then(() => {
        setPlaying(true);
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
    saveProgress(progressKey, { index, accuracies: next });
    pendingRef.current = [
      pendingRef.current[0] + 1,
      pendingRef.current[1] + (graded.accuracy >= PASS_ACCURACY ? 1 : 0),
    ];
    flushSessions(false);
  }, [chunks, index, typed, accuracies, progressKey, flushSessions]);

  const advance = useCallback(
    (skipped: boolean) => {
      const nextIndex = index + 1;
      const next = skipped
        ? { ...accuracies, [index]: accuracies[index] ?? 0 }
        : accuracies;
      if (skipped) setAccuracies(next);
      saveProgress(progressKey, { index: nextIndex, accuracies: next });
      setIndex(nextIndex);
      setTyped("");
      setResult(null);
      setShowHint(false);
      setReplays(0);
      const finishedSet = sets.findIndex((st) => st.end === nextIndex);
      if (nextIndex >= chunks.length) {
        flushSessions(true);
        if (onComplete) {
          const scores = Object.values(next);
          onComplete(scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0);
        } else {
          markDone(episodeId);
        }
      } else if (finishedSet >= 0) {
        // A set is a sitting: stop here and let the student choose to go on.
        flushSessions(true);
        if (!onComplete) markDone(episodeId);
        setSetBreak(finishedSet);
      } else {
        playClip(chunks[nextIndex].start, chunks[nextIndex].end);
      }
    },
    [index, chunks, sets, accuracies, episodeId, progressKey, flushSessions, playClip, onComplete],
  );

  const startNextSet = useCallback(() => {
    setSetBreak(null);
    const chunk = chunks[index];
    if (chunk) playClip(chunk.start, chunk.end);
  }, [chunks, index, playClip]);

  const repeatSet = useCallback(
    (k: number) => {
      const { start, end } = sets[k];
      const next = Object.fromEntries(
        Object.entries(accuracies).filter(([i]) => Number(i) < start || Number(i) >= end),
      );
      setAccuracies(next);
      saveProgress(progressKey, { index: start, accuracies: next });
      setIndex(start);
      setSetBreak(null);
    },
    [sets, accuracies, progressKey],
  );

  // Refocus the typing box once it (re)mounts after Next/Skip — calling
  // focus() inside advance() is a no-op while the diff view is up.
  useEffect(() => {
    if (!done && result === null && setBreak === null) inputRef.current?.focus();
  }, [index, done, result, setBreak]);

  const restart = useCallback(() => {
    setIndex(0);
    setTyped("");
    setResult(null);
    setShowHint(false);
    setReplays(0);
    setSetBreak(null);
    setAccuracies({});
    saveProgress(progressKey, { index: 0, accuracies: {} });
  }, [progressKey]);

  if (!chunks.length) {
    return <p className="text-xs text-muted-foreground">Dictation is not available for this episode.</p>;
  }

  if (setBreak !== null && !done) {
    const { start, end } = sets[setBreak];
    const scores = Object.entries(accuracies)
      .filter(([i]) => Number(i) >= start && Number(i) < end)
      .map(([, acc]) => acc);
    const setAccuracy = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    const nextSet = sets[setBreak + 1];
    return (
      <div className="mx-auto max-w-md space-y-6 py-4 text-center">
        <div className="space-y-1">
          <p className="text-4xl font-bold text-foreground">{Math.round(setAccuracy * 100)}%</p>
          <p className="text-sm font-semibold text-foreground">
            {setBreak === 0 ? "Key sentences done" : `Set ${setBreak + 1} of ${sets.length} done`}
          </p>
          {setBreak === 0 && (
            <p className="text-xs text-muted-foreground">This episode now counts as practised.</p>
          )}
        </div>
        <div className="space-y-2">
          {nextSet && (
            <button type="button" autoFocus onClick={startNextSet} className="btn-solid w-full justify-center text-sm font-bold">
              Next {nextSet.end - nextSet.start} sentences
            </button>
          )}
          <button
            type="button"
            onClick={() => repeatSet(setBreak)}
            className="w-full py-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            Repeat this set
          </button>
        </div>
        <WeakestList chunks={chunks} accuracies={accuracies} from={start} to={end} onPlay={playClip} />
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-md space-y-6 py-4 text-center">
        <div className="space-y-1">
          <p className="text-4xl font-bold text-foreground">{Math.round(avgAccuracy * 100)}%</p>
          <p className="text-sm font-semibold text-foreground">All done</p>
          <p className="text-xs text-muted-foreground">{chunks.length} sentences</p>
        </div>
        <div className="space-y-2">
          {doneAction}
          <button
            type="button"
            onClick={restart}
            className="w-full py-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            Practice again
          </button>
        </div>
        <WeakestList chunks={chunks} accuracies={accuracies} from={0} to={chunks.length} onPlay={playClip} />
      </div>
    );
  }

  const chunk = chunks[index];
  if (!chunk) return null;

  const checked = result !== null;
  const setIdx = Math.max(0, sets.findIndex((st) => index >= st.start && index < st.end));
  const set = sets[setIdx];
  const setLength = set.end - set.start;
  const label =
    sets.length === 1 ? "" : setIdx === 0 ? "Key sentences · " : `Set ${setIdx + 1} of ${sets.length} · `;
  const quiet = "text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors";

  return (
    <div className="mx-auto max-w-xl space-y-5 py-2">
      {/* Where you are: one dot per sentence in this set */}
      <div className="space-y-2 text-center">
        <p className="text-xs text-muted-foreground">
          {label}
          {index - set.start + 1} of {setLength}
        </p>
        {setLength <= 20 ? (
          <div className="flex justify-center gap-1.5">
            {Array.from({ length: setLength }, (_, k) => {
              const i = set.start + k;
              const acc = accuracies[i];
              const dot =
                i === index
                  ? "w-5 bg-brand-primary"
                  : acc === undefined
                    ? "w-1.5 bg-muted-foreground/25"
                    : acc >= PASS_ACCURACY
                      ? "w-1.5 bg-emerald-500"
                      : "w-1.5 bg-amber-400";
              return <span key={i} className={`h-1.5 rounded-full transition-all ${dot}`} />;
            })}
          </div>
        ) : (
          <div className="mx-auto h-1.5 max-w-xs overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-brand-primary transition-all"
              style={{ width: `${((index - set.start) / setLength) * 100}%` }}
            />
          </div>
        )}
      </div>

      {/* Play */}
      <div className="flex flex-col items-center gap-2">
        {/* Same flat circle as the episode player above, one size up. */}
        <button
          type="button"
          onClick={replayChunk}
          aria-label={replays === 0 ? "Play sentence" : "Play again"}
          className="relative grid h-14 w-14 place-items-center rounded-full bg-brand-primary text-white shadow-sm shadow-brand-primary/30 transition-transform hover:scale-[1.04] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >
          {playing && <span className="absolute inset-0 animate-ping rounded-full bg-brand-primary/30" />}
          {playing ? (
            <SpeakerHigh weight="fill" className="relative h-6 w-6" />
          ) : (
            <Play weight="fill" className="relative h-6 w-6 translate-x-px" />
          )}
        </button>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setSlow((s) => !s)}
            aria-pressed={slow}
            className={slow ? "text-xs font-semibold text-brand-primary" : quiet}
          >
            {slow ? "Slow: on" : "Slow"}
          </button>
          {!checked && (
            <button type="button" onClick={() => setShowHint((h) => !h)} aria-pressed={showHint} className={showHint ? "text-xs font-semibold text-brand-primary" : quiet}>
              Hint
            </button>
          )}
        </div>
      </div>

      {!checked ? (
        <div className="space-y-3">
          {showHint && (
            <p className="text-center font-mono text-sm tracking-wide text-muted-foreground">
              {chunk.words.map(hintWord).join(" ")}
            </p>
          )}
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
            rows={3}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Type what you hear"
            className="w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-base outline-none transition-colors focus:border-brand-primary"
          />
          <button
            type="button"
            disabled={!typed.trim()}
            onClick={check}
            className="btn-solid w-full justify-center text-sm font-bold"
          >
            Check
          </button>
          <button type="button" onClick={() => advance(true)} className={`w-full py-1 ${quiet}`}>
            Skip
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl bg-secondary/50 px-4 py-4 text-center">
            <p className="text-base leading-loose">
              {result.tokens.map((t, i) => (
                <span key={i}>
                  {t.status === "correct" && <span className="text-foreground">{t.expected}</span>}
                  {t.status === "wrong" && (
                    <span className="text-rose-600">
                      <s className="text-sm opacity-60">{t.typed}</s> {t.expected}
                    </span>
                  )}
                  {t.status === "missing" && (
                    <span className="font-semibold text-amber-600 underline decoration-dotted underline-offset-4">
                      {t.expected}
                    </span>
                  )}{" "}
                </span>
              ))}
            </p>
            <p
              className={`text-xs font-semibold ${
                result.accuracy >= PASS_ACCURACY ? "text-emerald-600" : "text-amber-600"
              }`}
            >
              {result.correct === result.total
                ? "Perfect"
                : `${result.correct} of ${result.total} words right`}
            </p>
          </div>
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
            className="btn-solid w-full justify-center text-sm font-bold"
          >
            {index + 1 === set.end && index + 1 < chunks.length ? "Finish set" : "Next"}
          </button>
        </div>
      )}
    </div>
  );
}
