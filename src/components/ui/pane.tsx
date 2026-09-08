"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { SKILL, type SkillKey } from "./skill";

/**
 * The app's card vocabulary.
 *
 * Every dashboard surface is one of these four shapes. They previously lived
 * inside `home-client.tsx`, which is the mechanical reason the app had no
 * single pattern: a second page could not reach them, so it grew its own card
 * instead — and the app ended up with two `Card` components, five radii and
 * twelve type sizes.
 *
 *   <Pane>       a surface. Optional header, then body.
 *   <StatPane>   a surface whose whole job is one number.
 *   <Tile>       a row *inside* a pane. Never a top-level surface.
 *   <Meter>      a progress bar.
 *
 * Geometry is not a prop. Radius comes from `.pane`, padding from `PAD`, type
 * from the `.t-*` scale. `className` is for layout only — grid span, flex,
 * margin. If a call site is reaching for `className` to change a colour, a
 * radius or a font size, the pattern is missing a variant; add one here
 * rather than a one-off at the call site.
 */

/** The single content inset. One value, one mobile step. */
const PAD = "p-5 max-md:p-3.5";

/* ── Pane ─────────────────────────────────────────────────────────────── */

export function Pane({
  className,
  interactive = false,
  ...props
}: React.ComponentProps<"div"> & {
  /** Set when the whole pane is a link or button — adds hover ring + press. */
  interactive?: boolean;
}) {
  return (
    <div
      data-slot="pane"
      className={cn(
        "pane overflow-hidden",
        interactive && "pane-interactive",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Pane header — icon, title, optional trailing action, hairline below.
 *
 * The hairline is the only divider in the system. A header never gets a
 * tinted fill: on a white pane a grey header band reads as a disabled state.
 */
export function PaneHeader({
  icon: Icon,
  iconClass,
  title,
  action,
  className,
}: {
  icon?: React.ElementType;
  /** The pane's identity hue, carried by the glyph alone. */
  iconClass?: string;
  title: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="pane-header"
      className={cn(
        "flex items-center justify-between gap-3 border-b border-border/60 px-5 py-3.5 max-md:px-3.5 max-md:py-2.5",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {Icon && (
          <Icon
            size={16}
            weight="duotone"
            className={cn("shrink-0", iconClass)}
          />
        )}
        <span className="t-title truncate">{title}</span>
      </div>
      {action}
    </div>
  );
}

export function PaneBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return <div data-slot="pane-body" className={cn(PAD, className)} {...props} />;
}

/* ── StatPane ─────────────────────────────────────────────────────────── */

/**
 * A pane whose whole job is one number: eyebrow, value, and an optional
 * footer carrying a meter or a caption.
 *
 * The eyebrow is uppercase and muted so the *value* is the only thing with
 * visual weight — which is what lets a row of these read as one instrument
 * panel rather than four unrelated cards.
 */
export function StatPane({
  icon: Icon,
  iconClass,
  label,
  children,
  footer,
  className,
}: {
  icon: React.ElementType;
  /** The stat's identity hue — carried by the glyph alone, never a fill. */
  iconClass?: string;
  label: string;
  /** The value. Usually a `.t-stat` number. */
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <Pane className={cn(PAD, "flex flex-col", className)}>
      <div className="mb-3 flex items-center gap-2 max-md:mb-2.5">
        <Icon size={15} weight="duotone" className={cn("shrink-0", iconClass)} />
        <span className="t-eyebrow truncate">{label}</span>
      </div>
      {children}
      {footer && <div className="mt-3.5 max-md:mt-3">{footer}</div>}
    </Pane>
  );
}

/** Placeholder for a stat that has no value yet — keeps the row's rhythm. */
export function StatEmpty() {
  return <p className="t-stat text-border">—</p>;
}

/* ── Tile ─────────────────────────────────────────────────────────────── */

/** Neutral tile shell: hairline on three sides, 2px on the left for the rule. */
export const TILE =
  "border border-l-2 border-black/[0.06] bg-surface/40 transition-colors hover:bg-surface/70";

/**
 * A row inside a pane. `skill` paints the left rule with that skill's hue;
 * omit it for a neutral row, or pass `accent` for the brand rule used by the
 * primary next-action.
 */
export function Tile({
  skill,
  accent = false,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  skill?: SkillKey;
  accent?: boolean;
}) {
  return (
    <div
      data-slot="tile"
      className={cn(
        "rounded-lg",
        TILE,
        skill ? SKILL[skill].rule : accent ? "border-l-primary/70" : "border-l-black/[0.06]",
        className,
      )}
      {...props}
    />
  );
}

/* ── Meter ────────────────────────────────────────────────────────────── */

export function Meter({
  pct,
  barClass = "bg-primary",
  className,
}: {
  /** 0–100. Clamped, so a caller may pass a raw ratio without guarding. */
  pct: number;
  barClass?: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div
      className={cn(
        "h-2 w-full overflow-hidden rounded-full bg-border/80",
        className,
      )}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn("h-full rounded-full transition-all duration-700", barClass)}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
