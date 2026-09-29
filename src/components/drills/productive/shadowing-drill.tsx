"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Play, SpeakerHigh } from "@phosphor-icons/react";

import type { ShadowSet } from "@/data/drills/productive/content";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { shadowClip, type ShadowClip } from "@/data/drills/productive/shadowing-clips";
import { matchShadow, shadowVerdict, type LevelSample, type ShadowMatch, type WordMark } from "@/lib/speaking/shadow-match";
import { scriptOverlap, wordCount, wordsPerMinute } from "@/lib/speaking/stats";
import { playCorrect, playWrong } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { RecordControl, TranscriptBox } from "./recorder";
import { useModelVoice } from "./model-voice";
import { ACTION, Band, Brief, GHOST, Receipt, Stage, Stat } from "./shell";
import { useSpeech } from "./use-speech";

/** The clip plus a beat to finish the last phrase, when there is no render to measure. */
const FALLBACK_CAP = 40;

/**
 * Shadowing: hear the model, then speak over it.
 *
 * The model is a rendered clip — one British woman, read once by Fish Audio
 * at a followable 145wpm and timed word by word against that render with
 * Whisper (`scripts/tts/gen-shadowing.ts`). `useModelVoice` plays it and
 * reports which token is being spoken off the audio's own clock.
 *
 * It used to be `window.speechSynthesis`, and the *whole drill* rested on
 * that voice's word-boundary events: they drew the highlight and they were
 * the model's timeline. That made the score a function of the browser —
 * Safari and Firefox fire those events sparsely or not at all, so the
 * highlight stuck on the first word and a perfect run scored as silent — and
 * "your pace vs the model" compared two readers to two different models.
 *
 * **The model's timeline is what makes the timing check possible.** The
 * transcript can say which words came back; it cannot say *when*, and when is
 * the entire skill — a reader who hears each phrase and then repeats it
 * scores a perfect transcript and has not shadowed anything. So while the clip
 * records, an `AnalyserNode` on the live microphone samples whether the reader
 * is making sound, and `shadow-match.ts` lines that up against the model's
 * word onsets.
 *
 * The reader sees it happen: the karaoke highlight goes green while they are
 * audible and hollow while they are not, so falling behind is visible in the
 * moment rather than explained afterwards.
 */
export default function ShadowingDrill({
  kind,
  sets,
  clipFor = shadowClip,
  embedded,
}: {
  kind: ProductiveKind;
  sets: ShadowSet[];
  /** Where a set's rendered model comes from. The Roadmap renders its own clips. */
  clipFor?: (id: string) => ShadowClip | null;
  /**
   * Played inside another surface: no brief (that surface already said what
   * this is), and the receipt's way on is `onFinish` rather than the hub.
   * `onFinish` gets the share of the script that came back, 0–1.
   */
  embedded?: { onFinish: (matched: number) => void; onContinue: () => void };
}) {
  const [screen, setScreen] = useState<"brief" | "listen" | "shadow">(embedded ? "listen" : "brief");
  const [round, setRound] = useState(0);
  const speech = useSpeech();
  const set = sets[round % sets.length]!;

  /** One clock for both timelines — the model's words and the reader's voice. */
  const originRef = useRef(0);
  const marksRef = useRef<WordMark[]>([]);
  const levelsRef = useRef<LevelSample[]>([]);
  const [match, setMatch] = useState<ShadowMatch | null>(null);
  /**
   * The marks the match was computed from, kept beside it.
   *
   * `match.words` is one entry per *mark*, and a mark is not guaranteed to be
   * one per token: the browser-voice fallback fires a boundary event per word
   * it feels like — skipping one, firing twice inside another, staying silent
   * through punctuation. Indexing the script's tokens by position in the
   * marks array therefore drifts by however many were missing, and colours the
   * wrong words — silently, and more the further into the script you read. The
   * marks carry the token index they belong to, so the receipt joins on that
   * instead of on position. A rendered clip emits one mark per token and would
   * not need this; the join is what makes the two paths interchangeable.
   */
  const [marks, setMarks] = useState<WordMark[]>([]);
  /** Is the reader audible *right now* — the live half of the feedback. */
  const [live, setLive] = useState(false);

  const tokens = useMemo(() => {
    const out: { text: string; start: number }[] = [];
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(set.script))) out.push({ text: m[0], start: m.index });
    return out;
  }, [set.script]);

  /**
   * The rendered model, if this set has one and it still fits the script.
   *
   * The length check is the guard that matters. A clip's word times are one
   * per drawn token, so a script edited after the render — a comma added, a
   * clause cut — leaves times that address the wrong words, and the drill
   * would highlight and score confidently off a drifting timeline. Refusing
   * the clip falls back to the browser voice, which is worse and obvious;
   * keeping it would be worse and invisible. Re-run
   * `npx tsx scripts/tts/gen-shadowing.ts --force --only=<id>` after an edit.
   */
  const clip = useMemo(() => {
    const c = clipFor(set.id);
    return c && c.words.length === tokens.length ? c : null;
  }, [clipFor, set.id, tokens.length]);

  const voice = useModelVoice(set.script, clip);
  const { at, playing } = voice;

  /**
   * How long the clip may run: the model plus a beat to finish the last
   * phrase. Derived rather than fixed, because the corpus runs from eighteen
   * seconds to thirty-six and a single cap either cuts the long ones off or
   * leaves the short ones recording silence.
   */
  const CAP = clip ? Math.ceil(clip.seconds + 4) : FALLBACK_CAP;

  /**
   * Stamp the model's timeline while a clip is being recorded.
   *
   * `at` is the model's own elapsed time, not a reading of the wall clock at
   * the moment the callback happened to fire. With a rendered clip that time
   * is measured rather than observed, so the timeline no longer carries the
   * polling jitter the browser voice's boundary events did; the only offset
   * left against the reader's track is however long `audio.play()` took to
   * start, which is a tenth of a second against a check that works in words.
   *
   * Only while shadowing — a listen-through has no reader track to compare
   * against, and recording marks then would leave a stale timeline for the
   * run that follows.
   */
  const markWord = (idx: number, at: number) => {
    if (originRef.current > 0 && marksRef.current.at(-1)?.index !== idx) {
      marksRef.current.push({ index: idx, t: at });
    }
  };

  /**
   * Sample the reader's loudness while the clip records.
   *
   * The gate adapts inside the first second — a running floor and ceiling
   * rather than a fixed number — because the live indicator has to be right
   * on a laptop across the desk as well as a phone at the chin, and it has no
   * clip to take percentiles over yet. `levelsRef` keeps the whole track for
   * `matchShadow` to align afterwards; `live` is only for the highlight.
   */
  useEffect(() => {
    const stream = speech.stream;
    if (!stream || !speech.isRecording) return;
    let raf: number | null = null;
    let ctx: AudioContext | null = null;
    try {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      let lo = 1;
      let hi = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        const level = Math.min(1, peak / 128);
        lo = Math.min(lo, level);
        hi = Math.max(hi, level);
        levelsRef.current.push({ t: (performance.now() - originRef.current) / 1000, v: level });
        setLive(hi - lo > 0.02 && level > lo + (hi - lo) * 0.3);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch {
      /* No Web Audio — the drill still scores the transcript. */
    }
    return () => {
      if (raf != null) cancelAnimationFrame(raf);
      void ctx?.close().catch(() => {});
      setLive(false);
    };
  }, [speech.stream, speech.isRecording]);

  useEffect(() => {
    if (speech.isRecording && speech.durationSec >= CAP) speech.stop();
  }, [speech.isRecording, speech.durationSec, speech, CAP]);

  const finished = screen === "shadow" && speech.status === "stopped";

  useEffect(() => {
    if (!finished) return;
    const r = scriptOverlap(set.script, speech.transcript);
    if (r.ratio >= 0.8) playCorrect();
    else playWrong();
    embedded?.onFinish(r.ratio);
    const marks = [...marksRef.current];
    const end = marks.length > 0 ? Math.max(marks.at(-1)!.t + 0.6, voice.seconds) : 0;
    setMatch(matchShadow(marks, levelsRef.current, end));
    setMarks(marks);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per clip, not per transcript edit
  }, [finished]);

  const shadow = async () => {
    marksRef.current = [];
    levelsRef.current = [];
    setMatch(null);
    setMarks([]);
    const ok = await speech.start();
    if (!ok) return;
    // Set after the mic opens and before the model does, so the two timelines
    // share an origin. `markWord` reads it to stamp each word onset.
    originRef.current = performance.now();
    await voice.play(markWord);
    // Give the reader a beat to finish the last phrase, then close the clip.
    setTimeout(() => speech.stop(), 1500);
  };

  const again = () => {
    voice.stop();
    speech.reset();
    setMatch(null);
    setMarks([]);
    marksRef.current = [];
    levelsRef.current = [];
    originRef.current = 0;
    setRound((r) => r + 1);
    setScreen("listen");
  };

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("listen")} />;

  if (finished) {
    const r = scriptOverlap(set.script, speech.transcript);
    const pct = Math.round(r.ratio * 100);
    const wpm = wordsPerMinute(speech.transcript, speech.durationSec);
    const modelWpm = voice.seconds > 0 ? Math.round((wordCount(set.script) / voice.seconds) * 60) : 0;
    const said = new Set(speech.transcript.toLowerCase().replace(/[^a-z0-9'\s-]/g, " ").split(/\s+/));
    const timing = match && !match.thin ? shadowVerdict(match) : null;
    const silentTokens = new Set<number>();
    if (match && !match.thin) {
      marks.forEach((w, i) => {
        if (match.words[i] === false) silentTokens.add(w.index);
      });
    }
    return (
      <Receipt
        kind={kind}
        // Words of the script that came back. Nothing matched means nothing
        // was shadowed — a silent run reaches this screen too.
        record={{
          score: { correct: r.matched, outOf: r.total, unit: "script words" },
          durationSeconds: speech.durationSec,
          worked: r.matched > 0,
        }}
        title={pct >= 90 ? "Almost word for word" : pct >= 70 ? "Most of it" : "Keep listening"}
        note={pct >= 90 ? "Now the same script at full speed: press Shadow again and try to stay a half-word behind the voice." : "Highlighted words are the ones the recogniser missed. Say those phrases alone three times, then run it again."}
        stats={
          <>
            <Stat label="Script matched" value={`${pct}%`} tone={pct >= 80 ? "good" : pct >= 60 ? "warn" : "bad"} hint={`${r.matched} of ${r.total} words`} />
            <Stat label="Your pace" value={`${wpm} wpm`} hint={modelWpm ? `model ${modelWpm}` : undefined} tone={modelWpm && Math.abs(wpm - modelWpm) <= 20 ? "good" : "plain"} />
            {match && !match.thin && (
              <Stat
                label="In step"
                value={`${Math.round(match.coverage * 100)}%`}
                tone={match.coverage >= 0.7 ? "good" : match.coverage >= 0.4 ? "warn" : "bad"}
                hint={match.startLag !== null ? `joined in ${match.startLag.toFixed(1)}s` : "silent"}
              />
            )}
          </>
        }
        onAgain={again}
        actions={
          embedded ? (
            <button type="button" className={ACTION} onClick={embedded.onContinue}>
              Back to the road <ArrowRight size={16} weight="bold" />
            </button>
          ) : undefined
        }
      >
        {timing && (
          <p
            className={cn(
              "text-sm font-bold tracking-tight",
              timing.tone === "good" ? "text-primary" : timing.tone === "warn" ? "text-amber-600" : "text-coral",
            )}
          >
            {timing.title}
            <span className="ml-2 font-normal text-muted-foreground">{timing.note}</span>
          </p>
        )}
        {/* Two signals on one paragraph, because they mean different things
            and a reader needs to tell them apart. Coral is *timing*: the model
            said this and you were not making any sound. The dotted underline
            is the transcript: you were talking, but this word did not come
            back — a pronunciation problem, not a rhythm one. A word can be
            both, and colouring by only the transcript (as this did) made a
            reader who never opened their mouth look identical to one who
            shadowed the whole thing with a thick accent. */}
        <p className="rounded-xl border border-border/70 bg-background/60 px-4 py-3 text-[16px] leading-[1.9]">
          {tokens.map((t, i) => {
            const clean = t.text.toLowerCase().replace(/[^a-z0-9'-]/g, "");
            const heard = said.has(clean);
            // A token with no boundary event is not evidence of silence, so
            // it is simply absent from the set rather than assumed guilty.
            const silent = silentTokens.has(i);
            return (
              <span
                key={i}
                className={cn(
                  "mr-[0.3em] inline-block rounded px-0.5",
                  silent && "bg-coral/15 text-coral",
                  !heard && !silent && "underline decoration-amber-500/70 decoration-dotted underline-offset-4",
                )}
              >
                {t.text}
              </span>
            );
          })}
        </p>
        {match && !match.thin && (
          <p className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground/55">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-coral/60" aria-hidden /> you were silent
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-3 border-b-2 border-dotted border-amber-500/70" aria-hidden /> said, not recognised
            </span>
          </p>
        )}
        <button type="button" className={GHOST} onClick={() => { voice.stop(); speech.reset(); }}>
          Shadow this one again
        </button>
        {speech.audioUrl && <audio controls src={speech.audioUrl} className="w-full" />}
        <TranscriptBox value={speech.transcript} onChange={speech.setTranscript} supported={speech.supported} />
      </Receipt>
    );
  }

  const listening = screen === "listen";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Stage width="wide">
        {/* Embedded (the Roadmap), the question is the heading and nothing
            labels it; the drill keeps its eyebrow. */}
        {embedded ? (
          <p className="w-full text-center text-[17px] font-semibold tracking-tight text-foreground">{set.question}</p>
        ) : (
          <div className="w-full text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-module-speaking">Model answer</p>
            <p className="mt-1 text-sm text-muted">{set.question}</p>
          </div>
        )}
        <p className="w-full rounded-2xl border border-border bg-surface px-6 py-6 text-[19px] leading-[1.9] tracking-tight" aria-live="off">
          {tokens.map((t, i) => (
            <span
              key={i}
              className={cn(
                "mr-[0.3em] inline-block rounded px-0.5 transition-colors duration-100",
                i < at && "text-foreground/45",
                // The word the model is on. While shadowing it also reports
                // the reader: filled while they are audible, hollow while
                // they are not — so dropping out is something you see as it
                // happens rather than something explained to you afterwards.
                i === at && playing && !speech.isRecording && "bg-primary/20 text-foreground",
                i === at && playing && speech.isRecording && live && "bg-module-speaking text-white",
                i === at &&
                  playing &&
                  speech.isRecording &&
                  !live &&
                  "text-foreground ring-1 ring-inset ring-coral/60",
                i > at && "text-foreground/85",
              )}
            >
              {t.text}
            </span>
          ))}
        </p>

        {listening ? (
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button type="button" className={ACTION} onClick={() => void voice.play()} disabled={playing}>
              <SpeakerHigh size={18} weight="fill" /> {at === -1 ? "Play the model" : "Play again"}
            </button>
            {embedded && (
              <button type="button" className={GHOST} disabled={at === -1 || playing} onClick={() => setScreen("shadow")}>
                Shadow it <ArrowRight size={16} weight="bold" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <RecordControl recording={speech.isRecording} seconds={speech.durationSec} cap={CAP} onStart={() => void shadow()} onStop={speech.stop} disabled={playing && !speech.isRecording} />
            {embedded && !speech.isRecording && (
              <button type="button" className={GHOST} onClick={() => setScreen("listen")}>
                <Play size={14} weight="fill" /> Hear it again
              </button>
            )}
          </div>
        )}
        {(speech.error || voice.error) && (
          <p className="text-sm text-coral">{speech.error ?? voice.error}</p>
        )}
      </Stage>
      {embedded ? null : listening ? (
        <Band
          tone="plain"
          body="Listen once for the rhythm — which words are loud, and where the voice drops."
          action={
            <button type="button" className={ACTION} disabled={at === -1 || playing} onClick={() => setScreen("shadow")}>
              Shadow it <ArrowRight size={16} weight="bold" />
            </button>
          }
        />
      ) : (
        <Band
          tone="plain"
          body={speech.isRecording ? "Stay a half-word behind the voice." : "Press record. The model starts as you do — speak over it."}
          action={
            !speech.isRecording ? (
              <button type="button" className={GHOST} onClick={() => setScreen("listen")}>
                <Play size={14} weight="fill" /> Hear it again
              </button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
