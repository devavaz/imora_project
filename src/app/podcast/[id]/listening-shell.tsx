"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ListChecks,
  TextAlignLeft,
  FileText,
  Keyboard,
  Table,
} from "@phosphor-icons/react";

import type { ListenEpisode } from "@/data/bbc/meta";
import { buildPracticeQuestions } from "@/data/bbc/transcript";
import type { QuestionType } from "@/data/bbc/transcript";
import { findPromoSentences, lessonStart, promoSkips, type TimedTranscript } from "@/data/bbc/timings";
import type { PodcastTableExercise } from "@/data/bbc/table-exercise";

import { TranscriptView } from "./transcript-view";
import { SyncedTranscript } from "./synced-transcript";
import { ClozePractice } from "./cloze-practice";
import { TablePractice } from "./table-practice";
import { DictationPractice } from "@/components/listening/dictation-practice";
import { PodcastPlayer } from "./audio-player";

type Tab = "transcript" | "table" | "practice" | "dictation" | "listen";

const QTYPES: QuestionType[] = ["gap_fill", "multiple_choice", "true_false"];

function episodeQuestionType(id: string): QuestionType {
  const hash = id.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return QTYPES[hash % QTYPES.length];
}

export function ListeningShell({
  episode,
  timings,
  table,
}: {
  episode: ListenEpisode;
  timings: TimedTranscript | null;
  table?: PodcastTableExercise;
}) {
  const hasTimings = !!timings && timings.segments.some((s) => s.words.length > 0);
  // Practice and Vocabulary are both built from the episode's vocab list;
  // shows synced without one (Easy English, Vocabulary) skip both tabs.
  const hasVocab = episode.vocab.length > 0;
  // The table is the exam-style task the episode was written for, so it opens
  // first (and leads the tab row) whenever the episode has one.
  const [tab, setTab] = useState<Tab>(
    table ? "table" : hasTimings || !hasVocab ? "transcript" : "practice",
  );
  const [showTranscript, setShowTranscript] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
    void audio.play().catch(() => {});
  }, []);

  const introEnd = useMemo(() => (timings ? lessonStart(timings) : 0), [timings]);
  const promos = useMemo(() => (timings ? findPromoSentences(timings) : []), [timings]);
  const skips = useMemo(() => (timings ? promoSkips(timings, promos) : []), [timings, promos]);
  // Play straight over a plug the transcript hides, and the jingle after it —
  // when playback runs into one, not when a student scrubs into it on purpose.
  const lastTimeRef = useRef(0);
  useEffect(() => {
    const audio = audioRef.current;
    const prev = lastTimeRef.current;
    lastTimeRef.current = currentTime;
    if (!audio || audio.paused) return;
    const skip = skips.find((r) => prev < r.start + 0.5 && currentTime >= r.start && currentTime < r.end - 0.3);
    if (skip) audio.currentTime = skip.end;
  }, [currentTime, skips]);

  const qtype = episodeQuestionType(episode.id);
  const cloze = useMemo(() => buildPracticeQuestions(episode, qtype), [episode, qtype]);

  return (
    <div className="space-y-4">
      {/* The page header already prints the summary; most feeds send the same line as the hook. */}
      {episode.hook && episode.hook !== episode.summary && (
        <p className="text-xs leading-relaxed text-muted-foreground">{episode.hook}</p>
      )}

      {/* The BBC's download line, hello-and-plug and jingle are not part of the
          lesson: the player starts its clock at the conversation and never goes back. */}
      <PodcastPlayer audioRef={audioRef} src={episode.audioUrl} onTimeUpdate={setCurrentTime} startAt={introEnd} />

      {/* One card for all practice: the tabs are its header, the tab is its body. */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div
          role="tablist"
          aria-label="Practice"
          className="flex gap-1 overflow-x-auto border-b border-border bg-secondary/30 px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {table && (
            <TabButton active={tab === "table"} onClick={() => setTab("table")} icon={<Table className="h-4 w-4" />}>
              Table Completion
            </TabButton>
          )}
          <TabButton active={tab === "transcript"} onClick={() => setTab("transcript")} icon={<FileText className="h-4 w-4" />}>
            Transcript
          </TabButton>
          {hasVocab && (
            <TabButton active={tab === "practice"} onClick={() => setTab("practice")} icon={<ListChecks className="h-4 w-4" />}>
              Practice
            </TabButton>
          )}
          {hasTimings && (
            <TabButton active={tab === "dictation"} onClick={() => setTab("dictation")} icon={<Keyboard className="h-4 w-4" />}>
              Dictation
            </TabButton>
          )}
          {hasVocab && (
            <TabButton active={tab === "listen"} onClick={() => setTab("listen")} icon={<TextAlignLeft className="h-4 w-4" />}>
              Vocabulary
            </TabButton>
          )}
        </div>

        <div role="tabpanel" className="p-4 sm:p-5">
          {tab === "transcript" && (
            <div className="space-y-3">
              {hasTimings && (
                <p className="text-[11px] text-muted-foreground/80">Tap any word to jump there in the audio.</p>
              )}
              {hasTimings && timings ? (
                <SyncedTranscript
                  timings={timings}
                  vocab={episode.vocab}
                  currentTime={currentTime}
                  onSeek={seek}
                  startAt={introEnd}
                  hide={promos}
                />
              ) : (
                <TranscriptView transcript={episode.transcript} vocab={episode.vocab} />
              )}
            </div>
          )}

          {tab === "table" && table && (
            <TablePractice exercise={table} timings={timings} onSeek={seek} />
          )}

          {tab === "practice" && (
            <div className="space-y-5">
              <ClozePractice items={cloze} episodeId={episode.id} />
              <div className="border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setShowTranscript((s) => !s)}
                  className="text-xs font-semibold text-brand-primary hover:underline"
                >
                  {showTranscript ? "Hide transcript" : "Show transcript"}
                </button>
                {showTranscript && (
                  <div className="mt-3">
                    <TranscriptView transcript={episode.transcript} vocab={episode.vocab} />
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "dictation" && hasTimings && timings && (
            <DictationPractice
              timings={timings}
              episodeId={episode.id}
              audioRef={audioRef}
              skipBefore={introEnd}
              skipRanges={promos}
              setSize={10}
              vocab={episode.vocab}
            />
          )}

          {tab === "listen" && (
            <dl className="-my-2.5 divide-y divide-border">
              {episode.vocab.map((v) => (
                <div key={v.word} className="py-2.5">
                  <dt className="text-sm font-semibold text-foreground">{v.word}</dt>
                  <dd className="text-xs leading-relaxed text-muted-foreground">{v.definition}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>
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
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`relative inline-flex shrink-0 items-center gap-1.5 px-3 py-3 text-xs font-semibold transition-colors after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors ${
        active
          ? "text-foreground after:bg-brand-primary"
          : "text-muted-foreground after:bg-transparent hover:text-foreground"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
