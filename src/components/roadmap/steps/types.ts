import type { RoadmapUnit } from "@/lib/roadmap/types";

/** What a finished step reports: a share for the card's badge, and a line to print beside it. */
export interface StepResult {
  /** 0–1. */
  score: number;
  label: string;
}

export interface StepProps {
  unit: RoadmapUnit;
  /** Fired once, when the step reaches its end screen. Pays the XP and ticks the road. */
  onComplete: (result: StepResult) => void;
  /** Back to the unit — from anywhere in the step, including its end screen. */
  onBack: () => void;
}
