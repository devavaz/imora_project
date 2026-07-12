"use client";

import { useState } from "react";
import { Headphones } from "lucide-react";
import {
  QuestionRenderer,
  scoreGroup,
  type AnswerValue,
} from "@/app/tests/(exam)/reading/reading-questions";
import type { QuestionGroup } from "@/data/cambridge/types";

/**
 * LOCAL-ONLY BBC 6 Minute English test runner (personal study use).
 * Plays the local /bbc-6min/*.mp3 directly (NOT through the gated Cambridge
 * audio route) and grades with the shared QuestionRenderer/scoreGroup. This
 * page is gitignored — BBC content must never ship.
 */

export type BbcEpisode = {
  id: string;
  title: string;
  audioUrl: string;
  transcript: string;
  credit: string;
  drill: {
    listening: { context: string };
    group: QuestionGroup;
    answers: Record<number, AnswerValue>;
  };
};

const noop = () => {};

export function BbcRunner({ episodes }: { episodes: BbcEpisode[] }) {
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, Record<number, AnswerValue>>>({});
  const [submitted, setSubmitted] = useState<Set<number>>(new Set());
  const [showTranscript, setShowTranscript] = useState(false);

  const ep = episodes[idx];
  const cur = answers[idx] ?? {};
  const isSubmitted = submitted.has(idx);

  if (!ep || !ep.drill || !ep.drill.group) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-sm text-muted-foreground p-8">
        No episodes or invalid episode data format.
      </div>
    );
  }

  const total = ep.drill.group.range[1] - ep.drill.group.range[0] + 1;
  const score = isSubmitted ? scoreGroup(ep.drill.group, cur, ep.drill.answers) : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* top bar */}
      <header className="border-b border-border/45 px-5 md:px-8 py-3 flex items-center justify-between gap-3 flex-wrap bg-card/40">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Headphones className="h-4 w-4 text-brand-primary" />
          BBC 6 Minute English
          <span className="text-[11px] font-normal text-amber-600">· local test only</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {episodes.map((e, i) => (
            <button
              key={e.id}
              onClick={() => { setIdx(i); setShowTranscript(false); }}
              className={`text-xs font-medium px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                i === idx ? "bg-brand-primary text-white" : "bg-secondary/40 text-muted-foreground hover:text-foreground"
              }`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </header>

      <div className="max-w-5xl mx-auto p-5 md:p-8 grid md:grid-cols-2 gap-8">
        {/* left: audio + transcript */}
        <div>
          <h1 className="font-serif text-xl md:text-2xl font-bold tracking-tight leading-snug">{ep.title}</h1>
          <p className="text-xs text-muted-foreground mt-1">{ep.drill.listening.context}</p>
          <audio key={ep.audioUrl} controls preload="none" className="w-full mt-4" src={ep.audioUrl}>
            Your browser does not support the audio element.
          </audio>
          <p className="mt-2 text-[11px] text-muted-foreground/70">{ep.credit}</p>

          {isSubmitted && (
            <div className="mt-5 border-t border-border/30 pt-4">
              <button
                onClick={() => setShowTranscript((v) => !v)}
                className="text-xs font-semibold text-brand-primary hover:underline cursor-pointer"
              >
                {showTranscript ? "Hide transcript" : "Show transcript"}
              </button>
              {showTranscript && (
                <p className="mt-3 whitespace-pre-wrap text-[13px] leading-relaxed text-foreground/90">
                  {ep.transcript}
                </p>
              )}
            </div>
          )}
        </div>

        {/* right: questions */}
        <div>
          <QuestionRenderer
            key={idx}
            group={ep.drill.group}
            answers={cur}
            onAnswer={(q, v) => setAnswers((p) => ({ ...p, [idx]: { ...(p[idx] ?? {}), [q]: v } }))}
            markedQuestions={{}}
            onToggleMark={noop}
            activeQuestion={ep.drill.group.range[0]}
            setActiveQuestion={noop}
            registerQuestionRef={noop}
            submitted={isSubmitted}
            correctAnswers={ep.drill.answers}
          />

          <div className="mt-6 flex items-center gap-3">
            {!isSubmitted ? (
              <button
                onClick={() => setSubmitted((p) => new Set(p).add(idx))}
                className="rounded-xl bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-wine transition-colors cursor-pointer"
              >
                Submit
              </button>
            ) : (
              <span className="text-sm font-semibold">
                Score: <span className="font-mono">{score}/{total}</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
