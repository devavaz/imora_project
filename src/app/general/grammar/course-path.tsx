"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import "./grammar.css";
import type { CourseUnit, CourseChapter } from "@/lib/english-course/types";
import RoadmapRail from "./roadmap-rail";
import UnitPipeline from "./unit-pipeline";
import FlashcardsActivity from "@/components/english-course/flashcards-activity";
import ComprehensionActivity from "@/components/english-course/comprehension-activity";
import DictationActivity from "@/components/english-course/dictation-activity";
import PronunciationActivity from "@/components/english-course/pronunciation-activity";
import { createDoneStore } from "@/lib/lessons/local-done";
import { Path } from "@phosphor-icons/react";

const localStore = createDoneStore("imora:english:course:v1");

function activityKey(unitId: string, slug: string) {
  return `${unitId}:${slug}`;
}

export default function CoursePath({
  units,
  chapters,
}: {
  units: CourseUnit[];
  chapters: Record<string, CourseChapter>;
}) {
  const stored = useSyncExternalStore(
    localStore.subscribe,
    localStore.getSnapshot,
    localStore.getServerSnapshot,
  );

  const [override, setOverride] = useState<number | null>(null);
  const [activeActivity, setActiveActivity] = useState<string | null>(null);

  const doneSet = useMemo(() => new Set(stored), [stored]);

  const unitDone = useCallback(
    (unit: CourseUnit) =>
      unit.activities.every((a) => doneSet.has(activityKey(unit.id, a.slug))),
    [doneSet],
  );

  const unitDoneIds = useMemo(
    () => new Set(units.filter(unitDone).map((u) => u.id)),
    [units, unitDone],
  );

  const firstOpen = units.findIndex((u) => !unitDone(u));
  const currentIndex = firstOpen === -1 ? units.length - 1 : firstOpen;
  const selected = Math.min(override ?? currentIndex, units.length - 1);
  const unit = units[selected];

  const doneActivities = useMemo(
    () =>
      new Set(
        unit.activities
          .filter((a) => doneSet.has(activityKey(unit.id, a.slug)))
          .map((a) => a.slug),
      ),
    [unit, doneSet],
  );

  const select = useCallback((index: number) => {
    setOverride(index);
    setActiveActivity(null);
  }, []);

  const openActivity = useCallback((slug: string) => {
    setActiveActivity(slug);
  }, []);

  const closeActivity = useCallback(() => {
    setActiveActivity(null);
  }, []);

  const completeActivity = useCallback(
    (slug: string) => {
      localStore.markDone(activityKey(unit.id, slug));
      setActiveActivity(null);
    },
    [unit.id],
  );

  const activity = activeActivity
    ? unit.activities.find((a) => a.slug === activeActivity)
    : null;

  const renderActivity = () => {
    if (!activity) return null;

    switch (activity.items.kind) {
      case "flashcards":
        return (
          <FlashcardsActivity
            cards={activity.items.cards}
            onBack={closeActivity}
            onDone={() => completeActivity(activity.slug)}
          />
        );
      case "comprehension":
        return (
          <ComprehensionActivity
            data={activity.items.data}
            onBack={closeActivity}
            onDone={() => completeActivity(activity.slug)}
          />
        );
      case "dictation":
        return (
          <DictationActivity
            sentences={activity.items.sentences}
            onBack={closeActivity}
            onDone={() => completeActivity(activity.slug)}
          />
        );
      case "pronunciation":
        return (
          <PronunciationActivity
            words={activity.items.words}
            onBack={closeActivity}
            onDone={() => completeActivity(activity.slug)}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="pane grid h-full min-h-0 flex-1 overflow-hidden min-[1120px]:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-h-0 min-w-0">
        {activeActivity && activity ? (
          renderActivity()
        ) : unit ? (
          <UnitPipeline
            key={unit.id}
            unit={unit}
            doneActivities={doneActivities}
            onOpen={openActivity}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <span className="mx-auto grid h-12 w-12 rotate-45 place-items-center rounded-[14px] bg-primary/10 text-primary">
                <Path size={20} weight="duotone" className="-rotate-45" />
              </span>
              <p className="mt-4 text-sm text-muted">Choose a lesson to begin.</p>
            </div>
          </div>
        )}
      </div>

      <RoadmapRail
        title="The Road"
        lessons={units}
        chapters={chapters}
        doneIds={unitDoneIds}
        currentIndex={currentIndex}
        selectedIndex={selected}
        onSelect={select}
        onStart={() => select(currentIndex)}
      />
    </div>
  );
}
