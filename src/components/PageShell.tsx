import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shared layout tokens for in-app list/hub pages (Tests, Drills, Courses,
 * Vocabulary, Progress, Podcast, …). Keep headers + gutters consistent so
 * every section feels like one product.
 *
 * Outer page still owns `min-h-screen` + `<Navbar />`.
 */

/** Content column: max width, page padding, bottom room for mobile nav. */
export const PAGE_SHELL_CLASS =
  "flex-1 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28";

/** Narrow column (e.g. podcast list / episode). Same padding as PAGE_SHELL. */
export const PAGE_SHELL_NARROW_CLASS =
  "flex-1 overflow-y-auto space-y-6 max-w-3xl mx-auto w-full p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28";

/** Main H1 on hub pages. */
export const PAGE_TITLE_CLASS =
  "text-2xl font-semibold tracking-tight text-foreground";

/** Optional one-line blurb under the H1. */
export const PAGE_DESCRIPTION_CLASS =
  "mt-0.5 max-w-xl text-xs text-muted-foreground leading-relaxed";

type PageShellProps = {
  children: ReactNode;
  className?: string;
  /** Use max-w-3xl instead of max-w-5xl. */
  narrow?: boolean;
  /** Render as <main> (default <div>). */
  as?: "div" | "main";
};

export function PageShell({
  children,
  className,
  narrow = false,
  as = "div",
}: PageShellProps) {
  const Comp = as;
  return (
    <Comp
      className={cn(
        narrow ? PAGE_SHELL_NARROW_CLASS : PAGE_SHELL_CLASS,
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
};

export function PageHeader({
  title,
  description,
  actions,
  className,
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
          <p className={PAGE_DESCRIPTION_CLASS}>{description}</p>
        )}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
