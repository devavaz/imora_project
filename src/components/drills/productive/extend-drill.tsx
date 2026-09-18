"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check } from "@phosphor-icons/react";

import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { findMarkers, formatClock, wordCount } from "@/lib/speaking/stats";
import { playCorrect, playWrong } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { FluencyMap } from "./fluency-map";
import { RecordControl, TranscriptBox } from "./recorder";
import { ACTION, Band, Brief, Dots, Prompt, Receipt, Stage, Stat } from "./shell";
import { useSpeech } from "./use-speech";

const CAP = 45;
const MIN = 25;

/**
 * Extend it: a Part 3 question and its one-line answer. The reader starts
 * from the seed and has to add the reason, the example and the contrast.
 * The check is the four marker families in the transcript and a floor on
 * length — development is the criterion, and development has a shape.
 */
export default function ExtendDrill({
  kind,
  items,
}: {
  kind: ProductiveKind;
  items: { id: string; question: string; seed: string }[];
}) {
  const [screen, setScreen] = useState<"brief" | "play" | "done">("brief");
  const [i, setI] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const speech = useSpeech();
  const item = items[i % items.length]!;

  useEffect(() => {
    if (speech.isRecording && speech.durationSec >= CAP) speech.stop();
  }, [speech.isRecording, speech.durationSec, speech]);

  const markers = findMarkers(speech.transcript);
  const hit = markers.filter((m) => m.hit).length;
  const long = speech.durationSec >= MIN;
  const words = wordCount(speech.transcript);
  const score = hit + (long ? 1 : 0);

  const next = () => {
    if (score >= 4) playCorrect();
    else playWrong();
    const s = [...scores, score];
    setScores(s);
    speech.reset();
    if (s.length >= 3) setScreen("done");
    else setI((n) => n + 1);
  };

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("play")} />;

  if (screen === "done") {
    const total = scores.reduce((a, b) => a + b, 0);
    return (
      <Receipt
        kind={kind}
        // Markers hit across the three answers, out of the fifteen on offer.
        record={{ score: { correct: total, outOf: scores.length * 5, unit: "markers" }, worked: total > 0 }}
        title={total >= 13 ? "Fully developed" : total >= 9 ? "Developing" : "Still one-line answers"}
        note={total >= 13 ? "Opinion, reason, example, contrast every time. That is a Part 3 answer at 7." : "The example is the one most people skip. Make it personal: “when I…”."}
        stats={<Stat label="Out of 15" value={total} tone={total >= 13 ? "good" : total >= 9 ? "warn" : "bad"} />}
        onAgain={() => {
          setScores([]);
          setI((n) => n + 1);
          setScreen("play");
        }}
      />
    );
  }

  const reviewing = speech.status === "stopped";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Stage head={<Dots total={3} done={scores.length} />}>
        <div className="w-full space-y-3">
          <Prompt>{item.question}</Prompt>
          {/* The seed on one line rather than in a labelled box of its own.
              It is a first sentence, not a section — and no trailing ellipsis,
              because every seed is already punctuated ("I think cities are
              better." came out as "better.…"). */}
          <p className="text-center text-[15px] italic text-muted">
            Start from “{item.seed}”
          </p>
        </div>

        <ul className="flex w-full flex-wrap justify-center gap-2">
          {markers.map((m) => (
            <li key={m.label} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold capitalize transition-colors", m.hit ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted")}>
              {m.hit && <Check size={12} weight="bold" />}
              {m.label}
              {m.hit && <span className="font-normal normal-case text-primary/70">“{m.hit}”</span>}
            </li>
          ))}
        </ul>

        {!reviewing ? (
          <RecordControl recording={speech.isRecording} seconds={speech.durationSec} cap={CAP} target={[MIN, CAP]} onStart={() => void speech.start()} onStop={speech.stop} />
        ) : (
          <div className="w-full space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Moves" value={`${hit}/4`} tone={hit === 4 ? "good" : hit >= 2 ? "plain" : "warn"} />
              <Stat label="Length" value={formatClock(speech.durationSec)} tone={long ? "good" : "warn"} hint={`aim ${MIN}s+`} />
              <Stat label="Words" value={words} />
            </div>
            {/* Compact, because the row above already reports length and
                words. What the map adds here is the shape: four markers
                delivered in one flow is a Part 3 answer, and the same four
                delivered in six stuttering fragments with two-second gaps
                is not — and the marker chips cannot tell those apart. */}
            {speech.audioBlob && (
              <FluencyMap blob={speech.audioBlob} transcript={speech.transcript} targetSeconds={MIN} compact />
            )}
            <TranscriptBox value={speech.transcript} onChange={speech.setTranscript} supported={speech.supported} />
          </div>
        )}
        {speech.error && <p className="text-sm text-coral">{speech.error}</p>}
      </Stage>
      {reviewing && (
        <Band
          tone={score >= 4 ? "right" : "wrong"}
          title={score >= 4 ? "Developed" : `Missing: ${markers.filter((m) => !m.hit).map((m) => m.label).join(", ") || "length"}`}
          body={score >= 4 ? "Four moves in under a minute. That is what “extends answers” means on the band descriptors." : "Opinion, then “because”, then “for example”, then “but”."}
          action={
            <button type="button" className={ACTION} onClick={next}>
              {scores.length + 1 >= 3 ? "Finish" : "Next"} <ArrowRight size={16} weight="bold" />
            </button>
          }
        />
      )}
    </div>
  );
}
