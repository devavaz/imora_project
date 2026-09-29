"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Lightning } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { FlagChip } from "@/components/admission/country-flags";
import { CONTROL_BASE, CONTROL_QUIET, FOCUS_RING } from "@/components/admission/universities-shared";
import {
  formatBand,
  nextUnlock,
  qualifyCount,
} from "@/lib/admission/applications";
import { clearsBand, type UniRow } from "@/lib/admission/university-row";

const MIN = 4;
const MAX = 9;
const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5];

const pos = (b: number) => ((Math.min(MAX, Math.max(MIN, b)) - MIN) / (MAX - MIN)) * 100;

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

/**
 * "How many of my universities does my band already open?"
 *
 * The headline is the student's real band against their own list. The slider
 * underneath is a what-if that never overwrites it: drag to 7.0 and the count
 * shows what that score would unlock, which is the reason to go and practise.
 * Every pick sits on the axis at its entry band, so the gap is something they
 * can see rather than subtract.
 */
export function BandMeter({
  unis,
  band,
  onBand,
}: {
  unis: readonly UniRow[];
  band: number | null;
  onBand: (b: number | null) => void;
}) {
  const [whatIf, setWhatIf] = useState<number | null>(null);
  const shown = whatIf ?? band;
  const qualified = qualifyCount(unis, shown);
  const baseline = qualifyCount(unis, band);
  const unlock = nextUnlock(unis, band);
  const exploring = whatIf !== null && whatIf !== band;

  /* Picks sharing an entry band stack upwards rather than overlapping. A pick
     with no IELTS number has no place on a band scale and is left off it —
     `qualifyCount` still counts it as cleared. */
  const stacks = new Map<number, UniRow[]>();
  for (const u of unis) {
    if (u.band !== null) stacks.set(u.band, [...(stacks.get(u.band) ?? []), u]);
  }

  if (band === null) {
    return (
      <section className="pane rounded-2xl bg-card p-5">
        <p className="text-[13px] font-medium text-muted-foreground">Your IELTS band</p>
        <p className="mt-1 text-[18px] font-semibold tracking-tight text-foreground">
          What&apos;s your current overall score?
        </p>
        <BandChoices onBand={onBand} className="mt-4" />
        <Link
          href="/tests"
          className="link-logo mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold hover:underline"
        >
          No score yet? Take a practice test <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    );
  }

  return (
    <section className="pane relative overflow-hidden rounded-2xl bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium text-muted-foreground">
            {exploring ? `If you scored ${formatBand(shown!)}` : "You qualify for"}
          </p>
          <p className="mt-0.5 flex items-baseline gap-2">
            <span className="text-[40px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
              {qualified}
            </span>
            <span className="text-[15px] font-medium text-muted-foreground">
              of {unis.length} {unis.length === 1 ? "university" : "universities"}
            </span>
            {exploring && qualified !== baseline && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[12px] font-semibold tabular-nums",
                  qualified > baseline ? "bg-brand-surface text-[#3f7a00]" : "bg-amber-50 text-amber-800",
                )}
              >
                {qualified > baseline ? "+" : ""}
                {qualified - baseline}
              </span>
            )}
          </p>
          {!exploring && unlock && (
            <p className="mt-2 flex items-center gap-1.5 text-[13px] text-foreground/80">
              <Lightning weight="fill" className="h-4 w-4 text-amber-500" />
              <span>
                <span className="font-semibold tabular-nums">{formatBand(unlock.band)}</span> unlocks{" "}
                {unlock.more} more
              </span>
            </p>
          )}
          {!exploring && !unlock && unis.length > 0 && (
            <p className="mt-2 text-[13px] text-foreground/80">Your band clears every pick on your list.</p>
          )}
        </div>

        <div className="flex items-start gap-2">
          <label className="mt-2.5 text-[12px] text-muted-foreground" htmlFor="my-band">
            My band
          </label>
          <select
            id="my-band"
            value={band}
            onChange={(e) => {
              onBand(Number(e.target.value));
              setWhatIf(null);
            }}
            className={cn(CONTROL_BASE, CONTROL_QUIET, "h-9 appearance-none px-3 tabular-nums")}
          >
            {[4, 4.5, ...BANDS, 9].map((b) => (
              <option key={b} value={b}>
                {formatBand(b)}
              </option>
            ))}
          </select>
          {unlock && (
            <Link
              href="/tests"
              className="btn-solid btn-solid-sm inline-flex items-center gap-1.5 px-3.5 text-xs font-bold"
            >
              Practise <ArrowRight weight="bold" className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* The axis: every pick at its entry band, the student's marker on top. */}
      <div className="mt-7 select-none">
        <div className="relative h-16">
          {[...stacks.entries()].map(([b, list]) => (
            <div
              key={b}
              className="absolute bottom-3 flex -translate-x-1/2 flex-col-reverse items-center gap-1"
              style={{ left: `${pos(b)}%` }}
            >
              {list.slice(0, 3).map((u) => (
                <span
                  key={u.id}
                  title={`${u.name} — IELTS ${formatBand(b)}`}
                  className={cn(
                    "rounded-[3px] ring-2 transition-opacity",
                    shown !== null && clearsBand(u, shown) ? "ring-brand-primary" : "opacity-45 ring-transparent",
                  )}
                >
                  <FlagChip code={u.country} className="block h-[12px] w-[18px]" />
                </span>
              ))}
              {list.length > 3 && (
                <span className="text-[10px] font-semibold text-muted-foreground">+{list.length - 3}</span>
              )}
            </div>
          ))}
        </div>

        <div className="relative h-2.5 rounded-full bg-secondary">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-brand-primary/35 transition-[width] duration-200"
            style={{ width: `${pos(shown ?? MIN)}%` }}
          />
          <span
            className="pointer-events-none absolute top-1/2 flex h-6 -translate-x-1/2 -translate-y-1/2 items-center rounded-full bg-brand-primary px-2 text-[11px] font-bold tabular-nums text-white shadow-md shadow-brand-primary/40 ring-2 ring-white transition-[left] duration-200"
            style={{ left: `${pos(shown ?? MIN)}%` }}
          >
            {formatBand(shown ?? MIN)}
          </span>
          <input
            type="range"
            min={MIN}
            max={MAX}
            step={0.5}
            value={shown ?? MIN}
            onChange={(e) => setWhatIf(Number(e.target.value))}
            aria-label="What if I scored"
            className={cn("absolute inset-0 h-full w-full cursor-grab opacity-0 active:cursor-grabbing", FOCUS_RING)}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] font-medium tabular-nums text-muted-foreground/70">
          <span>{formatBand(MIN)}</span>
          {exploring ? (
            <button
              type="button"
              onClick={() => setWhatIf(null)}
              className="link-logo font-semibold hover:underline"
            >
              Back to my band
            </button>
          ) : (
            <span>Drag to see what a higher score opens</span>
          )}
          <span>{formatBand(MAX)}</span>
        </div>
      </div>
    </section>
  );
}
