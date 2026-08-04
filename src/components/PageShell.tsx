import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shared layout tokens for in-app list/hub pages (Tests, Drills, Courses,
 * Vocabulary, Progress, Podcast, …). Keep headers + gutters consistent so
 * every section feels like one product.
 *
 * Outer page still owns `min-h-screen` + `<Navbar />`.
 */

/**
 * Gutters, shared by every column width. Sides + top scale with the viewport;
 * the bottom leaves room for the mobile nav bar. Written as explicit sides
 * because a shorthand `md:p-8` would silently override the bottom value.
 */
const PAGE_GUTTER_CLASS =
  "px-4 pt-4 pb-28 md:px-8 md:pt-8 md:pb-24";

/** Content column: max width, page padding, bottom room for mobile nav. */
export const PAGE_SHELL_CLASS =
  `flex-1 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full ${PAGE_GUTTER_CLASS}`;

/** Narrow column (e.g. podcast list / episode). Same padding as PAGE_SHELL. */
export const PAGE_SHELL_NARROW_CLASS =
  `flex-1 overflow-y-auto space-y-6 max-w-3xl mx-auto w-full ${PAGE_GUTTER_CLASS}`;

/** Wide column (dashboard-style grids: Profile, Planner). Same padding. */
export const PAGE_SHELL_WIDE_CLASS =
  `flex-1 overflow-y-auto space-y-6 max-w-[1200px] mx-auto w-full ${PAGE_GUTTER_CLASS}`;

/** Main H1 on hub pages. */
export const PAGE_TITLE_CLASS =
  "text-2xl font-semibold tracking-tight text-foreground";

/** Optional one-line blurb under the H1. */
export const PAGE_DESCRIPTION_CLASS =
  "mt-0.5 max-w-xl text-xs text-muted-foreground leading-relaxed";

type PageShellProps = {
  children: ReactNode;
  className?: string;
  /** Column width: default max-w-5xl, `narrow` 3xl, `wide` 1200px. */
  width?: "default" | "narrow" | "wide";
  /** Shorthand for `width="narrow"`. */
  narrow?: boolean;
  /** Render as <main> (default <div>). */
  as?: "div" | "main";
};

const WIDTH_CLASS = {
  default: PAGE_SHELL_CLASS,
  narrow: PAGE_SHELL_NARROW_CLASS,
  wide: PAGE_SHELL_WIDE_CLASS,
} as const;

export function PageShell({
  children,
  className,
  width,
  narrow = false,
  as = "div",
}: PageShellProps) {
  const Comp = as;
  return (
    <Comp
      className={cn(
        WIDTH_CLASS[width ?? (narrow ? "narrow" : "default")],
        className,
      )}
    >
      {children}
    </Comp>
  );
}

type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  /** Right-side actions (buttons, badges). */
  actions?: ReactNode;
  className?: string;
  descriptionClassName?: string;
};

export function PageHeader({
  title,
  description,
  actions,
  className,
  descriptionClassName,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        actions ? "flex items-start justify-between gap-4" : undefined,
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
        {description != null && description !== false && (
          <p className={cn(PAGE_DESCRIPTION_CLASS, descriptionClassName)}>{description}</p>
        )}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
