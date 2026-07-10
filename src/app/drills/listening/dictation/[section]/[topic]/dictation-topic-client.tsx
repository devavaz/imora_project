"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

const R2_PUBLIC = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "").replace(/\/+$/, "");
function resolveAudioUrl(path: string) {
  if (!path || /^https?:\/\//i.test(path)) return path;
  if (R2_PUBLIC) return `${R2_PUBLIC}/${path.replace(/^\/+/, "")}`;
  return path;
}
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { drillRemark } from "@/lib/drill-remark";

interface Sentence {
  id: number;
  text: string;
  answers: string[];
}

interface Topic {
  id: number;
  title: string;
  audioFile: string;
  sentences: Sentence[];
}

interface Props {
  topic: Topic;
  sectionId: number;
  totalTopics: number;
  prevId: number | null;
  nextId: number | null;
}

type SentenceState = {
  inputs: string[];
  checked: boolean;
  correct: boolean[] | null;
};

function splitByBlanks(text: string): string[] {
  return text.split("[BLANK]");
}

function normalise(s: string) {
  return s.trim().toLowerCase().replace(/[^a-z0-9\s]/g, "");
}

export function DictationTopicClient({ topic, sectionId, totalTopics, prevId, nextId }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);

  const initialState: SentenceState[] = topic.sentences.map((s) => ({
    inputs: s.answers.map(() => ""),
    checked: false,
    correct: null,
  }));
  const [states, setStates] = useState<SentenceState[]>(initialState);
  const [allChecked, setAllChecked] = useState(false);
  const [revealed, setRevealed] = useState<boolean[]>(topic.sentences.map(() => false));

  // Per-topic state resets via the `key` prop on this component (the page
  // keys it by section + topic id), so no reset effect is needed here.

  // Audio events
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrentTime(audio.currentTime);
    const onDuration = () => setDuration(audio.duration);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => setPlaying(false);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onDuration);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onDuration);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
    };
  }, []);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) audio.pause();
    else audio.play();
  }, [playing]);

  const seek = useCallback((delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + delta));
  }, []);

  const formatTime = (s: number) => {
    if (!isFinite(s)) return "0:00";
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const updateInput = (sentIdx: number, blankIdx: number, value: string) => {
    setStates((prev) => {
      const next = [...prev];
      next[sentIdx] = {
        ...next[sentIdx],
        inputs: next[sentIdx].inputs.map((v, i) => (i === blankIdx ? value : v)),
        checked: false,
        correct: null,
      };
      return next;
    });
  };

  const checkAll = () => {
    setStates((prev) =>
      prev.map((state, si) => {
        const sentence = topic.sentences[si];
        const correct = state.inputs.map((inp, bi) => {
          const ans = sentence.answers[bi];
          if (!ans) return null as unknown as boolean;
          return normalise(inp) === normalise(ans);
        });
        return { ...state, checked: true, correct };
      })
    );
    setAllChecked(true);
  };

  const reset = () => {
    setStates(topic.sentences.map((s) => ({
      inputs: s.answers.map(() => ""),
      checked: false,
      correct: null,
    })));
    setAllChecked(false);
    setRevealed(topic.sentences.map(() => false));
  };

  const revealSentence = (si: number) => {
    setRevealed((prev) => prev.map((v, i) => (i === si ? true : v)));
  };

  const correctCount = allChecked
    ? states.reduce((acc, state, si) => {
        const sentence = topic.sentences[si];
        return acc + state.inputs.filter((inp, bi) => {
          const ans = sentence.answers[bi];
          return ans && normalise(inp) === normalise(ans);
        }).length;
      }, 0)
    : 0;

  const totalBlanks = topic.sentences.reduce((acc, s) => acc + s.answers.length, 0);
  const remark = allChecked ? drillRemark(correctCount, totalBlanks) : null;

  return (
    <div className="flex-1 p-6 md:p-8 overflow-y-auto max-w-3xl mx-auto w-full space-y-6">
      {/* Back + nav */}
      <div className="flex items-center justify-between">
        <Link
          href={`/drills/listening/dictation/${sectionId}`}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Topics
        </Link>
        <div className="flex items-center gap-1.5">
          {prevId && (
            <Link
              href={`/drills/listening/dictation/${sectionId}/${prevId}`}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-secondary/40 transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {prevId}
            </Link>
          )}
          <span className="text-xs text-muted-foreground/50 font-mono px-1">
            {topic.id} / {totalTopics}
          </span>
          {nextId && (
            <Link
              href={`/drills/listening/dictation/${sectionId}/${nextId}`}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-secondary/40 transition-colors"
            >
              {nextId}
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Title */}
      <div>
        <p className="text-xsmall uppercase tracking-widest font-semibold text-brand-primary/80 mb-0.5">
          Topic {topic.id}
        </p>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {topic.title}
        </h1>
      </div>

      {/* Audio player */}
      <div className="bg-card border border-border/60 rounded-xl p-4 space-y-3">
        <audio ref={audioRef} src={resolveAudioUrl(topic.audioFile)} preload="metadata" />
        <div className="flex items-center gap-3">
          <button
            onClick={() => seek(-10)}
            className="h-8 w-8 rounded-lg border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary/40 transition-colors shrink-0"
            title="Back 10s"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={togglePlay}
            className="h-9 w-9 rounded-lg bg-brand-primary text-white flex items-center justify-center hover:opacity-90 transition-opacity shrink-0"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
          <button
            onClick={() => seek(10)}
            className="h-8 w-8 rounded-lg border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary/40 transition-colors shrink-0"
            title="Forward 10s"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <div className="flex-1 space-y-1">
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={(e) => {
                const audio = audioRef.current;
                if (audio) audio.currentTime = Number(e.target.value);
              }}
              className="w-full h-1.5 accent-brand-primary cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-muted-foreground/55">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Volume2 className="h-3.5 w-3.5 text-muted-foreground/60" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (audioRef.current) audioRef.current.volume = v;
              }}
              className="w-16 h-1.5 accent-brand-primary cursor-pointer"
            />
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground/50 leading-relaxed">
          Audio for this topic only (~2.5 min). Listen, type the missing word(s), then check your answers.
        </p>
      </div>

      {/* Sentences */}
      <div className="space-y-4">
        {topic.sentences.map((sentence, si) => {
          const parts = splitByBlanks(sentence.text);
          const state = states[si];
          const isRevealed = revealed[si];

          return (
            <div
              key={sentence.id}
              className={cn(
                "border rounded-xl p-4 space-y-2 transition-colors",
                state.checked && state.correct
                  ? state.correct.every(Boolean)
                    ? "border-green-500/30 bg-green-500/5"
                    : "border-amber-500/30 bg-amber-500/5"
                  : "border-border/60 bg-card",
              )}
            >
              <div className="flex items-start gap-2">
                <span className="text-[10px] font-mono font-bold text-muted-foreground/50 mt-1 shrink-0 w-5">
                  {sentence.id}.
                </span>
                <div className="flex-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-2 text-sm text-foreground leading-relaxed">
                  {parts.map((part, pi) => (
                    <span key={pi} className="inline-flex items-baseline gap-x-1.5 flex-wrap">
                      {part && <span>{part}</span>}
                      {pi < parts.length - 1 && (
                        <span className="inline-flex flex-col items-start gap-0.5">
                          <input
                            type="text"
                            value={state.inputs[pi] ?? ""}
                            onChange={(e) => updateInput(si, pi, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") checkAll();
                            }}
                            className={cn(
                              "border-b-2 bg-transparent outline-none text-sm font-medium px-1 py-0.5 min-w-[80px] max-w-[180px] w-[calc(max(80px,8ch))] transition-colors",
                              state.checked && state.correct
                                ? state.correct[pi]
                                  ? "border-green-500 text-green-700 dark:text-green-400"
                                  : "border-red-500 text-red-700 dark:text-red-400"
                                : "border-muted-foreground/30 focus:border-brand-primary text-foreground",
                            )}
                            placeholder="..."
                            style={{ width: `${Math.max(80, (state.inputs[pi]?.length ?? 0) * 9 + 40)}px` }}
                            spellCheck={false}
                            autoComplete="off"
                            autoCorrect="off"
                          />
                          {/* Answer reveal */}
                          {state.checked && state.correct && !state.correct[pi] && (
                            <span className="text-[10px] text-muted-foreground/70">
                              {isRevealed
                                ? sentence.answers[pi]
                                  ? <span className="text-green-600 dark:text-green-400 font-medium">{sentence.answers[pi]}</span>
                                  : <span className="italic text-muted-foreground/50">see answer key</span>
                                : null}
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
                {state.checked && state.correct && (
                  <div className="shrink-0 mt-0.5">
                    {state.correct.every(Boolean) ? (
                      <Check className="h-4 w-4 text-green-500" />
                    ) : (
                      <button
                        onClick={() => revealSentence(si)}
                        className="text-muted-foreground/50 hover:text-foreground transition-colors"
                        title="Reveal answer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          onClick={checkAll}
          className="inline-flex items-center gap-1.5 bg-brand-primary text-white text-sm font-semibold px-4 py-2 rounded-lg hover:opacity-90 transition-opacity"
        >
          <Check className="h-4 w-4" />
          Check Answers
        </button>
        <button
          onClick={reset}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground border border-border/60 px-4 py-2 rounded-lg hover:bg-secondary/30 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reset
        </button>

        {allChecked && (
          <span className="text-xs font-mono text-muted-foreground/70 ml-auto">
            {correctCount} / {totalBlanks} correct
          </span>
        )}
      </div>

      {/* Completion remark */}
      {remark && (
        <div className="rounded-xl border border-brand-primary/20 bg-brand-primary/5 p-4 flex items-center gap-4">
          <div className="flex flex-col items-center justify-center w-16 h-16 rounded-lg bg-card border border-border/60 shrink-0">
            <span className="text-lg font-bold font-mono text-brand-primary leading-none">
              {remark.accuracy}%
            </span>
            <span className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">
              {correctCount}/{totalBlanks}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{remark.title}</p>
            <p className="text-xs text-muted-foreground leading-relaxed">{remark.message}</p>
          </div>
        </div>
      )}

      {/* Next topic */}
      {nextId && (
        <div className="pt-2 border-t border-border/40">
          <Link
            href={`/drills/listening/dictation/${sectionId}/${nextId}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-primary hover:opacity-80 transition-opacity"
          >
            Next: Topic {nextId}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </div>
  );
}
