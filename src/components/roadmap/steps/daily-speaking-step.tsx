"use client";

import { useState } from "react";

import ExaminerRoom from "@/components/drills/productive/examiner-room";
import { findKind } from "@/data/drills/productive/kinds";
import type { DailySpeaking } from "@/lib/roadmap/daily-speaking";
import { formatClock } from "@/lib/speaking/stats";
import { useDayData } from "../day-data";
import StepShell, { StepDone } from "../step-shell";
import type { StepResult } from "./types";

const ROOM = findKind("speaking", "examiner-room")!;

/**
 * The daily Challenge's Speaking step: the Speaking room, one topic a day.
 *
 * The room that used to be its own page (`/examiner-room`, now a redirect
 * here). The day's turn comes from `GET /api/roadmap/daily-speaking`
 * (`lib/roadmap/daily-speaking.ts`), fetched on open like the other steps:
 * the model answers are Pro content, and this step used to import the whole
 * corpus into its chunk. A run is that one topic (`oneTopic`), and once it
 * starts the room takes the whole screen (`immersive`) — no rail, no road —
 * like a real video call. The examiner asks, the reader reads and shadows a
 * model answer, then answers in their own words on camera and watches it
 * back. Nothing is graded and nothing leaves the device.
 */
export default function DailySpeakingStep({
  day,
  onComplete,
  onBack,
}: {
  day: number;
  onComplete: (result: StepResult) => void;
  onBack: () => void;
}) {
  const { data, failed } = useDayData<DailySpeaking>("speaking", day);
  const [done, setDone] = useState<{ answers: number; shadows: number; seconds: number } | null>(null);

  if (!data) {
    return (
      <StepShell slug="shadowing" title="Speaking room" current={0} total={0} onBack={onBack}>
        <div className="flex flex-1 items-center justify-center px-6 text-sm font-medium text-muted">
          {failed ? "Could not load today's speaking. Try again in a moment." : "Loading…"}
        </div>
      </StepShell>
    );
  }

  return (
    <StepShell slug="shadowing" title="Speaking room" current={done ? 1 : 0} total={0} onBack={onBack}>
      {done ? (
        <StepDone
          title={done.answers ? "Answered, out loud" : "Room closed"}
          stats={[
            { label: "Shadowed", value: String(done.shadows) },
            { label: "Speaking", value: formatClock(done.seconds) },
          ]}
          onContinue={onBack}
          continueLabel="Back to today"
        />
      ) : (
        <ExaminerRoom
          kind={ROOM}
          turns={data.turns}
          examinerClips={data.examinerClips}
          oneTopic
          immersive
          onLeave={onBack}
          onFinish={(stats) => {
            setDone(stats);
            onComplete({
              score: stats.answers > 0 ? 1 : 0,
              label: `${formatClock(stats.seconds)} speaking`,
            });
          }}
        />
      )}
    </StepShell>
  );
}
