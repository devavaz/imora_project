"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";

import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { countFillers, paceLabel, wordCount, wordsPerMinute } from "@/lib/speaking/stats";
import { playCorrect, playWrong } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { RecordControl, TranscriptBox } from "./recorder";
import { ACTION, Band, Brief, Receipt, Stat } from "./shell";
import { useSpeech } from "./use-speech";

const SLOT = 20;
const ROUND = 5;

interface Turn {
  question: string;
  words: number;
  wpm: number;
  fillers: number;
  seconds: number;
}

/**
 * Part 1 rapid fire: five questions, twenty seconds each, stats after every one.
 *
 * The clip stops itself at the slot. The stats are what the transcript can
 * prove — pace, fillers, whether the reader used the whole slot — and the
 * band is the reader's own ear: a "Steady" after three "Slow"s is the point.
 */
export default function RapidFireDrill({
  kind,
  questions,
}: {
  kind: ProductiveKind;
  questions: { id: string; topic: string; question: string }[];
}) {
  const [screen, setScreen] = useState<"brief" | "play" | "done">("brief");
  const [offset, setOffset] = useState(0);
  const [i, setI] = useState(0);
  const [turns, setTurns] = useState<Turn[]>([]);
  const speech = useSpeech();
  // The clip closing is the review screen; no second flag to keep in step.
  const reviewing = speech.status === "stopped";

  const q = questions[(offset + i) % questions.length]!;

  useEffect(() => {
    if (speech.isRecording && speech.durationSec >= SLOT) speech.stop();
  }, [speech.isRecording, speech.durationSec, speech]);

  const words = wordCount(speech.transcript);
  const wpm = wordsPerMinute(speech.transcript, speech.durationSec);
  const pace = paceLabel(wpm, words);
  const fillers = countFillers(speech.transcript);
  const good = (pace === "natural" || pace === "steady") && fillers.total <= 1;

  const commit = () => {
    const turn: Turn = { question: q.question, words, wpm, fillers: fillers.total, seconds: speech.durationSec };
    if (good) playCorrect();
    else playWrong();
    const next = [...turns, turn];
    setTurns(next);
    speech.reset();
    if (next.length >= ROUND) setScreen("done");
    else setI((n) => n + 1);
  };

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("play")} />;

  if (screen === "done") {
    const avgWpm = Math.round(turns.reduce((a, t) => a + t.wpm, 0) / turns.length);
    const totalFillers = turns.reduce((a, t) => a + t.fillers, 0);
    const fullSlots = turns.filter((t) => t.seconds >= SLOT - 2).length;
    const spoken = turns.reduce((a, t) => a + t.words, 0);
    return (
      <Receipt
        kind={kind}
        // Filling the slot is what this drill scores, so that is the count
        // the log carries. Five words an answer is the floor for "spoke at
        // all" — under it the set is written as an attempt worth no XP.
        record={{
          score: { correct: fullSlots, outOf: ROUND, unit: "full slots" },
          durationSeconds: turns.reduce((a, t) => a + t.seconds, 0),
          worked: spoken >= ROUND * 5,
        }}
        title={avgWpm >= 110 ? "Natural pace" : avgWpm >= 85 ? "Steady, getting there" : "Slow — keep talking"}
        note={
          fullSlots < ROUND
            ? `You stopped early on ${ROUND - fullSlots} of ${ROUND}. A Part 1 answer that ends at eight seconds reads as “yes” with a reason missing.`
            : totalFillers > ROUND
              ? "You used the whole slot every time. Now the fillers: a silent pause costs less than an “um”."
              : "Full slots, clean answers. Next set, add one more detail to each."
        }
        stats={
          <>
            <Stat label="Pace" value={`${avgWpm} wpm`} tone={avgWpm >= 110 ? "good" : avgWpm >= 85 ? "warn" : "bad"} hint="aim 110+" />
            <Stat label="Fillers" value={totalFillers} tone={totalFillers <= ROUND ? "good" : "warn"} hint={`over ${ROUND} answers`} />
            <Stat label="Full slots" value={`${fullSlots}/${ROUND}`} tone={fullSlots === ROUND ? "good" : "warn"} />
          </>
        }
        onAgain={() => {
          setOffset((o) => o + ROUND);
          setI(0);
          setTurns([]);
          setScreen("play");
        }}
      >
        <ul className="divide-y divide-border/60 rounded-xl border border-border/70">
          {turns.map((t, n) => (
            <li key={n} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
              <span className="w-5 shrink-0 font-mono text-xs text-muted">{n + 1}</span>
              <span className="min-w-0 flex-1 truncate text-foreground/85">{t.question}</span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{t.wpm} wpm · {t.fillers} um</span>
            </li>
          ))}
        </ul>
      </Receipt>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-6 pt-4">
          <div className="flex items-center gap-1.5" aria-label={`Question ${turns.length + 1} of ${ROUND}`}>
            {Array.from({ length: ROUND }, (_, n) => (
              <span key={n} className={cn("h-1.5 w-8 rounded-full", n < turns.length ? "bg-primary" : n === turns.length ? "bg-primary/40" : "bg-secondary")} />
            ))}
          </div>
          <div className="w-full rounded-2xl border border-border bg-surface px-5 py-6 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wider text-module-speaking">Part 1 · {q.topic}</p>
            <p className="mt-2 text-xl font-medium leading-snug tracking-tight">{q.question}</p>
          </div>

          {!reviewing ? (
            <RecordControl
              recording={speech.isRecording}
              seconds={speech.durationSec}
              cap={SLOT}
              target={[12, SLOT]}
              onStart={() => void speech.start()}
              onStop={speech.stop}
            />
          ) : (
            <div className="w-full space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Pace" value={pace === "too short" ? "—" : `${wpm}`} hint={pace} tone={pace === "natural" ? "good" : pace === "steady" ? "plain" : "warn"} />
                <Stat label="Fillers" value={fillers.total} tone={fillers.total === 0 ? "good" : fillers.total <= 1 ? "plain" : "warn"} hint={Object.keys(fillers.found).slice(0, 2).join(", ") || undefined} />
                <Stat label="Words" value={words} hint={`in ${speech.durationSec}s`} />
              </div>
              {speech.audioUrl && <audio controls src={speech.audioUrl} className="w-full" />}
              <TranscriptBox value={speech.transcript} onChange={speech.setTranscript} supported={speech.supported} />
            </div>
          )}
          {speech.error && <p className="text-sm text-coral">{speech.error}</p>}
        </div>
      </div>
      {reviewing && (
        <Band
          tone={words < 10 ? "wrong" : good ? "right" : "shown"}
          title={words < 10 ? "Too short to judge" : good ? "That is a Part 1 answer" : pace === "slow" ? "Slow" : `${fillers.total} fillers`}
          body={
            words < 10
              ? "Answer, then a reason, then a detail. Try to fill the slot."
              : good
                ? "Answer, reason, detail — and you used the slot."
                : pace === "slow"
                  ? "Long gaps between words. Say the first thing that is true, then explain it."
                  : "Replace the filler with a short silence. The examiner hears “um”; nobody hears a pause."
          }
          action={
            <button type="button" className={ACTION} onClick={commit}>
              {turns.length + 1 >= ROUND ? "Finish" : "Next"} <ArrowRight size={16} weight="bold" />
            </button>
          }
        />
      )}
    </div>
  );
}
