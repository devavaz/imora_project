"use client";

import type { ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { FOCUS_RING } from "@/components/admission/universities-shared";
import { formatDeadline } from "@/components/admission/UniversityList";
import {
  daysBetween,
  formatBand,
  progressOf,
  qualifyCount,
  TASK_COUNT,
  type Application,
} from "@/lib/admission/applications";
import type { UniRow } from "@/lib/admission/university-row";

type Pair = { uni: UniRow; app: Application };

const BAND_OPTIONS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

/**
 * "Where am I?" in three numbers: days to the next deadline, the band, and
 * how much of the checklist is done. Each column is the same shape — a label,
 * one figure, one quiet line under it — so none of them shouts over the
 * others. The per-task detail lives in the open university's checklist.
 */
export function SummaryCard({
  pairs,
  band,
  today,
  onBand,
  onOpen,
  className,
}: {
  pairs: readonly Pair[];
  band: number | null;
  today: string;
  onBand: (b: number | null) => void;
  onOpen: (id: string) => void;
  className?: string;
}) {
  const unis = pairs.map((p) => p.uni);
  const next = pairs
    .filter((p) => p.uni.deadline >= today)
    .sort((a, b) => a.uni.deadline.localeCompare(b.uni.deadline))[0];
  const nextDays = next ? daysBetween(today, next.uni.deadline) : null;
  const urgent = nextDays !== null && nextDays <= 30;

  const done = pairs.reduce((n, p) => n + progressOf(p.app).done, 0);
  const total = pairs.length * TASK_COUNT;
  const percent = Math.round((done / Math.max(1, total)) * 100);

  const qualified = qualifyCount(unis, band);

  return (
    <section className={cn("pane grid divide-y divide-border/50 sm:grid-cols-3 sm:divide-x sm:divide-y-0", className)}>
      <Cell label="Next deadline">
        {next && nextDays !== null ? (
          <>
            <Figure className={urgent ? "text-[#e5484d]" : undefined}>
              {nextDays}
              <Unit>{nextDays === 1 ? "day" : "days"}</Unit>
            </Figure>
            <button
              type="button"
              onClick={() => onOpen(next.uni.id)}
              className={cn(
                "mt-1.5 flex max-w-full items-baseline gap-1 rounded text-left text-[12.5px] text-muted-foreground hover:text-foreground",
                FOCUS_RING,
              )}
            >
              <span className="truncate">{next.uni.name}</span>
              <span className="shrink-0 tabular-nums">· {formatDeadline(next.uni.deadline).replace(/ \d{4}$/, "")}
                {next.uni.deadlineExpected && " (expected)"}
              </span>
            </button>
          </>
        ) : (
          <>
            <Figure className="text-muted-foreground/50">—</Figure>
            <Sub>Every deadline has passed</Sub>
          </>
        )}
      </Cell>

      <Cell
        label="Your band"
        action={
          /* A native select laid over the word, so changing the band is one tap. */
          <span className="relative inline-flex items-center gap-0.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground">
            {band === null ? "Set" : "Change"}
            <CaretDown weight="bold" className="h-2.5 w-2.5" />
            <select
              aria-label="My IELTS band"
              value={band ?? ""}
              onChange={(e) => onBand(e.target.value === "" ? null : Number(e.target.value))}
              className="absolute inset-0 cursor-pointer appearance-none opacity-0"
            >
              {band === null && <option value="">Choose…</option>}
              {BAND_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  IELTS {formatBand(b)}
                </option>
              ))}
            </select>
          </span>
        }
      >
        {band === null ? (
          <>
            <Figure className="text-muted-foreground/50">—</Figure>
            <Sub>Add your score</Sub>
          </>
        ) : (
          <>
            <Figure>{formatBand(band)}</Figure>
            <Sub>
              Clears <span className="tabular-nums">{qualified}</span> of{" "}
              <span className="tabular-nums">{unis.length}</span>
            </Sub>
          </>
        )}
      </Cell>

      <Cell label="Checklist">
        <Figure>
          {percent}
          <Unit>%</Unit>
        </Figure>
        <div className="mt-1.5 flex items-center gap-3">
          <div
            className="h-1 flex-1 overflow-hidden rounded-full bg-secondary"
            role="img"
            aria-label={`${done} of ${total} tasks done`}
          >
            <div
              className="h-full rounded-full bg-brand-primary transition-[width] duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="shrink-0 text-[12.5px] tabular-nums text-muted-foreground">
            {done}/{total}
          </span>
        </div>
      </Cell>
    </section>
  );
}

function Cell({ label, action, children }: { label: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0 px-5 py-4">
      <div className="mb-1.5 flex h-5 items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-muted-foreground">{label}</p>
        {action}
      </div>
      {children}
    </div>
  );
}

function Figure({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "flex items-baseline gap-1 text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

function Unit({ children }: { children: ReactNode }) {
  return <span className="text-[13px] font-medium tracking-normal text-muted-foreground">{children}</span>;
}

function Sub({ children }: { children: ReactNode }) {
  return <p className="mt-1.5 truncate text-[12.5px] text-muted-foreground">{children}</p>;
}
