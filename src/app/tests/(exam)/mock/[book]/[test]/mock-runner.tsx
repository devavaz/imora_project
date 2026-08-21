"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Headphones,
  BookOpen,
  PenLine,
  Mic,
  ArrowRight,
  CheckCircle2,
  X,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTestsHubHref } from "@/lib/tests-hub";
import { markTestDone } from "@/lib/completed-tests";
import type { CambridgeTest } from "@/data/cambridge/types";
import {
  MOCK_STAGES,
  MOCK_STAGE_META,
  overallBand,
  type MockHooks,
  type MockSkill,
  type MockStage,
  type MockStageResult,
} from "@/lib/mock-exam";

import { ListeningExam } from "../../../listening/listening-exam";
import { ReadingExam } from "../../../reading/reading-exam";
import { WritingExam } from "../../../writing/writing-exam";
import { SpeakingExam } from "../../../speaking/speaking-exam";

const SKILL_ICON: Record<MockSkill, LucideIcon> = {
  Listening: Headphones,
  Reading: BookOpen,
  Writing: PenLine,
  Speaking: Mic,
};

type Phase = "intro" | "stage" | "interstitial" | "summary";

const INTERSTITIAL_SECONDS = 45;

export function MockRunner({ test }: { test: CambridgeTest }) {
  const router = useRouter();
  const hubHref = useTestsHubHref();

  const [phase, setPhase] = useState<Phase>("intro");
  const [stageIndex, setStageIndex] = useState(0);
  const [results, setResults] = useState<MockStageResult[]>([]);
  const [confirmQuit, setConfirmQuit] = useState(false);

  const stage: MockStage = MOCK_STAGES[stageIndex];
  const isLastStage = stageIndex >= MOCK_STAGES.length - 1;

  const bookLabel = test.bookId
    .replace("-", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const handleComplete = useCallback(
    (result: MockStageResult) => {
      setResults((prev) => [...prev, result]);
      if (isLastStage) {
        markTestDone(`mock:${test.bookId}/test-${test.testNumber}:full`);
        setPhase("summary");
      } else {
        setPhase("interstitial");
      }
    },
    [isLastStage, test.bookId, test.testNumber],
  );

  const advanceToNextStage = useCallback(() => {
    setStageIndex((i) => i + 1);
    setPhase("stage");
  }, []);

  const mock: MockHooks = {
    index: stageIndex,
    total: MOCK_STAGES.length,
    onComplete: handleComplete,
    onQuit: () => setConfirmQuit(true),
  };

  return (
    <>
      {phase === "intro" && (
        <IntroScreen
          bookLabel={bookLabel}
          testNumber={test.testNumber}
          onStart={() => setPhase("stage")}
          onQuit={() => router.push(hubHref)}
        />
      )}

      {phase === "stage" && (
        <>
          {stage === "listening" && <ListeningExam test={test} mock={mock} />}
          {stage === "reading" && <ReadingExam test={test} mock={mock} />}
          {stage === "writing" && <WritingExam test={test} mock={mock} />}
          {stage === "speaking" && <SpeakingExam mock={mock} />}
        </>
      )}

      {phase === "interstitial" && (
        <Interstitial
          finished={MOCK_STAGES[stageIndex]}
          next={MOCK_STAGES[stageIndex + 1]}
          onContinue={advanceToNextStage}
        />
      )}

      {phase === "summary" && (
        <SummaryScreen
          bookLabel={bookLabel}
          testNumber={test.testNumber}
          results={results}
          onExit={() => router.push(hubHref)}
        />
      )}

      {confirmQuit && (
        <QuitConfirm
          onCancel={() => setConfirmQuit(false)}
          onQuit={() => router.push(hubHref)}
        />
      )}
    </>
  );
}

/* ---------------------------------------------------------------- Intro */

function IntroScreen({
  bookLabel,
  testNumber,
  onStart,
  onQuit,
}: {
  bookLabel: string;
  testNumber: number;
  onStart: () => void;
  onQuit: () => void;
}) {
  return (
    <CenterPanel>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
        Full Mock · Exam simulation
      </p>
      <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
        {bookLabel} · Test {testNumber}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">
        You&apos;ll sit all four sections in the real IELTS order. Each section is
        timed — when a section&apos;s clock runs out it submits automatically and
        moves on. There is no going back between sections.
      </p>

      <ol className="mt-6 space-y-2.5">
        {MOCK_STAGES.map((s, i) => {
          const meta = MOCK_STAGE_META[s];
          const Icon = SKILL_ICON[meta.skill];
          return (
            <li
              key={s}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 ring-1 ring-slate-200">
                <Icon className="h-4 w-4" />
              </span>
              <span className="flex-1 text-sm font-semibold text-slate-900">
                {i + 1}. {meta.label}
              </span>
              <span className="font-mono text-xs text-slate-500">
                ~{meta.minutes} min
              </span>
            </li>
          );
        })}
      </ol>

      <Button
        onClick={onStart}
        className="mt-7 h-12 w-full gap-2 rounded-xl bg-brand-primary text-sm font-bold text-white hover:bg-brand-wine"
      >
        Begin full mock
        <ArrowRight className="h-4 w-4" />
      </Button>
      <button
        type="button"
        onClick={onQuit}
        className="mt-2 h-10 w-full rounded-xl text-sm font-semibold text-slate-500 hover:bg-slate-50 hover:text-slate-800"
      >
        Not now
      </button>
    </CenterPanel>
  );
}

/* -------------------------------------------------------- Interstitial */

function Interstitial({
  finished,
  next,
  onContinue,
}: {
  finished: MockStage;
  next: MockStage;
  onContinue: () => void;
}) {
  const [left, setLeft] = useState(INTERSTITIAL_SECONDS);
  const finishedMeta = MOCK_STAGE_META[finished];
  const nextMeta = MOCK_STAGE_META[next];
  const NextIcon = SKILL_ICON[nextMeta.skill];

  useEffect(() => {
    if (left <= 0) {
      onContinue();
      return;
    }
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [left, onContinue]);

  return (
    <CenterPanel>
      <div className="flex items-center gap-2 text-emerald-600">
        <CheckCircle2 className="h-5 w-5" />
        <span className="text-sm font-semibold">{finishedMeta.label} complete</span>
      </div>

      <div className="mt-6 flex flex-col items-center text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-primary/10 text-brand-primary ring-1 ring-brand-primary/20">
          <NextIcon className="h-6 w-6" />
        </span>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
          Next section
        </p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          {nextMeta.label}
        </h2>
        <p className="mt-1 text-sm text-slate-500">~{nextMeta.minutes} minutes</p>
      </div>

      <p className="mt-5 text-sm text-slate-500">
        Stretch, water, then the next paper. Skip whenever you&apos;re ready.
      </p>
      <Button
        onClick={onContinue}
        className="mt-8 h-12 w-full rounded-xl bg-brand-primary text-sm font-bold text-white hover:bg-brand-wine"
      >
        Start now
      </Button>
      <p className="mt-2 text-center text-xs text-slate-400">
        Starting automatically in {left}s…
      </p>
    </CenterPanel>
  );
}

/* ------------------------------------------------------------- Summary */

function SummaryScreen({
  bookLabel,
  testNumber,
  results,
  onExit,
}: {
  bookLabel: string;
  testNumber: number;
  results: MockStageResult[];
  onExit: () => void;
}) {
  const overall = overallBand(results);
  const bySkill = new Map(results.map((r) => [r.skill, r]));

  return (
    <CenterPanel wide>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
        Full mock complete
      </p>
      <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
        {bookLabel} · Test {testNumber}
      </h1>

      <div className="mt-6 rounded-2xl bg-brand-primary px-6 py-6 text-center text-white shadow-sm shadow-brand-primary/20">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
          Overall band
        </p>
        <p className="mt-1 font-mono text-5xl font-bold tracking-tight">
          {overall !== null ? overall.toFixed(1) : "—"}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {MOCK_STAGES.map((s) => {
          const meta = MOCK_STAGE_META[s];
          const r = bySkill.get(meta.skill);
          const Icon = SKILL_ICON[meta.skill];
          return (
            <div
              key={s}
              className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4 text-center"
            >
              <Icon className="mx-auto h-4 w-4 text-slate-500" />
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {meta.label}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                {r && r.band !== null ? r.band.toFixed(1) : "—"}
              </p>
              {r && typeof r.raw === "number" && typeof r.total === "number" && (
                <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                  {r.raw}/{r.total}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <Button
        onClick={onExit}
        className="mt-7 h-12 w-full rounded-xl bg-brand-primary text-sm font-bold text-white hover:bg-brand-wine"
      >
        Back to tests
      </Button>
    </CenterPanel>
  );
}

/* -------------------------------------------------------- Quit confirm */

function QuitConfirm({
  onCancel,
  onQuit,
}: {
  onCancel: () => void;
  onQuit: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onCancel} />
      <div className="relative w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_24px_80px_rgba(0,0,0,0.18)]">
        <button
          type="button"
          onClick={onCancel}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
        <h3 className="text-base font-semibold tracking-tight text-slate-900">
          Quit the full mock?
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
          Your progress in this run won&apos;t be saved. You can restart the mock
          any time from the Tests hub.
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 flex-1 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Keep going
          </button>
          <button
            type="button"
            onClick={onQuit}
            className="h-11 flex-1 rounded-xl bg-rose-600 text-sm font-bold text-white hover:bg-rose-700"
          >
            Quit mock
          </button>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------- Shared shell */

function CenterPanel({
  children,
  wide,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-white px-4 py-10 font-sans text-slate-900">
      <div className={cn("w-full", wide ? "max-w-xl" : "max-w-md")}>{children}</div>
    </div>
  );
}
