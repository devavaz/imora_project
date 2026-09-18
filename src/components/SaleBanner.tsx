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
import { CaretRight, Tag, X } from "@phosphor-icons/react";

import { usePro } from "@/hooks/usePro";
import { useSaleCountdown } from "@/hooks/useSaleCountdown";
import { isFullBleedPath, showsSaleBar, type CountdownPart } from "@/lib/sale";
import { pricingHref } from "@/lib/pro/return-path";
import { track } from "@/lib/analytics/client";

/** Dismissals are per sale — a new one shows the bar again. */
const SALE_DISMISS_KEY = "imora.saleDismissed";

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
  /** Fired on the CTA. The bar shipped for a year with no event on it at
   *  all, so whether a sale is worth a strip of the page was unknowable. */
  onCtaClick?: () => void;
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
  onCtaClick,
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

         ── The ground is the rail's, and it is defined in one place ──────────
         It began as `bg-gradient-to-r from-primary to-primary-hover`, a flat
         chartreuse ramp, and was the last piece of top-level chrome still
         painted in the brand green. That failed twice over: two near-adjacent
         grounds in different hues (acid green meeting the teal rail at a hard
         vertical seam at x = --rail), and white on #6db802 is 2.47:1 — a
         documented brand exception taken on the logo and on buttons, but this
         strip sets 12-13px type with a ticking countdown in it, which is the
         size and the motion where 2.47:1 hurts most.

         It is `--promo-bar-bg` now, which is `--rail-bg`: the bar across the
         top and the rail down the left are one L-shaped surface in one
         colour, no seam to place, and white on it is 8.31:1. Every colour
         this component uses is a `--promo-bar-*` token and there is not a hex
         anywhere below — ground, ink and pill are one decision, and a hex
         copied into a className is how such a set drifts apart.

         Those tokens have to *exist*, which is the bug this pass fixed: they
         were read here and declared nowhere, and `bg-[var(--undefined)]` is
         not a fallback to something sensible, it is an invalid declaration.
         The bar shipped with no ground, dark ink on the dashboard, and a CTA
         pill with no fill under its white type. They live next to the rail
         tokens in globals.css, which is where the ground they borrow lives.

         The landing is the one surface that departs from this, and by
         construction rather than by care: `:root:has(.imora-landing)
         .promo-bar` replaces `background` outright with the hero's veil
         gradient and re-declares `--promo-bar-fg`, so everything below —
         icon, countdown units, dismiss cross — follows the landing without
         knowing the landing exists. */
      className={`promo-bar relative bg-[var(--promo-bar-bg)] text-[var(--promo-bar-fg)] ${isFullScreen ? "w-screen rail-escape" : "w-full"}`}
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
                <span className="ml-px text-[0.82em] font-semibold opacity-85">
                  {part.unit}
                </span>
              </span>
            ))}
          </span>
        )}

        <Link
          href={href}
          onClick={onCtaClick}
          /* `promo-bar__cta` is the second styling hook, and it exists for the
             same reason as `promo-bar`: a surface restyles the pill without
             this component learning which surfaces exist. The landing uses it
             to demote the pill to a ghost — see `.imora-landing` in
             globals.css.

             The pill is the bar turned inside out: the ground's colour becomes
             its ink and the ink becomes its fill. On a dark strip the white
             chip is the only bright thing in view and needs no help being
             found, which is the rule this keeps — the thing you press is the
             highest-contrast mark on the row (8.31:1 against the ground, the
             same again for the type inside it).

             It reads its own pair rather than borrowing `--promo-bar-fg` for
             the fill. That shortcut held only while the ink was dark: with
             white ink it would have painted a white chip and left the white
             type on it invisible. */
          className="promo-bar__cta inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--promo-bar-pill-bg)] px-3 py-1 text-[12.5px] font-bold text-[var(--promo-bar-pill-fg)] shadow-[0_1px_2px_rgba(15,23,42,0.12)] transition-transform hover:scale-[1.03] active:scale-100 max-sm:px-2.5 max-sm:text-[11.5px]"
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
        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full opacity-70 transition hover:bg-[var(--promo-bar-wash)] hover:opacity-100 sm:right-3"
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
  onCtaClick?: () => void;
};

/**
 * Presentational sale bar — exported so design previews can render it directly.
 *
 * Carries no colour of its own: ground, ink and pill all come from `PromoBar`,
 * which reads the `--promo-bar-*` tokens. That is deliberate — the strip's
 * colour stays one decision in one place, wherever it is rendered from, so a
 * preview cannot sign off a bar the app does not ship.
 */
export function SaleBar({
  label,
  pct,
  parts,
  countdown,
  href,
  onDismiss,
  isFullScreen,
  onCtaClick,
}: SaleBarProps) {
  return (
    <PromoBar
      icon={
        /* It takes the ink, not `--rail-accent`. The rail's lime clears the
           graphic 3:1 bar on this teal (4.53:1), so the objection is not
           contrast — it is that a lime glyph would be the only coloured mark
           in a row of white type and reads as a second accent competing with
           the pill. Taking the ink puts it at the same 8.31:1 as the words
           beside it and, being a token, it follows the ground onto the
           landing's sky without a rule of its own. */
        <Tag size={15} weight="fill" className="shrink-0 max-sm:hidden" />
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
      onCtaClick={onCtaClick}
    />
  );
}

/**
 * Site-wide top bar (app shell, above the page).
 *
 * One audience only: a reader who has not bought Pro, and only while the sale
 * in `lib/sale.ts` is running. `pct` on the bar is the advertised cut;
 * checkout only drops further when that sale's `checkoutPct` is set (the
 * launch announcement keeps it at 0).
 *
 * A Pro account never sees this strip. It used to carry them a nudge —
 * renewal, the closing leaderboard, today's unspent AI gradings — and that is
 * gone: the top of every page is the most expensive row in the app, and
 * spending it on somebody who has already paid buys nothing. Their page now
 * starts at its own first line.
 *
 * `?salebar=1` forces the bar for review (never changes prices).
 */
function SaleBannerContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const forceSale = searchParams?.get("salebar") === "1";
  const { isPro, loading } = usePro();
  const { sale, countdown, parts, now } = useSaleCountdown();
  const storedSaleId = useSyncExternalStore(
    subscribeToDismissal,
    () => readKey(SALE_DISMISS_KEY),
    dismissedServerSnapshot,
  );
  const [dismissedSale, setDismissedSale] = useState(false);

  if (now === 0) return null;
  if (!showsSaleBar(pathname) && !forceSale) return null;
  if (loading && !forceSale) return null;

  const isFullScreen = isFullBleedPath(pathname);

  const showSale =
    !!sale && (forceSale || (!isPro && !dismissedSale && storedSaleId !== sale.id));

  if (showSale && sale) {
    return (
      <SaleBar
        label={sale.label}
        pct={sale.pct}
        parts={parts}
        countdown={countdown}
        href={pricingHref(pathname)}
        onCtaClick={() => track("promo_bar_clicked", { bar: "sale", rung: sale.id })}
        onDismiss={() => {
          setDismissedSale(true);
          writeKey(SALE_DISMISS_KEY, sale.id);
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
