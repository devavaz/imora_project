"use client";

import { createContext, useContext, type ReactNode } from "react";
import { ArrowLeft } from "@phosphor-icons/react";

import type { RoadmapStepSlug } from "@/lib/roadmap/types";
import { StepIcon, stepVars } from "./step-theme";

const StepSlug = createContext<RoadmapStepSlug | null>(null);

/**
 * The frame every Roadmap step sits in: back to the unit, the step's icon and
 * name, and one bar for how far through it the reader is, in the step's own
 * colour.
 */
export default function StepShell({
  slug,
  title,
  current,
  total,
  onBack,
  children,
}: {
  slug: RoadmapStepSlug;
  title: string;
  current: number;
  total: number;
  onBack: () => void;
  children: ReactNode;
}) {
  const share = total > 0 ? Math.min(1, current / total) : 0;
  return (
    <StepSlug.Provider value={slug}>
      <section className="flex h-full min-h-0 flex-col overflow-hidden" style={stepVars(slug)}>
        <header className="shrink-0 px-4 pb-3 pt-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to the unit"
              className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              <ArrowLeft size={16} weight="bold" />
            </button>
            <span className="sr-only">{title}</span>
            {total > 0 && (
              <span className="ml-auto pr-1 text-[12px] font-semibold tabular-nums text-muted">
                {Math.min(current, total)}/{total}
              </span>
            )}
          </div>
          {/* No total: the step draws its own progress (dictation's sentence count). */}
          {total > 0 && (
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface">
              <div
                className="h-full origin-left rounded-full bg-[var(--rm-accent)] transition-transform duration-500 ease-out"
                style={{ transform: `scaleX(${share})` }}
              />
            </div>
          )}
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      </section>
    </StepSlug.Provider>
  );
}

/**
 * The end of a step: its icon, what the reader just proved, and the one way on.
 * Every step closes on this so finishing always looks like the same event.
 */
export function StepDone({
  title,
  stats,
  onContinue,
  continueLabel = "Back to the road",
  children,
}: {
  title: string;
  stats: { label: string; value: string }[];
  onContinue: () => void;
  continueLabel?: string;
  children?: ReactNode;
}) {
  const slug = useContext(StepSlug);
  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-7 px-6 py-10">
      {slug && <StepIcon slug={slug} size={72} done className="rm-pop" />}
      <h2 className="text-center text-[1.6rem] font-bold tracking-tight">{title}</h2>
      <div className="flex w-full divide-x divide-border rounded-2xl bg-surface/70 py-4">
        {stats.map((s) => (
          <div key={s.label} className="flex-1 text-center">
            <p className="text-[22px] font-bold tabular-nums text-foreground">{s.value}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-muted">{s.label}</p>
          </div>
        ))}
      </div>
      {children}
      <button type="button" onClick={onContinue} className="btn-solid w-full px-5 text-sm font-bold">
        {continueLabel}
      </button>
    </div>
  );
}
