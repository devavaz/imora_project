"use client";

import { CaretDown } from "@phosphor-icons/react";
import type { CourseUnit } from "@/lib/english-course/types";
import ActivityCard from "./activity-card";

export default function UnitPipeline({
  unit,
  doneActivities,
  onOpen,
}: {
  unit: CourseUnit;
  doneActivities: Set<string>;
  onOpen: (slug: string) => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-[28rem] px-6 py-8 max-md:px-4">
        {/* Unit header */}
        <div className="mb-8 text-center">
          <span className="text-[40px]">{unit.glyph}</span>
          <h2 className="mt-3 text-[1.5rem] font-bold tracking-tight text-foreground">
            {unit.title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{unit.rule}</p>
        </div>

        {/* Activity pipeline */}
        <div className="space-y-0">
          {unit.activities.map((activity, i) => {
            const isDone = doneActivities.has(activity.slug);
            const prevDone = i === 0 || doneActivities.has(unit.activities[i - 1].slug);
            const isLocked = i > 0 && !prevDone;

            return (
              <div key={activity.slug}>
                <ActivityCard
                  kind={activity.kind}
                  title={activity.title}
                  step={activity.stepNumber}
                  done={isDone}
                  locked={isLocked}
                  onOpen={() => onOpen(activity.slug)}
                />
                {/* Connector arrow */}
                {i < unit.activities.length - 1 && (
                  <div className="flex justify-center py-2">
                    <CaretDown size={14} weight="bold" className="text-border" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
