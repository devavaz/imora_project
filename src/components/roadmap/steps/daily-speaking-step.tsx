"use client";

import { useState } from "react";

import ExaminerRoom from "@/components/drills/productive/examiner-room";
import { ROOM_TURNS } from "@/data/drills/productive/examiner-room";
import { findKind } from "@/data/drills/productive/kinds";
import { formatClock } from "@/lib/speaking/stats";
import StepShell, { StepDone } from "../step-shell";
import type { StepResult } from "./types";

const ROOM = findKind("speaking", "examiner-room")!;

/**
 * The daily Challenge's Speaking step: the Speaking room, one topic a day.
 *
 * The room that used to be its own page (`/examiner-room`, now a redirect
 * here). The reel still deals the topic — the spin is the fun of opening it —
 * but a run is that one topic (`oneTopic`), and once it starts the room takes
 * the whole screen (`immersive`) — no rail, no road — like a real video call.
 * The examiner asks, the reader
 * reads and shadows a model answer, then answers in their own words on camera
 * and watches it back. Nothing is graded and nothing leaves the device.
 */
export default function DailySpeakingStep({
  onComplete,
  onBack,
}: {
  onComplete: (result: StepResult) => void;
  onBack: () => void;
}) {
  const [done, setDone] = useState<{ answers: number; shadows: number; seconds: number } | null>(null);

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
          turns={ROOM_TURNS}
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
