"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { TIER_LABEL, type Tier, type TaskStatus } from "@/lib/admission/applications";

/**
 * Small pieces the applications board shares between its tabs.
 *
 * Tier colours are the one place colour carries meaning on this page, so they
 * live here once: amber for a stretch, the brand green for a match, sky for a
 * pick the student clears comfortably. Nothing else on the board is tinted.
 */

/**
 * Chip states for filters and pickers. Selected is a green tint, never the
 * near-black fill: across the app, solid dark is not a control colour — green
 * `.btn-solid` is the primary, `.btn-ghost` the secondary, and a selected
 * chip only needs to read as "on", not as a second primary button.
 */
export const CHIP =
  "inline-flex shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 disabled:cursor-not-allowed disabled:opacity-40";
export const CHIP_ON = "bg-brand-surface text-[#357F03] ring-1 ring-inset ring-brand-primary/40";
export const CHIP_OFF =
  "bg-card text-foreground/70 ring-1 ring-inset ring-black/[0.08] hover:text-foreground hover:ring-black/[0.16]";

/** Full-height sheet from the right — the shape `/job` and `/majors` use for a panel. */
export const RIGHT_SHEET =
  "fixed inset-y-0 right-0 z-[110] flex h-full w-full flex-col overflow-hidden border-l border-border bg-card shadow-2xl outline-none duration-300 animate-in slide-in-from-right";
export const SHEET_BACKDROP = "fixed inset-0 z-[100] bg-black/40 duration-200 animate-in fade-in";

export const TIER_TONE: Record<Tier, { chip: string; dot: string; bar: string }> = {
  reach: {
    chip: "bg-amber-50 text-amber-800 ring-amber-200",
    dot: "bg-amber-500",
    bar: "bg-amber-400",
  },
  match: {
    chip: "bg-brand-surface text-[#3f7a00] ring-brand-primary/25",
    dot: "bg-brand-primary",
    bar: "bg-brand-primary",
  },
  safe: {
    chip: "bg-sky-50 text-sky-800 ring-sky-200",
    dot: "bg-sky-500",
    bar: "bg-sky-400",
  },
  unknown: {
    chip: "bg-secondary text-muted-foreground ring-border",
    dot: "bg-muted-foreground/40",
    bar: "bg-muted-foreground/30",
  },
};

export function TierBadge({ tier, className }: { tier: Tier; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
        TIER_TONE[tier].chip,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", TIER_TONE[tier].dot)} aria-hidden />
      {TIER_LABEL[tier]}
    </span>
  );
}

/** Checklist progress as a ring; the number inside is tasks done. */
export function ProgressRing({
  done,
  total,
  size = 40,
}: {
  done: number;
  total: number;
  size?: number;
}) {
  const stroke = 3.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = total === 0 ? 0 : done / total;
  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${done} of ${total} tasks done`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-secondary" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          className={cn(
            "transition-[stroke-dashoffset] duration-500",
            frac === 1 ? "stroke-sky-500" : "stroke-brand-primary",
          )}
        />
      </svg>
      <span className="absolute text-[11px] font-semibold tabular-nums text-foreground">
        {done}/{total}
      </span>
    </div>
  );
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "Not started",
  doing: "In progress",
  done: "Done",
};

/** The three-state checklist mark: empty ring, half ring, filled check. */
export function StatusMark({ status }: { status: TaskStatus }) {
  if (status === "done") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-primary text-white">
        <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden>
          <path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  if (status === "doing") {
    return (
      <span className="relative block h-5 w-5 shrink-0 overflow-hidden rounded-full ring-2 ring-inset ring-brand-primary">
        <span className="absolute inset-y-0 left-0 w-1/2 bg-brand-primary/70" />
      </span>
    );
  }
  return <span className="block h-5 w-5 shrink-0 rounded-full bg-card ring-2 ring-inset ring-border" />;
}

/** A titled white panel — the board's one container shape. */
export function Section({
  title,
  action,
  children,
  className,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("pane rounded-2xl bg-card p-4 sm:p-5", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-[14px] font-semibold tracking-tight text-foreground">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
