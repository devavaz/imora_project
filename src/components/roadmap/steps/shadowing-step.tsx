"use client";

import { useCallback, useMemo } from "react";

import ShadowingDrill from "@/components/drills/productive/shadowing-drill";
import { findKind } from "@/data/drills/productive/kinds";
import type { RoadmapAudio } from "@/lib/roadmap/types";
import StepShell from "../step-shell";
import type { StepProps } from "./types";

/**
 * Shadowing: the Speaking drill, over a Part 3 answer built from this unit.
 *
 * Nothing about the drill changes — the karaoke highlight, the live "you are
 * audible" ring, the in-step timing score — only the script, which is an
 * answer to a real Part 3 question that uses the unit's words, and the clip,
 * rendered in the same voice for this unit. The session it records is an
 * ordinary shadowing session, so it counts where Speaking practice counts.
 */
export default function ShadowingStep({
  unit,
  audio,
  onComplete,
  onBack,
}: StepProps & { audio: RoadmapAudio | null }) {
  const kind = findKind("speaking", "shadowing");
  const sets = useMemo(() => [unit.shadowing], [unit.shadowing]);
  const clipFor = useCallback(
    (id: string) => (audio && id === unit.shadowing.id ? audio.shadowing : null),
    [audio, unit.shadowing.id],
  );
  const embedded = useMemo(
    () => ({
      onFinish: (matched: number) =>
        onComplete({ score: matched, label: `${Math.round(matched * 100)}% of the script` }),
      onContinue: onBack,
    }),
    [onComplete, onBack],
  );

  if (!kind) return null;
  return (
    <StepShell slug="shadowing" title="Shadowing" current={0} total={0} onBack={onBack}>
      <ShadowingDrill kind={kind} sets={sets} clipFor={clipFor} embedded={embedded} />
    </StepShell>
  );
}
