"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { ListChecks, Text, FileText, Keyboard } from "lucide-react";

import type { ListenEpisode } from "@/data/bbc/meta";
import { buildPracticeQuestions } from "@/data/bbc/transcript";
import type { QuestionType } from "@/data/bbc/transcript";
import type { TimedTranscript } from "@/data/bbc/timings";

import { TranscriptView } from "./transcript-view";
import { SyncedTranscript } from "./synced-transcript";
import { ClozePractice } from "./cloze-practice";
import { DictationPractice } from "./dictation-practice";

type Tab = "transcript" | "practice" | "dictation" | "listen";

const QTYPES: QuestionType[] = ["gap_fill", "multiple_choice", "true_false"];

function episodeQuestionType(id: string): QuestionType {
  const hash = id.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return QTYPES[hash % QTYPES.length];
}

export function ListeningShell({
  episode,
  timings,
}: {
  episode: ListenEpisode;
  timings: TimedTranscript | null;
}) {
  const hasTimings = !!timings && timings.segments.some((s) => s.words.length > 0);
  const [tab, setTab] = useState<Tab>(hasTimings ? "transcript" : "practice");
  const [showTranscript, setShowTranscript] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
    void audio.play().catch(() => {});
  }, []);

  const qtype = episodeQuestionType(episode.id);
  const cloze = useMemo(() => buildPracticeQuestions(episode, qtype), [episode, qtype]);

  return (
    <div className="space-y-5">
      {/* Sticky player */}
      <div className="sticky top-0 z-10 -mx-1 rounded-xl border border-border bg-card/95 backdrop-blur p-4 space-y-2 shadow-sm">
        <p className="text-xs text-muted-foreground">{episode.hook}</p>
        <audio
          ref={audioRef}
          controls
          preload="metadata"
          src={episode.audioUrl}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          className="w-full"
        >
          Your browser does not support audio playback.
        </audio>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg border border-border bg-secondary/70 p-1 w-fit">
        <TabButton active={tab === "transcript"} onClick={() => setTab("transcript")} icon={<FileText className="h-3.5 w-3.5" />}>
          Transcript
        </TabButton>
        <TabButton active={tab === "practice"} onClick={() => setTab("practice")} icon={<ListChecks className="h-3.5 w-3.5" />}>
          Practice
        </TabButton>
        {hasTimings && (
          <TabButton active={tab === "dictation"} onClick={() => setTab("dictation")} icon={<Keyboard className="h-3.5 w-3.5" />}>
            Dictation
          </TabButton>
        )}
        <TabButton active={tab === "listen"} onClick={() => setTab("listen")} icon={<Text className="h-3.5 w-3.5" />}>
          Vocabulary
        </TabButton>
      </div>

      {tab === "practice" && (
        <div className="space-y-6">
          <section className="space-y-3">
            <ClozePractice items={cloze} episodeId={episode.id} />
          </section>

          {/* Transcript toggle */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Transcript</h2>
              <button
                type="button"
                onClick={() => setShowTranscript((s) => !s)}
                className="text-xs font-semibold text-brand-primary hover:underline"
              >
                {showTranscript ? "Hide" : "Show"}
              </button>
            </div>
            {showTranscript && (
              <div className="rounded-xl border border-border bg-card p-4">
                <TranscriptView transcript={episode.transcript} vocab={episode.vocab} />
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "dictation" && hasTimings && timings && (
        <div className="space-y-6">
          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Dictation</h2>
            <DictationPractice timings={timings} episodeId={episode.id} audioRef={audioRef} />
          </section>
        </div>
      )}

      {tab === "listen" && (
        <div className="space-y-6">
          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Vocabulary</h2>
            <dl className="rounded-xl border border-border bg-card divide-y divide-border">
              {episode.vocab.map((v) => (
                <div key={v.word} className="px-4 py-2.5">
                  <dt className="text-sm font-semibold text-foreground">{v.word}</dt>
                  <dd className="text-xs text-muted-foreground leading-relaxed">{v.definition}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}

      {tab === "transcript" && (
        <div className="space-y-6">
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Transcript</h2>
              {hasTimings && (
                <span className="hidden sm:inline text-[11px] text-muted-foreground/70">
                  Tap any word to jump there
                </span>
              )}
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              {hasTimings && timings ? (
                <SyncedTranscript
                  timings={timings}
                  vocab={episode.vocab}
                  currentTime={currentTime}
                  onSeek={seek}
                />
              ) : (
                <TranscriptView transcript={episode.transcript} vocab={episode.vocab} />
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function TabButton({
  active, onClick, icon, children,
}: {
  active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
        active
          ? "bg-card text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
