"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

import "@/components/roadmap/roadmap.css";
import RoadmapRail from "@/components/roadmap/roadmap-rail";
import UnitView from "@/components/roadmap/unit-view";

// One step renders at a time (and none on the free preview), so each step's
// tree — the shadowing drill, the think step's practice deck — loads when opened.
const DictationStep = dynamic(() => import("@/components/roadmap/steps/dictation-step"));
const FlashcardsStep = dynamic(() => import("@/components/roadmap/steps/flashcards-step"));
const PronunciationStep = dynamic(() => import("@/components/roadmap/steps/pronunciation-step"));
const ShadowingStep = dynamic(() => import("@/components/roadmap/steps/shadowing-step"));
const ThinkStep = dynamic(() => import("@/components/roadmap/steps/think-step"));
import type { StepResult } from "@/components/roadmap/steps/types";
import { XP_PER_LESSON } from "@/lib/curriculum-core";
import { createDoneStore } from "@/lib/lessons/local-done";
import { useLessonXp } from "@/lib/lessons/progress-client";
import {
  ROADMAP_STEPS,
  roadmapStepKey,
  type RoadmapAudio,
  type RoadmapRoad,
  type RoadmapStepSlug,
  type RoadmapUnit,
} from "@/lib/roadmap/types";

/**
 * Finished steps, on this device.
 *
 * The account's completion map (`useLessonXp`) is the record and pays the XP;
 * this is what keeps the road honest for a reader who is not signed in, and
 * what ticks a card the instant it is finished rather than a request later.
 * A step is done if either says so.
 */
const localDone = createDoneStore("imora:roadmap:v1");

/**
 * The best score on each finished step, on this device — what a done card
 * prints. Device-local on purpose: the account records *that* a step was
 * done (and pays for it once); the score is for the reader, and a retake that
 * beats it should update it without a server round trip.
 */
const resultsStore = (() => {
  const KEY = "imora:roadmap:results:v1";
  const EMPTY: Readonly<Record<string, StepResult>> = Object.freeze({});
  const listeners = new Set<() => void>();
  let raw: string | null | undefined;
  let value: Readonly<Record<string, StepResult>> = EMPTY;
  const get = () => {
    let next: string | null = null;
    try {
      next = localStorage.getItem(KEY);
    } catch {
      return value;
    }
    if (next !== raw) {
      raw = next;
      try {
        value = next ? (JSON.parse(next) as Record<string, StepResult>) : EMPTY;
      } catch {
        value = EMPTY;
      }
    }
    return value;
  };
  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get,
    server: () => EMPTY,
    /** Keep the better of the stored score and this one. */
    record(key: string, result: StepResult) {
      const prev = get();
      // A retake keeps the better score: the card is a record of what the
      // reader can do, and a tired second run should not erase it.
      if (prev[key] && prev[key].score > result.score) return;
      value = { ...prev, [key]: result };
      try {
        raw = JSON.stringify(value);
        localStorage.setItem(KEY, raw);
      } catch {
        /* private mode — this visit still shows it */
      }
      for (const fn of listeners) fn();
    },
  };
})();

export default function RoadmapBoard({
  road,
  units,
  open,
}: {
  road: RoadmapRoad;
  /** Every live unit on the road, with its audio when rendered. */
  units: Record<string, { unit: RoadmapUnit; audio: RoadmapAudio | null }>;
  /** A step to open on arrival — a study-plan row's link. */
  open: { unit: string; step: RoadmapStepSlug } | null;
}) {
  const stored = useSyncExternalStore(localDone.subscribe, localDone.getSnapshot, localDone.getServerSnapshot);
  const { progress, complete } = useLessonXp();
  const results = useSyncExternalStore(resultsStore.subscribe, resultsStore.get, resultsStore.server);

  const isDone = useCallback((key: string) => progress[key] === true || stored.includes(key), [progress, stored]);

  const stepsDone = useCallback(
    (unitId: string) => new Set(ROADMAP_STEPS.filter((s) => isDone(roadmapStepKey(unitId, s.slug))).map((s) => s.slug)),
    [isDone],
  );

  const nodes = road.nodes;
  const doneIds = useMemo(
    () => new Set(nodes.filter((n) => n.live && stepsDone(n.id).size === ROADMAP_STEPS.length).map((n) => n.id)),
    [nodes, stepsDone],
  );

  // The reader is up to the first live unit they have not finished; past the
  // last one, the last one.
  const liveIdx = nodes.map((n, i) => (n.live ? i : -1)).filter((i) => i >= 0);
  const currentIndex = liveIdx.find((i) => !doneIds.has(nodes[i].id)) ?? liveIdx.at(-1) ?? 0;

  const [override, setOverride] = useState<number | null>(() => {
    const i = open ? nodes.findIndex((n) => n.id === open.unit) : -1;
    return i >= 0 ? i : null;
  });
  const [step, setStep] = useState<RoadmapStepSlug | null>(open?.step ?? null);
  const selected = override ?? currentIndex;
  const node = nodes[selected];
  const entry = node ? units[node.id] : undefined;

  const select = useCallback((i: number) => {
    setOverride(i);
    setStep(null);
  }, []);

  const finishStep = useCallback(
    (unitId: string, slug: RoadmapStepSlug, result: StepResult) => {
      const key = roadmapStepKey(unitId, slug);
      localDone.markDone(key);
      resultsStore.record(key, result);
      const title = ROADMAP_STEPS.find((s) => s.slug === slug)?.title ?? "Step";
      complete(
        { kind: "roadmap", key, ids: { unitId, step: slug }, xp: XP_PER_LESSON },
        { label: title },
      );
    },
    [complete],
  );

  const back = useCallback(() => setStep(null), []);

  const renderStep = () => {
    if (!entry || !step) return null;
    const { unit, audio } = entry;
    const onComplete = (r: StepResult) => finishStep(unit.id, step, r);
    const props = { unit, onComplete, onBack: back };
    switch (step) {
      case "flashcards":
        return <FlashcardsStep {...props} audio={audio} />;
      case "pronunciation":
        return <PronunciationStep {...props} audio={audio} />;
      case "dictation":
        return <DictationStep {...props} audio={audio} />;
      case "think":
        return <ThinkStep {...props} />;
      case "shadowing":
        return <ShadowingStep {...props} audio={audio} />;
    }
  };

  const unitResults = entry
    ? Object.fromEntries(
        ROADMAP_STEPS.flatMap((s) => {
          const r = results[roadmapStepKey(entry.unit.id, s.slug)];
          return r ? [[s.slug, r]] : [];
        }),
      )
    : {};

  return (
    <div className="pane grid h-full min-h-0 flex-1 overflow-hidden min-[1120px]:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-h-0 min-w-0">
        {entry && step ? (
          <div key={`${entry.unit.id}-${step}`} className="h-full">
            {renderStep()}
          </div>
        ) : entry ? (
          <UnitView
            key={entry.unit.id}
            unit={entry.unit}
            done={stepsDone(entry.unit.id)}
            results={unitResults}
            onOpen={setStep}
          />
        ) : node ? (
          <div className="flex h-full items-center justify-center px-6">
            <div className="max-w-xs text-center">
              <p className="text-lg font-bold">{node.title}</p>
              <p className="mt-1 text-sm font-semibold text-muted">Coming soon</p>
            </div>
          </div>
        ) : null}
      </div>

      <RoadmapRail
        title={road.title}
        lessons={nodes}
        chapters={road.chapters}
        doneIds={doneIds}
        currentIndex={currentIndex}
        selectedIndex={selected}
        onSelect={select}
        onStart={() => select(currentIndex)}
        extraLocked={(i) => !nodes[i]?.live}
      />
    </div>
  );
}
