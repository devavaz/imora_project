"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { track } from "@/lib/analytics/client";
import {
  Crown,
  Lock,
  Sparkle,
  X,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { pricingHref } from "@/lib/pro/return-path";
import { LOWEST_MONTHLY_AMOUNT } from "@/lib/plans";
import { formatCurrency } from "@/app/pricing/config";
import { cn } from "@/lib/utils";

/**
 * Shared chip sizing — Pro / Free / difficulty / meta badges on cards.
 * (`text-xsmall px-1.5 py-0`). Pass `className` only for rare context overrides.
 */
export const CARD_CHIP =
  "text-xsmall px-1.5 py-0 h-auto min-h-0 leading-none gap-0.5 shrink-0 font-medium tracking-normal";

/** Pricing URL that returns the user to the current page after Back. */
function usePricingHref(): string {
  const pathname = usePathname();
  return pricingHref(pathname || "/home");
}

type Variant = "card" | "page" | "inline";

interface ProPaywallProps {
  title?: string;
  description?: string;
  /** Extra context line, e.g. "Free includes 1 Cambridge full test". */
  freeHint?: string;
  variant?: Variant;
  className?: string;
  onClose?: () => void;
  secondaryHref?: string;
  secondaryLabel?: string;
  /** Use for an in-place free sample (for example, another plate in a map). */
  secondaryOnClick?: () => void;
}

const DEFAULT_TITLE = "This is a Pro feature";
const DEFAULT_DESC =
  "Upgrade to unlock the full library — every Cambridge paper, drill, and vocab deck.";

export function ProPaywall({
  title = DEFAULT_TITLE,
  description = DEFAULT_DESC,
  freeHint,
  variant = "page",
  className,
  onClose,
  secondaryHref = "/tests",
  secondaryLabel = "Browse free tests",
  secondaryOnClick,
}: ProPaywallProps) {
  const pricingUrl = usePricingHref();
  const pathname = usePathname();

  // The paywall is the funnel's hinge: everything before it is activation,
  // everything after is conversion. `title` is what distinguishes one gate
  // from another (AI feedback vs a locked Cambridge paper), so it is the
  // property to break the report down by.
  useEffect(() => {
    track("paywall_viewed", { gate: title, surface: variant, path: pathname });
  }, [title, variant, pathname]);

  if (variant === "inline") {
    return (
      <div
        className={cn(
          "rounded-lg border border-amber-500/25 bg-gradient-to-br from-amber-500/[0.07] to-brand-primary/[0.06] p-4 flex items-start gap-3",
          className,
        )}
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center text-amber-500">
          <Crown className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-sm font-semibold text-foreground">{title}</p>
            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
              {description}
            </p>
            {freeHint && (
              <p className="text-[11px] text-muted-foreground/70 mt-1">{freeHint}</p>
            )}
          </div>
          <Link
            href={pricingUrl}
            className="btn-solid btn-solid-sm inline-flex items-center gap-1.5 px-3.5 text-xs font-bold"
          >
            <Sparkle className="h-3.5 w-3.5" />
            Unlock Pro
          </Link>
        </div>
      </div>
    );
  }

  if (variant === "card") {
    return (
      <div
        className={cn(
          "absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-[inherit] bg-background/80 backdrop-blur-[2px] p-4 text-center",
          className,
        )}
      >
        <div className="flex h-8 w-8 items-center justify-center text-amber-500">
          <Lock className="h-3.5 w-3.5" />
        </div>
        <p className="text-xs font-semibold text-foreground">{title}</p>
        <Link
          href={pricingUrl}
          onClick={(e) => e.stopPropagation()}
          className="btn-solid btn-solid-sm inline-flex items-center gap-1 px-2.5 text-[11px] font-bold"
        >
          <Crown className="h-3 w-3" />
          Pro
        </Link>
      </div>
    );
  }

  // page variant
  return (
    <div
      className={cn(
        "min-h-[60vh] flex items-center justify-center p-6",
        className,
      )}
    >
      <div className="relative w-full max-w-md rounded-2xl bg-card ring-1 ring-foreground/10 shadow-lg p-6 sm:p-8 text-center">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 flex items-center justify-center"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <div className="mx-auto h-12 w-12 rounded-2xl bg-gradient-to-br from-amber-400/20 to-brand-primary/15 text-amber-600 flex items-center justify-center mb-4">
          <Crown className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          {description}
        </p>
        {freeHint && (
          <p className="mt-3 text-xs text-muted-foreground/75 rounded-lg bg-secondary/40 px-3 py-2">
            {freeHint}
          </p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          From {formatCurrency(LOWEST_MONTHLY_AMOUNT)} so&apos;m/month · 7-day refund
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2">
          <Link
            href={pricingUrl}
            className="btn-solid inline-flex items-center justify-center gap-2 px-5 text-sm font-bold"
          >
            <Sparkle className="h-4 w-4" />
            Unlock everything
          </Link>
          {secondaryOnClick ? (
            <button
              type="button"
              onClick={secondaryOnClick}
              className="btn-ghost inline-flex items-center justify-center gap-2 px-5 text-sm font-bold"
            >
              {secondaryLabel}
            </button>
          ) : (
            <Link
              href={secondaryHref}
              className="btn-ghost inline-flex items-center justify-center gap-2 px-5 text-sm font-bold"
            >
              {secondaryLabel}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

/** "Pro" chip — same footprint as outline meta badges on cards. */
export function ProBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        CARD_CHIP,
        "border-transparent bg-transparent text-amber-600 uppercase",
        className,
      )}
    >
      <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden />
      Pro
    </Badge>
  );
}

/** "Free" sample chip — same footprint as ProBadge / card meta badges. */
export function FreeBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        CARD_CHIP,
        "border-transparent bg-transparent text-emerald-600 uppercase",
        className,
      )}
    >
      Free
    </Badge>
  );
}

/**
 * The reel-row chip for a freemium list: Pro-lock on a locked item, Free on
 * the sample, nothing otherwise — the listening/reading drill reels' rule.
 */
export function AccessBadge({ locked, isFree }: { locked: boolean; isFree: boolean }) {
  return locked ? <ProBadge /> : isFree ? <FreeBadge /> : null;
}
