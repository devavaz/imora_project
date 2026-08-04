import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shared tab rows for hub pages (Tests, Drills, Courses, Podcast, Admission,
 * Attempts). Two levels only — keep them in this order on a page:
 *
 *   1. `SegmentedTabs`  — first-level switch, sits directly under `PageHeader`.
 *   2. `UnderlineTabs`  — second-level filter inside the chosen segment.
 *
 * Sizing follows the design tokens: pill height matches `Button size="lg"`
 * (h-9), pill radius matches `Button` (rounded-lg), container radius matches
 * `Card` (rounded-xl).
 *
 * No `"use client"` on purpose — server pages (Podcast) render link tabs here,
 * client pages pass `onSelect` and get button tabs.
 */

export type TabItem = {
  key: string;
  label: ReactNode;
  /** Lucide or Phosphor icon — both size from `className`. */
  icon?: ComponentType<{ className?: string }>;
  /** Render as a link instead of a button. */
  href?: string;
  /** Trailing badge (count, "soon", …). */
  badge?: ReactNode;
  /** Text colour class applied when active (e.g. a per-skill tint). */
  activeTint?: string;
  /** Underline colour class when active — `UnderlineTabs` only. */
  activeBar?: string;
  disabled?: boolean;
};

type TabsProps = {
  items: TabItem[];
  active: string;
  onSelect?: (key: string) => void;
  className?: string;
};

const ICON_CLASS = "h-4 w-4 shrink-0";

/** First-level tabs: pills inside one bordered container. */
export function SegmentedTabs({ items, active, onSelect, className }: TabsProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap gap-1 rounded-xl border border-border p-1 w-fit",
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.key === active;
        const Icon = item.icon;
        const content = (
          <>
            {Icon && <Icon className={ICON_CLASS} />}
            <span>{item.label}</span>
            {item.badge}
          </>
        );
        const classes = cn(
          "flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-semibold tracking-tight whitespace-nowrap transition-all outline-none",
          isActive
            ? cn(
                "bg-card shadow-2xs ring-1 ring-black/[0.03]",
                item.activeTint ?? "text-foreground",
              )
            : "text-foreground hover:bg-surface",
          item.disabled
            ? "opacity-50 pointer-events-none"
            : "cursor-pointer",
        );

        return item.href ? (
          <Link key={item.key} href={item.href} className={classes}>
            {content}
          </Link>
        ) : (
          <button
            key={item.key}
            type="button"
            disabled={item.disabled}
            onClick={() => onSelect?.(item.key)}
            className={classes}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}

/** Second-level tabs: text + underline on a hairline rule. */
export function UnderlineTabs({ items, active, onSelect, className }: TabsProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-6 overflow-x-auto border-b border-border/50 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.key === active;
        const Icon = item.icon;
        const content = (
          <>
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
            <span>{item.label}</span>
            {item.badge}
            {isActive && (
              /* `bottom-0`, not `-bottom-px`: the row scrolls horizontally, and
                 overflow clips at the padding box — a bar hung below it would
                 be invisible. With `-mb-px` on the item it still lands on the
                 hairline rule. */
              <span
                className={cn(
                  "absolute bottom-0 left-0 right-0 h-0.5 rounded-full",
                  item.activeBar ?? "bg-brand-primary",
                )}
              />
            )}
          </>
        );
        const classes = cn(
          "relative -mb-px flex shrink-0 items-center gap-1.5 pb-2.5 text-sm font-semibold tracking-tight transition-colors",
          isActive
            ? item.activeTint ?? "text-brand-primary"
            : "text-muted-foreground/60 hover:text-foreground",
          item.disabled ? "opacity-50 pointer-events-none" : "cursor-pointer",
        );

        return item.href ? (
          <Link key={item.key} href={item.href} className={classes}>
            {content}
          </Link>
        ) : (
          <button
            key={item.key}
            type="button"
            disabled={item.disabled}
            onClick={() => onSelect?.(item.key)}
            className={classes}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
