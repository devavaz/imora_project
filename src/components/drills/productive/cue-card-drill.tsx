"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, X } from "@phosphor-icons/react";

import type { CueCardSet } from "@/data/drills/productive/content";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { bulletCoverage, formatClock, paceLabel, wordCount, wordsPerMinute } from "@/lib/speaking/stats";
import { playCorrect, playWrong } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { FluencyMap } from "./fluency-map";
import { RecordControl, TranscriptBox } from "./recorder";
import { ACTION, Band, Brief, GHOST, Receipt, Stat } from "./shell";
import { useSpeech } from "./use-speech";

const PREP = 60;
const CAP = 120;
const TARGET: [number, number] = [90, 120];

/**
 * Cover the cue card: one minute to prepare, two to speak, and the receipt
 * says which bullets the transcript reached.
 *
 * The prep minute has a notes box because that is what the real exam gives
 * you — a pencil and paper — and the notes stay on screen while recording.
 * Coverage is a keyword check, and the panel shows the words it looked for,
 * so a reader who covered "why" with "I'll never forget it" can see why the
 * tick did not land rather than distrust the drill.
 */
export default function CueCardDrill({ kind, cards }: { kind: ProductiveKind; cards: CueCardSet[] }) {
  const [screen, setScreen] = useState<"brief" | "prep" | "speak" | "done">("brief");
  const [round, setRound] = useState(0);
  const [prepLeft, setPrepLeft] = useState(PREP);
  const [notes, setNotes] = useState("");
  const speech = useSpeech();
  const card = cards[round % cards.length]!;

  useEffect(() => {
    if (screen !== "prep") return;
    const id = setInterval(() => {
      setPrepLeft((t) => {
        if (t <= 1) {
          clearInterval(id);
          setScreen("speak");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [screen]);

  useEffect(() => {
    if (speech.isRecording && speech.durationSec >= CAP) speech.stop();
  }, [speech.isRecording, speech.durationSec, speech]);

  // The clip closing *is* the receipt — derived, not a fourth screen state.
  const finished = screen === "speak" && speech.status === "stopped";

  useEffect(() => {
    if (!finished) return;
    const hits = bulletCoverage(speech.transcript, card.bullets);
    if (hits.every((h) => h.covered) && speech.durationSec >= TARGET[0]) playCorrect();
    else playWrong();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sound once per clip, not per transcript edit
  }, [finished]);

  const again = () => {
    speech.reset();
    setNotes("");
    setPrepLeft(PREP);
    setRound((r) => r + 1);
    setScreen("prep");
  };

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("prep")} />;

  if (finished) {
    const hits = bulletCoverage(speech.transcript, card.bullets);
    const covered = hits.filter((h) => h.covered).length;
    const words = wordCount(speech.transcript);
    const wpm = wordsPerMinute(speech.transcript, speech.durationSec);
    const inWindow = speech.durationSec >= TARGET[0];
    return (
      <Receipt
        kind={kind}
        // Bullets reached out of bullets on the card. Forty words is the
        // floor for a two-minute long turn; under it nothing was delivered.
        record={{
          score: { correct: covered, outOf: hits.length, unit: "bullets" },
          durationSeconds: speech.durationSec,
          worked: words >= 40,
        }}
        title={covered === hits.length && inWindow ? "Every bullet, full time" : covered < hits.length ? `${hits.length - covered} bullet${hits.length - covered === 1 ? "" : "s"} missed` : "All bullets, but short"}
        note={
          covered < hits.length
            ? `You did not reach “${hits.find((h) => !h.covered)?.bullet}”. Thirty seconds a bullet; the last one is where the marks are.`
            : !inWindow
              ? `You stopped at ${formatClock(speech.durationSec)}. The examiner stops you at two minutes — use them.`
              : "That is the shape. Next card, add a feeling or a comparison to the last bullet."
        }
        stats={
          <>
            <Stat label="Bullets" value={`${covered}/${hits.length}`} tone={covered === hits.length ? "good" : "bad"} />
            <Stat label="Length" value={formatClock(speech.durationSec)} tone={inWindow ? "good" : "warn"} hint="aim 1:30–2:00" />
            <Stat label="Pace" value={words < 20 ? "—" : `${wpm} wpm`} hint={paceLabel(wpm, words)} />
          </>
        }
        onAgain={again}
      >
        <ul className="space-y-2">
          {hits.map((h) => (
            <li key={h.bullet} className={cn("flex items-start gap-3 rounded-xl border px-3.5 py-2.5", h.covered ? "border-primary/30 bg-primary/[0.05]" : "border-coral/30 bg-coral/[0.05]")}>
              <span className={cn("mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white", h.covered ? "bg-primary" : "bg-coral")}>
                {h.covered ? <Check size={12} weight="bold" /> : <X size={12} weight="bold" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{h.bullet}</p>
                <p className="text-xs text-muted">
                  {h.covered ? `heard: ${h.matched.slice(0, 3).join(", ")}` : `looked for: ${h.keywords.slice(0, 5).join(", ")}…`}
                </p>
              </div>
            </li>
          ))}
        </ul>
        {/* Replaces a bare `<audio controls>`. The player is inside the map so
            that pressing play moves a head across the picture and clicking the
            picture plays from there — the reader hears the silence they are
            being shown, which is the whole difference between a chart and
            evidence. TARGET[0] is the slot the drill asked for, so the verdict
            can tell "ran out at ninety seconds" apart from "talked throughout". */}
        {speech.audioBlob && (
          <FluencyMap blob={speech.audioBlob} transcript={speech.transcript} targetSeconds={TARGET[0]} />
        )}
        <TranscriptBox value={speech.transcript} onChange={speech.setTranscript} supported={speech.supported} />
      </Receipt>
    );
  }

  const prepping = screen === "prep";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto grid max-w-3xl gap-4 md:grid-cols-[1.2fr_1fr]">
          <div className="rounded-2xl border border-border bg-[#fffdf7] px-5 py-5 shadow-sm" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
            <p className="text-[17px] font-bold leading-snug">{card.topic}</p>
            <p className="mt-3 text-sm text-foreground/80">You should say:</p>
            <ul className="mt-1 space-y-1 text-[15px]">
              {card.bullets.map((b) => (
                <li key={b.text} className="pl-4 before:mr-2 before:content-['–']">
                  {b.text}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Your notes</p>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={7}
              placeholder="Key words only. One line per bullet."
              className="w-full resize-none rounded-xl border border-border bg-background px-3.5 py-2.5 text-[15px] leading-relaxed outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>
        {!prepping && (
          <div className="mx-auto mt-8 max-w-xl">
            <RecordControl recording={speech.isRecording} seconds={speech.durationSec} cap={CAP} target={TARGET} onStart={() => void speech.start()} onStop={speech.stop} />
            {speech.error && <p className="mt-3 text-center text-sm text-coral">{speech.error}</p>}
          </div>
        )}
      </div>
      {prepping ? (
        <Band
          tone="plain"
          title={`Preparation · ${formatClock(prepLeft)}`}
          body="Write one word for each bullet. Recording starts when the minute ends, or when you are ready."
          action={
            <button type="button" className={ACTION} onClick={() => setScreen("speak")}>
              {"I'm ready"} <ArrowRight size={16} weight="bold" />
            </button>
          }
        />
      ) : (
        <Band
          tone="plain"
          body={speech.isRecording ? "Speak until the clock reaches the green zone. Stop when you have finished." : "Press the microphone and begin: “I'd like to talk about…”"}
          action={
            !speech.isRecording ? (
              <button type="button" className={GHOST} onClick={again}>
                Different card
              </button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
