"use client";

import { useMemo, useRef } from "react";
import { ArrowRight } from "@phosphor-icons/react";

import { DictationPractice } from "@/components/listening/dictation-practice";
import type { TimedTranscript } from "@/data/bbc/timings";
import type { RoadmapAudio } from "@/lib/roadmap/types";
import StepShell from "../step-shell";
import type { StepProps } from "./types";

/**
 * Dictation: the podcast dictation, over a talk written for this unit.
 *
 * The talk is an IELTS Listening Section 2 in miniature — one speaker, a name
 * to spell, a number, a month — and it uses the unit's words in the sentences
 * they belong in, so the reader hears the words they just met at speaking
 * speed. One rendered clip, cut into sentences by its measured word times; the
 * grader forgives case and punctuation and treats "12" and "twelve" alike,
 * exactly as it does for an episode.
 */
export default function DictationStep({
  unit,
  audio,
  onComplete,
  onBack,
}: StepProps & { audio: RoadmapAudio | null }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timings = useMemo<TimedTranscript | null>(
    () =>
      audio
        ? { id: `roadmap-${unit.id}`, model: "whisper", matchRate: 1, segments: audio.dictation.segments }
        : null,
    [audio, unit.id],
  );

  return (
    <StepShell slug="dictation" title="Listen & Write" current={0} total={0} onBack={onBack}>
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-8">
        {timings && audio ? (
          <>
            <audio ref={audioRef} src={audio.dictation.url} preload="auto" className="hidden" />
            <DictationPractice
              timings={timings}
              episodeId={`roadmap-${unit.id}`}
              audioRef={audioRef}
              bare
              onComplete={(accuracy) =>
                onComplete({ score: accuracy, label: `${Math.round(accuracy * 100)}% accuracy` })
              }
              doneAction={
                <button type="button" onClick={onBack} className="btn-solid inline-flex items-center gap-1.5 px-5 text-sm font-bold">
                  Back to the road <ArrowRight size={14} weight="bold" />
                </button>
              }
            />
          </>
        ) : (
          <p className="text-center text-sm text-muted">The audio for this talk is not ready yet.</p>
        )}
      </div>
    </StepShell>
  );
}
