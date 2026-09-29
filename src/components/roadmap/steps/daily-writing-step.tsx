"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import TaskTypePlayer from "@/components/drills/productive/task-player";
import { EmbeddedRun } from "@/components/drills/productive/shell";
import type { TaskTypeContent } from "@/data/drills/productive/session";
import type { TaskType } from "@/data/drills/productive/task-types";
import { cn } from "@/lib/utils";
import StepShell from "../step-shell";
import type { StepResult } from "./types";

/**
 * The daily Challenge's Writing step: the day's question type, run as it runs
 * on its own drill page.
 *
 * Odd days a Task 1 chart, even days a Task 2 essay (`lib/roadmap/daily-writing.ts`).
 * The reel deals the topic inside the Challenge; the moment a topic starts,
 * the same element takes the whole screen — restyled, not moved, so nothing
 * in the run remounts — and the rounds follow one another there: the
 * questions, then the overview (Task 1) or judging a weak answer and writing
 * the introduction (Task 2, `short`). The run's receipt ticks the card and
 * offers the way back (`EmbeddedRun`).
 */
export default function DailyWritingStep({
  day,
  onComplete,
  onBack,
}: {
  day: number;
  onComplete: (result: StepResult) => void;
  onBack: () => void;
}) {
  const [data, setData] = useState<{ type: TaskType; content: TaskTypeContent } | null>(null);
  const [failed, setFailed] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  /** The receipt reports on mount; the card is ticked once however often that runs. */
  const reported = useRef(false);
  const complete = useRef(onComplete);
  useEffect(() => {
    complete.current = onComplete;
  });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/roadmap/daily-writing?day=${day}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { type: TaskType; content: TaskTypeContent }) => !cancelled && setData(d))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [day]);

  const run = useMemo(
    () => ({
      leave: onBack,
      start: () => setFullScreen(true),
      finished: () => {
        if (reported.current) return;
        reported.current = true;
        complete.current({ score: 1, label: data ? `Task ${data.type.task} · ${data.type.label}` : "Writing" });
      },
      backLabel: "Back to today",
    }),
    [onBack, data],
  );

  if (!data) {
    return (
      <StepShell slug="dictation" title="Writing" current={0} total={0} onBack={onBack}>
        <div className="flex flex-1 items-center justify-center px-6 text-sm font-medium text-muted">
          {failed ? "Could not load today's writing. Try again in a moment." : "Loading…"}
        </div>
      </StepShell>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col",
        fullScreen ? "fixed inset-0 z-[90] bg-background p-0 sm:p-3" : "h-full min-h-0",
      )}
    >
      <EmbeddedRun.Provider value={run}>
        <TaskTypePlayer type={data.type} content={data.content} short />
      </EmbeddedRun.Provider>
    </div>
  );
}
