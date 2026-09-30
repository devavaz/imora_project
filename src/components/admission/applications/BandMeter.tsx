"use client";

import { cn } from "@/lib/utils";
import { CONTROL_BASE, CONTROL_QUIET } from "@/components/admission/universities-shared";
import { formatBand } from "@/lib/admission/applications";
const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5];

/** One chip per common overall band — the quickest way to state a score. */
export function BandChoices({ onBand, className }: { onBand: (b: number) => void; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {BANDS.map((b) => (
        <button
          key={b}
          type="button"
          onClick={() => onBand(b)}
          className={cn(CONTROL_BASE, CONTROL_QUIET, "h-9 min-w-[52px] px-3 tabular-nums")}
        >
          {formatBand(b)}
        </button>
      ))}
    </div>
  );
}
