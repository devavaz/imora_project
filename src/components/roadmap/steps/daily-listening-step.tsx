"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";

import { CdQuestions } from "@/app/tests/(exam)/cd-questions";
import { resolveCambridgeAsset } from "@/data/cambridge/assets";
import type { TimedSegment } from "@/data/bbc/timings";
import { markDrillDone } from "@/lib/completed-drills";
import type { AnswerValue, Drill } from "@/lib/drills-wire";
import { answerVariants } from "@/lib/listening/answer-locate";
import { postJsonWithRetry, readJson } from "@/lib/net/retry-post";
import { isAnswerCorrect } from "@/lib/scoring";
import { Dictation, PlayOrb, RecordingPlayer, useClipPlayer } from "../listening-ui";
import StepShell, { StepDone } from "../step-shell";
import type { StepResult } from "./types";

type Clip = { from: number; to: number; text: string; term: string };

type DayListening = {
  day: number;
  drillId: string;
  typeLabel: string;
  audioUrl: string;
  sentences: TimedSegment[];
  clips: Record<string, Clip>;
};

type Round = "answer" | "replay" | "dictation" | "done";

/** In order; the shell's bar shows how far through them the reader is. */
const ROUNDS: readonly Exclude<Round, "done">[] = ["answer", "replay", "dictation"];

/**
 * The daily Challenge's Listening step: one page, three rounds in a row.
 *
 * Built the way the writing drills run (`task-player.tsx`): the material stays
 * put and the activities follow one another with no menu in between.
 *
 * 1. Answer — the day's drill, its questions drawn on the page by the exam's
 *    own renderer (`CdQuestions`) under a player the reader controls. This is
 *    practice, not the exam: they may pause and go back. Marked by
 *    `/api/drills/submit`, so the key never reaches the page before Check.
 * 2. Hear it again — one card per missed question: the seconds that carried
 *    its answer, and that line with the answer picked out. Skipped when there
 *    is nothing to replay: all right, or a letter-key drill (multiple choice,
 *    maps, matching) whose answers name no words to find.
 * 3. Dictation — lines of the same recording, typed back and marked word by
 *    word. The player, the orb and the dictation screen are `../listening-ui`.
 *
 * One `<audio>` serves all three, so the recording is fetched once.
 */
export default function DailyListeningStep({
  day,
  onComplete,
  onBack,
}: {
  day: number;
  onComplete: (result: StepResult) => void;
  onBack: () => void;
}) {
  const [plan, setPlan] = useState<DayListening | null>(null);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const p = await fetch(`/api/roadmap/daily-listening?day=${day}`);
      if (!p.ok) throw new Error(String(p.status));
      const raw = (await p.json()) as DayListening;
      // A copy cached by the browser before a regeneration may lack newer
      // fields; the lesson still runs, it just has nothing to replay.
      const planBody: DayListening = { ...raw, clips: raw.clips ?? {} };
      const d = await fetch(`/api/drills/item?id=${encodeURIComponent(planBody.drillId)}`);
      if (!d.ok) throw new Error(String(d.status));
      const { drill: drillBody } = (await d.json()) as { drill: Drill };
      if (!cancelled) {
        setPlan(planBody);
        setDrill(drillBody);
      }
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [day]);

  if (!plan || !drill) {
    return (
      <StepShell slug="dictation" title="Listening" current={0} total={0} onBack={onBack}>
        <div className="flex flex-1 items-center justify-center px-6 text-sm font-medium text-muted">
          {failed ? "Could not load today's listening. Try again in a moment." : "Loading…"}
        </div>
      </StepShell>
    );
  }
  return <Lesson plan={plan} drill={drill} onComplete={onComplete} onBack={onBack} />;
}

function Lesson({
  plan,
  drill,
  onComplete,
  onBack,
}: {
  plan: DayListening;
  drill: Drill;
  onComplete: (result: StepResult) => void;
  onBack: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [round, setRound] = useState<Round>("answer");
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [key, setKey] = useState<Record<number, AnswerValue> | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [active, setActive] = useState(drill.group.range[0]);
  const [replayAt, setReplayAt] = useState(0);
  const [dictation, setDictation] = useState<number | null>(null);

  const numbers = useMemo(() => {
    const [lo, hi] = drill.group.range;
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  }, [drill.group.range]);
  const correct = key ? numbers.filter((q) => isAnswerCorrect(answers[q], key[q])).length : 0;
  /** Missed questions whose answer we can replay, in order. */
  const missed = key ? numbers.filter((q) => !isAnswerCorrect(answers[q], key[q]) && plan.clips[String(q)]) : [];

  const clip = useClipPlayer(audioRef);

  const check = async () => {
    setChecking(true);
    setCheckError(null);
    try {
      const res = await postJsonWithRetry("/api/drills/submit", { drillId: drill.id, answers }, { attempts: 3 });
      const data = res ? await readJson<{ correctAnswers?: Record<string, AnswerValue>; error?: string }>(res) : null;
      if (!res?.ok || !data?.correctAnswers) throw new Error(data?.error ?? "Could not check your answers");
      const map: Record<number, AnswerValue> = {};
      for (const [k, v] of Object.entries(data.correctAnswers)) map[Number(k)] = v;
      audioRef.current?.pause();
      setKey(map);
      markDrillDone(drill.id);
    } catch (e) {
      setCheckError(e instanceof Error ? e.message : "Could not check your answers");
    } finally {
      setChecking(false);
    }
  };

  const next = () => {
    audioRef.current?.pause();
    if (round === "answer") setRound(missed.length ? "replay" : "dictation");
    else if (round === "replay") {
      if (replayAt + 1 < missed.length) setReplayAt(replayAt + 1);
      else setRound("dictation");
    }
  };

  const roundIndex = round === "done" ? ROUNDS.length : ROUNDS.indexOf(round);
  const mapImageUrl = drill.listening?.mapImageUrl
    ? resolveCambridgeAsset(drill.listening.mapImageUrl)
    : drill.group.imageUrl
      ? resolveCambridgeAsset(drill.group.imageUrl)
      : undefined;

  return (
    <StepShell slug="dictation" title="Listening" current={roundIndex} total={ROUNDS.length} onBack={onBack}>
      <audio ref={audioRef} src={plan.audioUrl} preload="auto" className="hidden" />

      {round === "done" ? (
        <StepDone
          title="Listening done"
          stats={[
            { label: "Questions", value: `${correct}/${numbers.length}` },
            { label: "Dictation", value: `${Math.round((dictation ?? 0) * 100)}%` },
          ]}
          onContinue={onBack}
          continueLabel="Back to today"
        />
      ) : (
        <div className={`mx-auto flex w-full flex-1 flex-col px-4 pb-10 sm:px-6 ${round === "answer" ? "max-w-4xl" : "max-w-2xl"}`}>

          {round === "answer" && (
            <>
              <div className="sticky top-0 z-10 bg-white pb-3 pt-1">
                <RecordingPlayer audioRef={audioRef} seed={plan.drillId} />
              </div>
              <div>
                <div className="pt-2 text-[16px] leading-[22px]">
                  <CdQuestions
                    group={drill.group}
                    answers={answers}
                    onAnswer={(q, v) => !key && setAnswers((a) => ({ ...a, [q]: v }))}
                    markedQuestions={NO_MARKS}
                    onToggleMark={noop}
                    activeQuestion={active}
                    setActiveQuestion={setActive}
                    registerQuestionRef={noop}
                    submitted={!!key}
                    correctAnswers={key ?? NO_KEY}
                    mapImageUrl={mapImageUrl}
                    module="listening"
                  />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3">
                {key ? (
                  <>
                    <p className="flex-1 text-[15px] font-semibold tabular-nums">
                      {correct} of {numbers.length} correct
                    </p>
                    <button type="button" onClick={next} className="btn-solid inline-flex items-center gap-1.5 px-5 text-sm font-bold">
                      Continue <ArrowRight size={14} weight="bold" />
                    </button>
                  </>
                ) : (
                  <>
                    <p className="flex-1 text-[13px] text-coral">{checkError}</p>
                    <button
                      type="button"
                      onClick={check}
                      disabled={checking}
                      className="btn-solid inline-flex items-center gap-1.5 px-5 text-sm font-bold disabled:opacity-60"
                    >
                      {checking ? "Checking…" : "Check answers"}
                    </button>
                  </>
                )}
              </div>
            </>
          )}

          {round === "replay" && key && missed[replayAt] !== undefined && (
            <ReplayCard
              key={missed[replayAt]}
              question={missed[replayAt]}
              yours={answers[missed[replayAt]]}
              answer={key[missed[replayAt]]}
              clip={plan.clips[String(missed[replayAt])]}
              onPlay={clip.play}
              sounding={clip.sounding}
              onNext={next}
              last={replayAt + 1 === missed.length}
            />
          )}

          {round === "dictation" && (
            <Dictation
              sentences={plan.sentences}
              audioRef={audioRef}
              sessionId={`challenge-${plan.drillId}`}
              onComplete={(accuracy) => {
                setDictation(accuracy);
                setRound("done");
                onComplete({
                  score: correct / numbers.length,
                  label: `${correct}/${numbers.length} · ${Math.round(accuracy * 100)}% dictation`,
                });
              }}
            />
          )}
        </div>
      )}
    </StepShell>
  );
}

const NO_MARKS: Record<number, boolean> = {};
const NO_KEY: Record<number, AnswerValue> = {};
const noop = () => {};

function ReplayCard({
  question,
  yours,
  answer,
  clip,
  onPlay,
  sounding,
  onNext,
  last,
}: {
  question: number;
  yours: AnswerValue | undefined;
  answer: AnswerValue;
  clip: Clip;
  onPlay: (from: number, to: number) => void;
  sounding: boolean;
  onNext: () => void;
  last: boolean;
}) {
  // Play once on arrival: the card is about the sound, so it should not wait for a tap.
  useEffect(() => {
    onPlay(clip.from, clip.to);
  }, [clip, onPlay]);

  const given = Array.isArray(yours) ? yours.join(", ") : (yours ?? "").trim();
  const at = clip.text.toLowerCase().indexOf(clip.term.toLowerCase());

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-6">
      <div className="flex flex-col items-center text-center">
        <p className="text-[13px] font-semibold text-muted">Question {question}</p>
        <p className="mt-3 flex items-baseline gap-3">
          {given && <span className="text-[15px] text-coral line-through decoration-coral/60">{given}</span>}
          <span className="text-[30px] font-bold leading-none tracking-tight">{answerVariants(answer)[0]}</span>
        </p>
        <div className="mt-9">
          <PlayOrb onClick={() => onPlay(clip.from, clip.to)} sounding={sounding} label="Hear it again" />
        </div>
        <p className="mt-9 text-[20px] leading-[1.6] text-foreground/80">
          {at >= 0 ? (
            <>
              {clip.text.slice(0, at)}
              <span className="font-semibold text-foreground underline decoration-foreground decoration-2 underline-offset-[6px]">
                {clip.text.slice(at, at + clip.term.length)}
              </span>
              {clip.text.slice(at + clip.term.length)}
            </>
          ) : (
            clip.text
          )}
        </p>
      </div>
      <div className="mt-12 flex justify-end">
        <button type="button" onClick={onNext} className="btn-solid inline-flex items-center gap-1.5 px-7 text-sm font-bold">
          {last ? "Dictation" : "Next"} <ArrowRight size={14} weight="bold" />
        </button>
      </div>
    </div>
  );
}
