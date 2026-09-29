"use client";

import type { CSSProperties } from "react";
import {
  Brain,
  Cards,
  Check,
  Headphones,
  Lock,
  MicrophoneStage,
  Waveform,
  type Icon as PhIcon,
} from "@phosphor-icons/react";

import type { RoadmapStepSlug } from "@/lib/roadmap/types";
import { cn } from "@/lib/utils";

/**
 * Each step's identity: one icon, one colour.
 *
 * The colour is the step's, not the brand's — green is kept for "right" and
 * nothing else, so a road of five green cards stops reading as five correct
 * answers. The five hues are the module tokens already in globals.css.
 */
export const STEP_THEME: Record<RoadmapStepSlug, { icon: PhIcon; color: string; surface: string }> = {
  flashcards: { icon: Cards, color: "#d97706", surface: "#fef3e2" },
  pronunciation: { icon: Waveform, color: "#db2777", surface: "#fce7f3" },
  dictation: { icon: Headphones, color: "#8b5cf6", surface: "#f2edfe" },
  think: { icon: Brain, color: "#4a90d9", surface: "#eaf3fb" },
  shadowing: { icon: MicrophoneStage, color: "#0d9488", surface: "#e2f5f2" },
};

/** `--rm-accent` / `--rm-surface` for everything inside one step. */
export const stepVars = (slug: RoadmapStepSlug): CSSProperties =>
  ({ "--rm-accent": STEP_THEME[slug].color, "--rm-surface": STEP_THEME[slug].surface }) as CSSProperties;

/**
 * The step's icon on its own tile. `done` pins a tick to the corner;
 * `locked` greys the tile but keeps the icon, so the road ahead still says
 * what is on it.
 */
export function StepIcon({
  slug,
  size = 44,
  done,
  locked,
  className,
}: {
  slug: RoadmapStepSlug;
  size?: number;
  done?: boolean;
  locked?: boolean;
  className?: string;
}) {
  const { icon: Icon, color, surface } = STEP_THEME[slug];
  return (
    <span
      className={cn("relative grid shrink-0 place-items-center", className)}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        background: locked ? "var(--color-surface)" : surface,
        color: locked ? "var(--color-muted)" : color,
      }}
    >
      <Icon size={Math.round(size * 0.5)} weight="duotone" className={locked ? "opacity-45" : undefined} />
      {(done || locked) && (
        <span
          className={cn(
            "absolute -bottom-1 -right-1 grid h-[18px] w-[18px] place-items-center rounded-full ring-2 ring-background",
            done ? "text-white" : "bg-surface text-muted",
          )}
          style={done ? { background: color } : undefined}
        >
          {done ? <Check size={10} weight="bold" /> : <Lock size={9} weight="fill" />}
        </span>
      )}
    </span>
  );
}
