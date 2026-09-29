"use client";

import { useMemo, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Check, MagnifyingGlass, Plus, X } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { COUNTRIES, FlagChip } from "@/components/admission/country-flags";
import { FOCUS_RING } from "@/components/admission/universities-shared";
import { formatDeadline } from "@/components/admission/UniversityList";
import {
  daysBetween,
  formatBand,
  MAX_APPLICATIONS,
  relativeDays,
  semesterTuition,
  usd,
} from "@/lib/admission/applications";
import { clearsBand, entryLabel, type DegreeLevel, type UniRow } from "@/lib/admission/university-row";

import { CHIP, CHIP_OFF, CHIP_ON } from "./parts";

type LevelFilter = "all" | DegreeLevel;

/**
 * Search the corpus and add to the list, without leaving the board.
 *
 * Rows whose deadline has already passed are left out: this is a picker for
 * applications the student can still send. The page hands the board rows via
 * `withNextDeadline`, so a closed cycle arrives as next year's expected round
 * and is offered here rather than hidden.
 */
export function AddUniversityDialog({
  open,
  onOpenChange,
  rows,
  picked,
  band,
  today,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rows: readonly UniRow[];
  picked: ReadonlySet<string>;
  band: number | null;
  today: string;
  onAdd: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<LevelFilter>("all");
  const [fits, setFits] = useState(false);
  const full = picked.size >= MAX_APPLICATIONS;

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((u) => u.deadline >= today)
      .filter((u) => level === "all" || u.level === level)
      .filter((u) => !fits || band === null || clearsBand(u, band))
      .filter(
        (u) =>
          !q ||
          u.name.toLowerCase().includes(q) ||
          u.city.toLowerCase().includes(q) ||
          COUNTRIES[u.country].name.toLowerCase().includes(q) ||
          u.programs.some((p) => p.name.toLowerCase().includes(q)),
      )
      .sort((a, b) => a.deadline.localeCompare(b.deadline))
      .slice(0, 60);
  }, [rows, query, level, fits, band, today]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-[2px] duration-200 animate-in fade-in" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-[110] flex max-h-[88vh] flex-col overflow-hidden rounded-t-2xl bg-background shadow-2xl outline-none duration-200 animate-in fade-in slide-in-from-bottom-4 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-[8vh] sm:max-h-[84vh] sm:w-[calc(100%-3rem)] sm:max-w-xl sm:-translate-x-1/2 sm:rounded-2xl sm:slide-in-from-bottom-0 sm:zoom-in-95">
          <header className="border-b border-border/50 px-5 pb-3 pt-4">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-[15px] font-semibold tracking-tight text-foreground">
                Add a university
              </Dialog.Title>
              <span className="mr-10 text-[12px] font-medium tabular-nums text-muted-foreground">
                {picked.size}/{MAX_APPLICATIONS} picked
              </span>
            </div>
            <Dialog.Close
              className={cn(
                "absolute right-4 top-3.5 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-black/[0.04] hover:text-foreground",
                FOCUS_RING,
              )}
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Close</span>
            </Dialog.Close>

            <div className="relative mt-3">
              <MagnifyingGlass className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="University, city, country or programme"
                className="h-10 w-full rounded-xl border border-border bg-card pl-10 pr-4 text-[14px] text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-brand-primary/50 focus:ring-2 focus:ring-brand-primary/20"
              />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(["all", "bachelor", "master"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLevel(l)}
                  className={cn(CHIP, "h-8", level === l ? CHIP_ON : CHIP_OFF)}
                >
                  {l === "all" ? "All levels" : l === "bachelor" ? "Bachelor's" : "Master's"}
                </button>
              ))}
              {band !== null && (
                <button
                  type="button"
                  onClick={() => setFits((f) => !f)}
                  aria-pressed={fits}
                  className={cn(CHIP, "h-8", fits ? CHIP_ON : CHIP_OFF)}
                >
                  My band {formatBand(band)} clears it
                </button>
              )}
            </div>
          </header>

          {full && (
            <p className="border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-[12.5px] text-amber-900">
              Your list is full. Remove one to add another.
            </p>
          )}

          <ul className="min-h-0 flex-1 divide-y divide-border/40 overflow-y-auto px-2 py-1">
            {results.length === 0 && (
              <li className="px-3 py-10 text-center text-[13px] text-muted-foreground">
                Nothing matches. Try a country or a subject.
              </li>
            )}
            {results.map((u) => {
              const isPicked = picked.has(u.id);
              const clears = band !== null && clearsBand(u, band);
              return (
                <li key={u.id} className="flex items-center gap-3 px-3 py-2.5">
                  <FlagChip code={u.country} className="h-[14px] w-[21px] flex-none" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium text-foreground">{u.name}</p>
                    <p className="truncate text-[11.5px] text-muted-foreground">
                      {u.city} · {u.level === "bachelor" ? "BA" : "MA"} ·{" "}
                      <span className={cn(band !== null && (clears ? "text-brand-primary" : "text-amber-700"))}>
                        {entryLabel(u)}
                      </span>{" "}
                      · {usd(semesterTuition(u))}/semester ·{" "}
                      {/* Under two weeks is not really open — say so rather
                          than list it like any other row. */}
                      {daysBetween(today, u.deadline) <= 14 ? (
                        <span className="font-semibold text-red-600">
                          closes {relativeDays(daysBetween(today, u.deadline))}
                        </span>
                      ) : (
                        <>
                          due {formatDeadline(u.deadline)}
                          {u.deadlineExpected && " (expected)"}
                        </>
                      )}
                    </p>
                  </div>
                  {u.scholarship && (
                    <span
                      title={u.scholarship.name}
                      className="hidden h-6 shrink-0 items-center rounded-full bg-brand-primary/10 px-2 text-[11.5px] font-semibold tabular-nums text-brand-primary ring-1 ring-inset ring-brand-primary/20 sm:inline-flex"
                    >
                      {u.scholarship.coveragePercent}% scholarship
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isPicked || full}
                    onClick={() => onAdd(u.id)}
                    className={cn(CHIP, "h-8", isPicked ? cn(CHIP_ON, "disabled:opacity-100") : CHIP_OFF)}
                  >
                    {isPicked ? (
                      <>
                        <Check weight="bold" className="h-3.5 w-3.5" /> Added
                      </>
                    ) : (
                      <>
                        <Plus weight="bold" className="h-3.5 w-3.5" /> Add
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
