"use client";

import { Suspense, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Tag, CaretRight, X } from "@phosphor-icons/react";

import { usePro } from "@/hooks/usePro";
import { useSaleCountdown } from "@/hooks/useSaleCountdown";
import { showsSaleBar, type CountdownPart } from "@/lib/sale";
import { pricingHref } from "@/lib/pro/return-path";

/** Dismissals are per sale id — a new sale shows the bar again. */
const DISMISS_KEY = "get9.saleDismissed";

function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISS_KEY);
  } catch {
    return null; // private mode
  }
}

/** Read localStorage after hydration only — the server snapshot is always null. */
const subscribeToDismissal = () => () => {};
const dismissedServerSnapshot = () => null;

type SaleBarProps = {
  label: string;
  pct: number;
  /** Countdown as value/unit pairs so the units can be dimmed. */
  parts: CountdownPart[];
  /** Flat countdown text for the screen-reader label. */
  countdown: string;
  href: string;
  onDismiss: () => void;
  isFullScreen?: boolean;
};

/**
 * Presentational bar — exported so design previews can render it directly.
 *
 * Solid brand green with a white CTA pill: unmistakably get9, and the white pill
 * keeps the call to action readable against it.
 */
export function SaleBar({
  label,
  pct,
  parts,
  countdown,
  href,
  onDismiss,
  isFullScreen,
}: SaleBarProps) {
  return (
    <div className={`relative bg-gradient-to-r from-primary to-primary-hover text-white ${isFullScreen ? "w-screen min-[901px]:-ml-[180px]" : "w-full"}`}>
      <div className="mx-auto flex max-w-5xl items-center justify-center gap-2.5 px-10 py-2 sm:gap-3.5 sm:px-12">
        <Tag
          size={15}
          weight="fill"
          className="shrink-0 text-white/80 max-sm:hidden"
        />

        <p className="min-w-0 truncate text-[13px] font-semibold max-sm:text-[12px]">
          <span className="max-sm:hidden">{label} </span>
          <span className="font-black">{pct}% off</span>
        </p>

        {/* Screen readers get one calm label instead of a per-second tick. */}
        <span
          className="flex shrink-0 items-baseline gap-1 tabular-nums text-[13px] font-bold max-sm:text-[12px]"
          aria-label={`Sale ends in ${countdown}`}
        >
          {parts.map((part) => (
            <span key={part.unit}>
              {part.value}
              <span className="ml-px text-[0.82em] font-semibold text-white/65">
                {part.unit}
              </span>
            </span>
          ))}
        </span>

        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-[12.5px] font-black text-primary-hover shadow-[0_1px_2px_rgba(15,23,42,0.12)] transition-transform hover:scale-[1.03] active:scale-100 max-sm:px-2.5 max-sm:text-[11.5px]"
        >
          <span className="max-sm:hidden">Get {pct}% off</span>
          <span className="sm:hidden">Get Pro</span>
          <CaretRight size={12} weight="bold" className="shrink-0" />
        </Link>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss sale banner"
        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/20 hover:text-white sm:right-3"
      >
        <X size={13} weight="bold" />
      </button>
    </div>
  );
}

/**
 * Site-wide limited-time sale bar (app shell, above the page).
 *
 * Renders only for non-Pro users while a sale in `lib/sale.ts` is running — the
 * same config that discounts /pricing and the payment modal, so the percent
 * here is always the percent charged. Sits in the body flow to the right of the
 * fixed sidebar and scrolls away with the page.
 *
 * Add `?salebar=1` to any in-app URL to see it while signed in as Pro/admin or
 * after dismissing it (review aid — it never changes what anyone is charged).
 */
function SaleBannerContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const force = searchParams?.get("salebar") === "1";
  const { isPro, loading } = usePro();
  const { sale, countdown, parts } = useSaleCountdown();
  const storedDismissedId = useSyncExternalStore(
    subscribeToDismissal,
    readDismissed,
    dismissedServerSnapshot,
  );
  const [dismissedNow, setDismissedNow] = useState(false);

  if (!sale) return null;
  if (!force && (loading || isPro)) return null;
  if (!force && (dismissedNow || storedDismissedId === sale.id)) return null;
  if (!showsSaleBar(pathname)) return null;

  const dismiss = () => {
    setDismissedNow(true);
    try {
      localStorage.setItem(DISMISS_KEY, sale.id);
    } catch {
      /* private mode — bar comes back next load */
    }
  };

  const isLessonPage = /^\/courses\/[^/]+\/[^/]+\/[^/]+$/.test(pathname ?? "");

  return (
    <SaleBar
      label={sale.label}
      pct={sale.pct}
      parts={parts}
      countdown={countdown}
      href={pricingHref(pathname)}
      onDismiss={dismiss}
      isFullScreen={isLessonPage}
    />
  );
}

/** useSearchParams needs a boundary — the bar renders from the root layout. */
export default function SaleBanner() {
  return (
    <Suspense fallback={null}>
      <SaleBannerContent />
    </Suspense>
  );
}
