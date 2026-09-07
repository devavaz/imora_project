"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "@phosphor-icons/react";

import {
  analyseFluency,
  at,
  findRepeats,
  PAUSE_COUNTED,
  PAUSE_LONG,
  PAUSE_MIN,
  verdictFor,
  type FluencyReport,
} from "@/lib/speaking/fluency";
import { detectSpeech, type SpeechSegment } from "@/lib/speaking/vad";
import { cn } from "@/lib/utils";

/**
 * The fluency map: two minutes of your own voice, with the silences in it.
 *
 * The receipt already told the reader they spoke for 1:52. It could not tell
 * them that forty seconds of that was silence, that they were fine until 1:10
 * and then stopped three times in twenty seconds, or that their longest
 * unbroken stretch was nine seconds. IELTS Fluency is graded on exactly those
 * things — hesitation, and whether you can speak at length — and none of them
 * exist in a transcript. They are in the recording, which was being kept and
 * thrown away.
 *
 * **It is handed the Blob, never a blob URL.** `fetch()` on a `blob:` URL is
 * a `connect-src` request, and this app's CSP does not list `blob:` there —
 * only under `media-src`, which is why `<audio src={blobUrl}>` works
 * everywhere in the drills and the first version of this component silently
 * rendered nothing. Widening the policy for one panel would have been the
 * wrong trade; the recorder already holds the Blob.
 *
 * **It plays from the decoded buffer, not from the `<audio>` element**, and
 * that is not a preference. MediaRecorder writes WebM with no Duration
 * element and no Cues, so `audio.duration` is `Infinity` and setting
 * `currentTime` on it either does nothing or lands somewhere else — a
 * click-to-seek map built on the audio tag is broken on the exact file format
 * Chrome hands us. The buffer is already decoded for the analysis, so playing
 * from it costs one `AudioBufferSourceNode`, gives sample-accurate seeking,
 * and makes the playhead exact.
 *
 * The waveform is drawn mirrored about a centreline, the same idiom as the
 * drill card archetypes (`speaking-preview.tsx`), so the picture on the
 * receipt is recognisably the same language as the picture on the card that
 * sent you here.
 */

/**
 * One literal per member, not `"idle" | "working"` on a shared one — a union
 * discriminant does not narrow away, so TypeScript could never prove the
 * ready branch was ready.
 */
type State =
  | { phase: "idle" }
  | { phase: "working" }
  | { phase: "failed" }
  | { phase: "ready"; report: FluencyReport; envelope: number[]; hopSec: number; segments: SpeechSegment[] };

export function FluencyMap({
  blob,
  transcript,
  targetSeconds,
  compact,
}: {
  blob: Blob;
  transcript: string;
  /** The slot the drill asked for, if it has one — used only by the verdict. */
  targetSeconds?: number;
  /**
   * Drop the four stat cells and keep the picture and the sentence.
   *
   * For a screen that already reports length and word count of its own — the
   * Part 3 review, which shows Moves / Length / Words above this — the cells
   * would put seven numbers in front of a reader who has not yet been told
   * the one thing this component is for. The picture is not redundant with
   * anything; the numbers are.
   */
  compact?: boolean;
}) {
  const [state, setState] = useState<State>({ phase: "idle" });
  const bufferRef = useRef<AudioBuffer | null>(null);

  // --- Analyse once per clip.
  useEffect(() => {
    let live = true;
    setState({ phase: "working" });
    (async () => {
      try {
        const bytes = await blob.arrayBuffer();
        const Ctx =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const buffer = await ctx.decodeAudioData(bytes);
        // Analysis is done; the playback context is opened lazily on the
        // first press, so a reader who never plays never holds one open.
        void ctx.close().catch(() => {});
        if (!live) return;
        bufferRef.current = buffer;
        const { segments, envelope, hopSec, duration } = detectSpeech(
          buffer.getChannelData(0),
          buffer.sampleRate,
        );
        setState({
          phase: "ready",
          report: analyseFluency(segments, duration, transcript),
          envelope,
          hopSec,
          segments,
        });
      } catch {
        // A codec this browser cannot decode, or an empty clip. The receipt
        // is still complete without the map, so it fails quietly.
        if (live) setState({ phase: "failed" });
      }
    })();
    return () => {
      live = false;
    };
    // The transcript is editable on the receipt, but re-decoding the audio on
    // every keystroke is madness — the word count is refreshed below instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  if (state.phase === "failed" || state.phase === "idle") return null;
  if (state.phase === "working") {
    return (
      <div
        className={cn(
          "w-full animate-pulse rounded-2xl border border-border/60 bg-secondary/30",
          compact ? "h-[140px]" : "h-[220px]",
        )}
      />
    );
  }
  return (
    <Ready
      report={state.report}
      envelope={state.envelope}
      hopSec={state.hopSec}
      segments={state.segments}
      buffer={bufferRef.current}
      transcript={transcript}
      targetSeconds={targetSeconds}
      compact={compact}
    />
  );
}

const HEIGHT = 76;
/**
 * A reserved band at the top for the long-pause labels. Without it they sat
 * on the waveform, which is the one place on this picture that must stay
 * unobstructed.
 */
const LABEL_BAND = 13;
const MID = LABEL_BAND + (HEIGHT - LABEL_BAND) / 2;

function Ready({
  report: base,
  envelope,
  hopSec,
  segments,
  buffer,
  transcript,
  targetSeconds,
  compact,
}: {
  report: FluencyReport;
  envelope: number[];
  hopSec: number;
  segments: readonly SpeechSegment[];
  buffer: AudioBuffer | null;
  transcript: string;
  targetSeconds?: number;
  compact?: boolean;
}) {
  // Only the text-derived halves recompute when the reader fixes a misheard
  // word in the transcript box; the segmentation is fixed by the audio.
  const report = useMemo<FluencyReport>(() => {
    const text = transcript.trim();
    if (!text) return base;
    return {
      ...base,
      wordsPerRun: base.runs > 0 ? text.split(/\s+/).length / base.runs : null,
      repeats: findRepeats(transcript),
    };
  }, [base, transcript]);
  const verdict = useMemo(() => verdictFor(report, targetSeconds), [report, targetSeconds]);
  const silences = useMemo(
    () =>
      segments
        .filter((s) => !s.speech && s.end - s.start >= PAUSE_MIN)
        .map((s) => ({ start: s.start, end: s.end, seconds: s.end - s.start })),
    [segments],
  );
  const { playing, position, toggle, seek } = usePlayback(buffer, report.duration);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const onSeek = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const box = svgRef.current?.getBoundingClientRect();
      if (!box || box.width === 0) return;
      seek(((e.clientX - box.left) / box.width) * report.duration);
    },
    [report.duration, seek],
  );

  const pct = (t: number) => (report.duration > 0 ? (t / report.duration) * 100 : 0);

  return (
    <div className="space-y-3 rounded-2xl border border-border/70 bg-background/60 p-3.5">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={toggle}
          disabled={!buffer}
          aria-label={playing ? "Pause" : "Play the recording"}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-module-speaking text-white transition-transform active:scale-95 disabled:opacity-40"
        >
          {playing ? <Pause size={15} weight="fill" /> : <Play size={15} weight="fill" />}
        </button>
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-sm font-bold tracking-tight",
              verdict.tone === "good" ? "text-primary" : verdict.tone === "warn" ? "text-amber-600" : "text-coral",
            )}
          >
            {verdict.title}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{verdict.note}</p>
        </div>
      </div>

      {/* The map. Clicking anywhere on it plays from there, which is what
          turns a chart into evidence: the reader hears the silence they are
          being shown. */}
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 1000 ${HEIGHT}`}
          preserveAspectRatio="none"
          onClick={onSeek}
          role="img"
          aria-label={`Waveform of your ${at(report.duration)} answer, with ${report.pauses.length} pauses marked. Click to play from a point.`}
          className="h-[76px] w-full cursor-pointer touch-none"
        >
          {/* Every silence is tinted, including the trailing one the stats
              deliberately do not count — reaching for the stop button is not
              hesitation, but it *is* silence, and a map that draws only the
              silences it disapproves of is a map that hides the shape of the
              answer. What is counted and what is drawn are different
              questions; `silences` answers the second. */}
          {silences.map((p) => (
            <rect
              key={p.start}
              x={(p.start / report.duration) * 1000}
              y={LABEL_BAND}
              width={((p.end - p.start) / report.duration) * 1000}
              height={HEIGHT - LABEL_BAND}
              className={
                p.seconds >= PAUSE_LONG
                  ? "fill-coral/20"
                  : p.seconds >= PAUSE_COUNTED
                    ? "fill-amber-500/18"
                    : "fill-secondary/70"
              }
            />
          ))}
          <Waveform envelope={envelope} hopSec={hopSec} duration={report.duration} />
          {/* The longest pause is the one worth naming. */}
          {report.pauses
            .filter((p) => p.long)
            .slice(0, 4)
            .map((p) => (
              <text
                key={`t${p.start}`}
                x={((p.start + p.end) / 2 / report.duration) * 1000}
                y={9}
                textAnchor="middle"
                className="fill-coral font-mono text-[9px] font-bold"
                style={{ fontSize: 9 }}
              >
                {p.seconds.toFixed(1)}s
              </text>
            ))}
        </svg>
        {playing && (
          <span
            className="pointer-events-none absolute inset-y-0 w-px bg-foreground/70"
            style={{ left: `${pct(position)}%` }}
            aria-hidden
          />
        )}
      </div>

      <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-wider text-muted-foreground/50">
        <span>0:00</span>
        <span className="flex items-center gap-2.5">
          <Key className="bg-module-speaking" label="talking" />
          <Key className="bg-amber-500/50" label="pause" />
          <Key className="bg-coral/50" label="over 1.5s" />
        </span>
        <span>{at(report.duration)}</span>
      </div>

      {compact ? null : (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Cell
          label="Talking"
          value={at(report.speakingSeconds)}
          hint={`of ${at(report.duration)}`}
          tone={report.speechRatio >= 0.8 ? "good" : report.speechRatio >= 0.6 ? "warn" : "bad"}
        />
        <Cell
          label="Longest run"
          value={`${report.longestRunSeconds.toFixed(0)}s`}
          hint="unbroken"
          tone={report.longestRunSeconds >= 12 ? "good" : report.longestRunSeconds >= 8 ? "warn" : "bad"}
        />
        <Cell
          label="Pauses"
          value={report.pauses.length}
          hint={report.longestPauseSeconds > 0 ? `longest ${report.longestPauseSeconds.toFixed(1)}s` : "none over 0.6s"}
          tone={report.pauses.filter((p) => p.long).length === 0 ? "good" : "warn"}
        />
        <Cell
          label="Words per run"
          value={report.wordsPerRun ? report.wordsPerRun.toFixed(0) : "—"}
          hint="between pauses"
          tone={report.wordsPerRun && report.wordsPerRun >= 12 ? "good" : "plain"}
        />
      </div>
      )}
    </div>
  );
}

/**
 * The voice itself, mirrored about the centreline.
 *
 * Bars are placed on the time axis rather than laid out evenly, so a pause is
 * an exact gap of the right width and the picture stays honest at any zoom.
 * The bar count is capped: a two-minute clip is 12,000 envelope frames and
 * drawing them all would be 12,000 DOM nodes for a 600px-wide picture.
 */
function Waveform({
  envelope,
  hopSec,
  duration,
}: {
  envelope: readonly number[];
  hopSec: number;
  duration: number;
}) {
  const bars = useMemo(() => {
    if (duration <= 0 || envelope.length === 0) return [];
    // ~4px apart on a 560px-wide map. Denser than this and the bars merge
    // into a green slab with no rhythm in it, which is the one thing a
    // waveform has to show.
    const COUNT = Math.min(140, envelope.length);
    const per = envelope.length / COUNT;
    const out: { x: number; h: number }[] = [];
    for (let i = 0; i < COUNT; i++) {
      const from = Math.floor(i * per);
      const to = Math.max(from + 1, Math.floor((i + 1) * per));
      // Mostly mean, a little peak.
      //
      // Pure peak saturates: two minutes across 140 bars is 0.7s a bar, which
      // is longer than any syllable, so every bar containing speech at all
      // hits the maximum and the picture becomes a solid green slab with the
      // rhythm averaged out of it. Pure mean loses the onsets. The blend
      // keeps a bar with one loud burst visibly taller than a bar of quiet
      // mumbling, which at this zoom is the only dynamic there is room to
      // show — and it is a real one: it is where the reader was emphatic and
      // where they trailed off.
      let peak = 0;
      let sum = 0;
      let n = 0;
      for (let k = from; k < to && k < envelope.length; k++) {
        const v = envelope[k]!;
        peak = Math.max(peak, v);
        sum += v;
        n++;
      }
      const mean = n > 0 ? sum / n : 0;
      out.push({ x: ((from * hopSec) / duration) * 1000, h: 0.7 * mean + 0.3 * peak });
    }
    return out;
  }, [envelope, hopSec, duration]);

  const width = bars.length > 1 ? Math.max(2.2, (bars[1]!.x - bars[0]!.x) * 0.55) : 3;

  return (
    <>
      {bars.map((b, i) => {
        // A floor, so a quiet moment is a dot on the line rather than a hole.
        const h = Math.max(1.5, b.h * (HEIGHT - LABEL_BAND - 10));
        return (
          <rect
            key={i}
            x={b.x}
            y={MID - h / 2}
            width={width}
            height={h}
            rx={width / 2}
            className="fill-module-speaking"
          />
        );
      })}
    </>
  );
}

function Key({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={cn("h-1.5 w-1.5 rounded-full", className)} aria-hidden />
      {label}
    </span>
  );
}

function Cell({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone: "plain" | "good" | "warn" | "bad";
}) {
  const colour =
    tone === "good" ? "text-primary" : tone === "warn" ? "text-amber-600" : tone === "bad" ? "text-coral" : "text-foreground";
  return (
    <div className="rounded-xl border border-border/60 bg-card px-3 py-2">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground/60">{label}</p>
      <p className={cn("mt-0.5 text-base font-semibold tabular-nums tracking-tight", colour)}>{value}</p>
      {hint && <p className="text-[10px] text-muted-foreground/60">{hint}</p>}
    </div>
  );
}

/**
 * Playback straight from the decoded buffer.
 *
 * An `AudioBufferSourceNode` is single-use — it cannot be restarted after
 * `stop()` — so every play builds a new one. The position is derived from the
 * context clock rather than counted with a timer, which is what keeps the
 * playhead on the sample the reader is hearing instead of drifting a frame at
 * a time across two minutes.
 */
function usePlayback(buffer: AudioBuffer | null, duration: number) {
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const srcRef = useRef<AudioBufferSourceNode | null>(null);
  const originRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const halt = useCallback(() => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    const src = srcRef.current;
    srcRef.current = null;
    if (src) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        /* never started, or already ended */
      }
    }
    setPlaying(false);
  }, []);

  useEffect(
    () => () => {
      halt();
      void ctxRef.current?.close().catch(() => {});
      ctxRef.current = null;
    },
    [halt],
  );

  const play = useCallback(
    (from: number) => {
      if (!buffer) return;
      halt();
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = (ctxRef.current ??= new Ctx());
      void ctx.resume().catch(() => {});
      const offset = Math.max(0, Math.min(from, Math.max(0, duration - 0.05)));
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.onended = () => {
        // Only a natural end resets the head; `halt` detaches this first, so
        // a seek mid-play does not bounce the position back to zero.
        if (srcRef.current === src) {
          halt();
          setPosition(0);
        }
      };
      originRef.current = ctx.currentTime - offset;
      src.start(0, offset);
      srcRef.current = src;
      setPosition(offset);
      setPlaying(true);

      const tick = () => {
        const c = ctxRef.current;
        if (!c || !srcRef.current) return;
        setPosition(Math.min(duration, c.currentTime - originRef.current));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [buffer, duration, halt],
  );

  const toggle = useCallback(() => {
    if (playing) halt();
    else play(position >= duration - 0.05 ? 0 : position);
  }, [playing, halt, play, position, duration]);

  // Clicking the map always plays from there — a seek that only moved a
  // marker would leave the reader looking at a silence they still cannot hear.
  const seek = useCallback((to: number) => play(to), [play]);

  return { playing, position, toggle, seek };
}
