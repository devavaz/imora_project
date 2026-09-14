"use client";

import {
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  CalendarBlank,
  CalendarCheck,
  CaretRight,
  Crown,
  Tag,
  X,
} from "@phosphor-icons/react";

import { usePro } from "@/hooks/usePro";
import { useSaleCountdown } from "@/hooks/useSaleCountdown";
import {
  countdownParts,
  formatCountdown,
  isFullBleedPath,
  showsSaleBar,
  type CountdownPart,
} from "@/lib/sale";
import { pickProNudge, type ProNudge } from "@/lib/pro-nudge";
import { pricingHref } from "@/lib/pro/return-path";

/** Dismissals are per sale / nudge id — a new one shows the bar again. */
const SALE_DISMISS_KEY = "imora.saleDismissed";
const PRO_DISMISS_KEY = "imora.proBarDismissed";

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // private mode
  }
}

function writeKey(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode — bar comes back next load */
  }
}

/** Read localStorage after hydration only — the server snapshot is always null. */
const subscribeToDismissal = () => () => {};
const dismissedServerSnapshot = () => null;

type PromoBarProps = {
  icon: ReactNode;
  label: ReactNode;
  parts?: CountdownPart[];
  countdown?: string;
  cta: string;
  ctaShort?: string;
  href: string;
  onDismiss: () => void;
  dismissLabel: string;
  isFullScreen?: boolean;
};

function PromoBar({
  icon,
  label,
  parts,
  countdown,
  cta,
  ctaShort,
  href,
  onDismiss,
  dismissLabel,
  isFullScreen,
}: PromoBarProps) {
  const barRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const sync = () => {
      document.documentElement.style.setProperty("--promo-bar-h", `${el.offsetHeight}px`);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--promo-bar-h");
    };
  }, []);

  return (
    <div
      ref={barRef}
      /* `promo-bar` is a styling hook, not a style: it carries no rules of its
         own here and exists so a surface can restyle the bar without this
         component learning which surfaces exist. The landing page uses it to
         lay the bar on the hero's sky — see `.imora-landing` in globals.css.

         ── The ground is the rail's, not the brand's ──────────────────────────
         This was `bg-gradient-to-r from-primary to-primary-hover` — a flat
         chartreuse ramp — and it was the last piece of top-level chrome still
         painted in the brand green. The app has exactly one chrome ground now,
         `--rail-bg`, and the bar butts straight into it: the rail runs down the
         left, the bar runs across the top, and at the corner they meet. Two
         near-adjacent grounds in different hues is the pairing the rail's own
         note in globals.css warns to watch, and here it was unresolved — acid
         green against teal, with a hard vertical seam at x = --rail.

         Same token, so the two are one L-shaped surface. The rail's own 1px
         `--rail-edge` still runs up the join, which is right — it is the rail's
         edge, and it now reads as a fold in one colour rather than as the
         boundary between two hues. Change the ground there and this moves with
         it, which is the point of reading the variable rather than copying
         #1f5560 down here.

         It is also the contrast fix. White on #6db802 is 2.47:1 — a documented
         brand exception taken on the logo and on buttons, but this strip sets
         12-13px type and a ticking countdown in it, which is the size and the
         motion where 2.47:1 hurts most. On the rail's ground the same white is
         7.8:1. Nothing about `--color-primary` changed; the bar simply stopped
         being a green surface. */
      className={`promo-bar relative bg-[var(--rail-bg)] text-white ${isFullScreen ? "w-screen rail-escape" : "w-full"}`}
    >
      <div className="mx-auto flex max-w-5xl items-center justify-center gap-2.5 px-10 py-2 sm:gap-3.5 sm:px-12">
        {icon}

        <p className="min-w-0 truncate text-[13px] font-semibold max-sm:text-[12px]">
          {label}
        </p>

        {parts && countdown && (
          <span
            className="flex shrink-0 items-baseline gap-1 tabular-nums text-[13px] font-bold max-sm:text-[12px]"
            aria-label={countdown}
          >
            {parts.map((part) => (
              <span key={part.unit}>
                {part.value}
                <span className="ml-px text-[0.82em] font-semibold text-white/90">
                  {part.unit}
                </span>
              </span>
            ))}
          </span>
        )}

        <Link
          href={href}
          /* `promo-bar__cta` is the second styling hook, and it exists for the
             same reason as `promo-bar`: a surface restyles the pill without
             this component learning which surfaces exist. The landing uses it
             to demote the pill to a ghost — see `.imora-landing` in
             globals.css. */
          className="promo-bar__cta inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-[12.5px] font-black text-primary-hover shadow-[0_1px_2px_rgba(15,23,42,0.12)] transition-transform hover:scale-[1.03] active:scale-100 max-sm:px-2.5 max-sm:text-[11.5px]"
        >
          <span className="max-sm:hidden">{cta}</span>
          <span className="sm:hidden">{ctaShort ?? cta}</span>
          <CaretRight size={12} weight="bold" className="shrink-0" />
        </Link>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label={dismissLabel}
        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/20 hover:text-white sm:right-3"
      >
        <X size={13} weight="bold" />
      </button>
    </div>
  );
}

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
 * Presentational sale bar — exported so design previews can render it directly.
 *
 * The rail's teal ground with a white CTA pill. On a green bar the white pill
 * was one bright thing among several and had to shout to be found; on chrome
 * it is the only bright thing on the strip, so the sale reads louder for
 * having given up the colour.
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
    <PromoBar
      icon={
        /* The rail's accent, on the rail's ground, under the rail's own rule:
           `--rail-accent` is graphic-only at the 3:1 threshold and never text.
           A filled tag at 15px is exactly that, and it measures 4.50:1 here —
           the ground is bare rather than the active fill the 3.43:1 in
           globals.css is quoted against. It is also the one warm note left on
           a strip that stopped being green, which is what keeps the bar
           reading as ours. */
        <Tag
          size={15}
          weight="fill"
          className="shrink-0 text-[var(--rail-accent)] max-sm:hidden"
        />
      }
      label={
        <>
          <span className="max-sm:hidden">{label} </span>
          <span className="font-black">{pct}% off</span>
        </>
      }
      parts={parts}
      countdown={`Sale ends in ${countdown}`}
      cta={`Get ${pct}% off`}
      ctaShort="Get Pro"
      href={href}
      onDismiss={onDismiss}
      dismissLabel="Dismiss sale banner"
      isFullScreen={isFullScreen}
    />
  );
}

function ProBar({
  nudge,
  onDismiss,
  isFullScreen,
}: {
  nudge: ProNudge;
  onDismiss: () => void;
  isFullScreen?: boolean;
}) {
  const Icon =
    nudge.kind === "renew"
      ? Crown
      : nudge.kind === "exam"
        ? CalendarCheck
        : CalendarBlank;
  const parts = nudge.msLeft != null ? countdownParts(nudge.msLeft) : undefined;
  const countdown =
    nudge.msLeft != null ? `Ends in ${formatCountdown(nudge.msLeft)}` : undefined;

  return (
    <PromoBar
      icon={
        /* Same accent as the sale bar's tag — one strip, one graphic colour. */
        <Icon
          size={15}
          weight="fill"
          className="shrink-0 text-[var(--rail-accent)] max-sm:hidden"
        />
      }
      label={
        <>
          <span>{nudge.label}</span>
          {nudge.emphasis && (
            <>
              {" "}
              <span className="font-black">{nudge.emphasis}</span>
            </>
          )}
        </>
      }
      parts={parts}
      countdown={countdown}
      cta={nudge.cta}
      href={nudge.href}
      onDismiss={onDismiss}
      dismissLabel="Dismiss banner"
      isFullScreen={isFullScreen}
    />
  );
}

/**
 * Site-wide top bar (app shell, above the page).
 *
 * Non-Pro: the sale in `lib/sale.ts` while it is running. `pct` on the bar is
 * the advertised cut; checkout only drops further when that sale's
 * `checkoutPct` is set (the launch announcement keeps it at 0).
 *
 * Pro: exam countdown, or renew when the sub is inside two weeks.
 *
 * `?salebar=1` / `?probar=1` force each bar for review (never changes prices).
 */
function SaleBannerContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const forceSale = searchParams?.get("salebar") === "1";
  const forcePro = searchParams?.get("probar") === "1";
  const { isPro, loading, profile } = usePro();
  const { sale, countdown, parts, now } = useSaleCountdown();
  const storedSaleId = useSyncExternalStore(
    subscribeToDismissal,
    () => readKey(SALE_DISMISS_KEY),
    dismissedServerSnapshot,
  );
  const storedProId = useSyncExternalStore(
    subscribeToDismissal,
    () => readKey(PRO_DISMISS_KEY),
    dismissedServerSnapshot,
  );
  const [dismissedSale, setDismissedSale] = useState(false);
  const [dismissedPro, setDismissedPro] = useState(false);

  const nudge =
    pickProNudge(
      profile as { satTestDate?: unknown; proExpiresAt?: unknown } | null,
      now,
    ) ??
    (forcePro
      ? {
          id: "preview",
          kind: "exam" as const,
          label: "IELTS in",
          emphasis: "23 days",
          cta: "Open plan",
          href: "/planner",
        }
      : null);

  if (now === 0) return null;
  if (!showsSaleBar(pathname) && !forceSale && !forcePro) return null;
  if (loading && !forceSale && !forcePro) return null;

  const isFullScreen = isFullBleedPath(pathname);

  const showSale =
    !!sale &&
    (forceSale ||
      (!forcePro &&
        !isPro &&
        !dismissedSale &&
        storedSaleId !== sale.id));

  if (showSale && sale) {
    return (
      <SaleBar
        label={sale.label}
        pct={sale.pct}
        parts={parts}
        countdown={countdown}
        href={pricingHref(pathname)}
        onDismiss={() => {
          setDismissedSale(true);
          writeKey(SALE_DISMISS_KEY, sale.id);
        }}
        isFullScreen={isFullScreen}
      />
    );
  }

  const showPro =
    !!nudge &&
    (forcePro ||
      (isPro && !dismissedPro && storedProId !== nudge.id));

  if (showPro && nudge) {
    return (
      <ProBar
        nudge={nudge}
        onDismiss={() => {
          setDismissedPro(true);
          writeKey(PRO_DISMISS_KEY, nudge.id);
        }}
        isFullScreen={isFullScreen}
      />
    );
  }

  return null;
}

/** useSearchParams needs a boundary — the bar renders from the root layout. */
export default function SaleBanner() {
  return (
    <Suspense fallback={null}>
      <SaleBannerContent />
    </Suspense>
  );
}
