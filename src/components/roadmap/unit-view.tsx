"use client";

import { ArrowClockwise, CaretRight, Check } from "@phosphor-icons/react";

import { ROADMAP_STEPS, type RoadmapStepSlug, type RoadmapUnit } from "@/lib/roadmap/types";
import { cn } from "@/lib/utils";
import { StepIcon, stepVars } from "./step-theme";
import type { StepResult } from "./steps/types";

/**
 * One unit as a trail of five steps.
 *
 * Only the step the reader is up to is a card — its icon large, the whole
 * card the button.
 * The rest are single rows on the trail: a finished one prints its best score
 * and reopens on tap, a locked one is its icon, name and minutes. Nothing on
 * the page is explanation; the step names say what the steps are.
 */
export default function UnitView({
  unit,
  done,
  results,
  onOpen,
}: {
  unit: RoadmapUnit;
  done: ReadonlySet<RoadmapStepSlug>;
  results: Partial<Record<RoadmapStepSlug, StepResult>>;
  onOpen: (step: RoadmapStepSlug) => void;
}) {
  const next = ROADMAP_STEPS.find((s) => !done.has(s.slug))?.slug ?? null;
  const total = ROADMAP_STEPS.length;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col justify-center px-6 py-10 max-md:px-4">
        <h2 className="sr-only">{unit.title}</h2>

        <ol>
          {ROADMAP_STEPS.map((step, i) => {
            const isDone = done.has(step.slug);
            const isNext = step.slug === next;
            const locked = !isDone && !isNext;
            const result = results[step.slug];

            return (
              <li
                key={step.slug}
                className="rm-rise relative pb-3"
                style={{ animationDelay: `${60 + i * 50}ms`, ...stepVars(step.slug) }}
              >
                {/* The trail, from this stop's icon to the next one's. Solid
                    behind a finished step, dashed ahead of the reader. */}
                {i < total - 1 && (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute left-[22px] top-12 -bottom-2 w-0 border-l",
                      isDone ? "border-[var(--rm-accent)]/40" : "border-dashed border-border",
                    )}
                  />
                )}

                {isNext ? (
                  <button
                    type="button"
                    onClick={() => onOpen(step.slug)}
                    className="group relative -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-4 rounded-[24px] bg-white p-3 pr-4 text-left ring-1 ring-[var(--rm-accent)]/30 shadow-[0_12px_32px_-18px_rgba(26,26,46,0.35)] transition-shadow hover:shadow-[0_16px_40px_-18px_rgba(26,26,46,0.45)]"
                  >
                    <StepIcon slug={step.slug} size={56} className="rm-float" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[18px] font-bold tracking-tight text-foreground">{step.title}</span>
                      <span className="mt-0.5 block text-[12px] font-semibold tabular-nums text-muted">
                        {step.minutes} min
                      </span>
                    </span>
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--rm-surface)] text-[var(--rm-accent)] transition-transform group-hover:translate-x-0.5">
                      <CaretRight size={16} weight="bold" />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => onOpen(step.slug)}
                    className={cn(
                      "group relative flex w-full items-center gap-4 rounded-[18px] py-0.5 pr-1 text-left",
                      locked && "cursor-default",
                    )}
                  >
                    <StepIcon slug={step.slug} done={isDone} locked={locked} />
                    <span
                      className={cn(
                        "min-w-0 flex-1 text-[15px] font-semibold transition-colors",
                        isDone ? "text-foreground group-hover:text-[var(--rm-accent)]" : "text-muted/70",
                      )}
                    >
                      {step.title}
                    </span>
                    {isDone ? (
                      <span className="relative text-[13px] font-bold tabular-nums text-[var(--rm-accent)]">
                        <span className="transition-opacity group-hover:opacity-0">
                          {result ? `${Math.round(result.score * 100)}%` : "Done"}
                        </span>
                        <span className="absolute inset-y-0 right-0 inline-flex items-center gap-1 whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100">
                          <ArrowClockwise size={13} weight="bold" /> Again
                        </span>
                      </span>
                    ) : (
                      <span className="text-[12px] font-semibold tabular-nums text-muted/60">{step.minutes} min</span>
                    )}
                  </button>
                )}
              </li>
            );
          })}
        </ol>

        {!next && (
          <p className="rm-pop mt-4 inline-flex items-center justify-center gap-1.5 text-sm font-bold text-foreground">
            <Check size={15} weight="bold" className="text-primary" /> Unit complete
          </p>
        )}
      </div>
    </div>
  );
}
