/**
 * Site-wide limited-time sale (no I/O — safe on client and server).
 *
 * One config drives everything: the countdown bar in the app shell, the prices
 * on /pricing, the amount in the payment modal + Telegram receipt message, and
 * the amount stamped on the payment order server-side. Never show a discount
 * the checkout doesn't honour — read the sale from here, never hard-code a %.
 *
 * To run a sale: set `enabled: true`, pick `pct`, set `endsAt` to a real
 * instant, and bump `id` (a new id re-shows the bar for people who dismissed
 * the previous one). To stop one early: `enabled: false`.
 */

export type Sale = {
  /** Stable id. Bump it for a new sale so past dismissals don't hide it. */
  id: string;
  /** Off switch that keeps the config around for the next run. */
  enabled: boolean;
  /** Short headline, e.g. "Lock in sale". */
  label: string;
  /** Percent off catalog prices. Capped at MAX_DISCOUNT_PCT. */
  pct: number;
  /** ISO instant the sale ends. Inactive everywhere after this. */
  endsAt: string;
  /** Optional ISO instant the sale starts (omit to run from deploy). */
  startsAt?: string;
};

/**
 * Off while the 50% launch offer runs. That offer lives in the price table
 * itself (`pricing/config.ts` — list price vs charged price), so a timed sale
 * on top would discount below the price /pricing promises. Re-enable with a
 * fresh id only if the launch anchor is retired first.
 */
export const SALE: Sale = {
  id: "lock-in-2026-08",
  enabled: false,
  label: "Lock in sale",
  pct: 25,
  endsAt: "2026-08-09T19:00:00.000Z", // 2026-08-10 00:00 Tashkent (UTC+5)
};

/** Hard ceiling — mirrors the cap in applyReferralDiscount. */
export const MAX_DISCOUNT_PCT = 50;

export type DiscountSource = "sale" | "referral" | "none";

/** Clamp any percent to a payable 0…MAX_DISCOUNT_PCT integer. */
export function clampDiscountPct(pct: unknown): number {
  const n = typeof pct === "number" && Number.isFinite(pct) ? Math.round(pct) : 0;
  return Math.min(MAX_DISCOUNT_PCT, Math.max(0, n));
}

/** The given sale if it is enabled and `now` falls inside its window. */
export function resolveSale(
  sale: Sale | null | undefined,
  now: number,
): Sale | null {
  if (!sale?.enabled) return null;
  if (clampDiscountPct(sale.pct) <= 0) return null;

  const ends = Date.parse(sale.endsAt);
  if (Number.isNaN(ends) || now >= ends) return null;

  if (sale.startsAt) {
    const starts = Date.parse(sale.startsAt);
    if (Number.isNaN(starts) || now < starts) return null;
  }

  return sale;
}

/**
 * Sale and teacher referral don't stack — the bigger one wins, so a student
 * never pays more than either offer promised on its own. Ties go to the sale:
 * it needs no code and applies to everyone.
 */
export function pickDiscount(opts: {
  salePct?: number;
  referralPct?: number;
}): { pct: number; source: DiscountSource } {
  const salePct = clampDiscountPct(opts.salePct);
  const referralPct = clampDiscountPct(opts.referralPct);

  if (salePct <= 0 && referralPct <= 0) return { pct: 0, source: "none" };
  return salePct >= referralPct
    ? { pct: salePct, source: "sale" }
    : { pct: referralPct, source: "referral" };
}

/**
 * Public / marketing surfaces that price the sale themselves (or must stay
 * calm), plus the timed exam shells where a promo bar would be a distraction.
 */
const SALE_BAR_HIDDEN_EXACT = new Set([
  "/",
  "/login",
  "/pricing",
  "/partners",
  "/admin",
  "/privacy",
  "/terms",
  "/refund-policy",
  "/profile/about",
  "/onboarding-preview",
]);

const SALE_BAR_HIDDEN_PREFIX = ["/pricing/", "/auth/", "/admin/"];

/** True if the promo bar may render on this in-app path. */
export function showsSaleBar(pathname: string | null | undefined): boolean {
  if (!pathname) return false;

  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (SALE_BAR_HIDDEN_EXACT.has(path)) return false;
  if (SALE_BAR_HIDDEN_PREFIX.some((p) => path.startsWith(p))) return false;

  // Full exam runs (/tests/<skill>/<book>/<test>) — never interrupt a timed test.
  const segments = path.split("/").filter(Boolean);
  if (segments[0] === "tests" && segments.length >= 4) return false;

  return true;
}

export type CountdownPart = { value: string; unit: "d" | "h" | "m" | "s" };

/**
 * Countdown split into value/unit pairs so a promo bar can dim the units.
 * Under a day → 23h 46m 03s (seconds tick). A day or more → 6d 23h 46m.
 */
export function countdownParts(msRemaining: number): CountdownPart[] {
  const total = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  if (days > 0) {
    return [
      { value: String(days), unit: "d" },
      { value: pad(hours), unit: "h" },
      { value: pad(minutes), unit: "m" },
    ];
  }
  return [
    { value: pad(hours), unit: "h" },
    { value: pad(minutes), unit: "m" },
    { value: pad(seconds), unit: "s" },
  ];
}

/** Flat countdown text, e.g. "23h 46m 03s" — for labels and prose. */
export function formatCountdown(msRemaining: number): string {
  return countdownParts(msRemaining)
    .map((p) => `${p.value}${p.unit}`)
    .join(" ");
}

/* ─── Bound to the shipped SALE config ──────────────────────────────────── */

/** The live sale right now, or null when nothing is running. */
export function activeSale(now: number = Date.now()): Sale | null {
  return resolveSale(SALE, now);
}

/** Percent off from the sale alone (0 when no sale is running). */
export function saleDiscountPct(now: number = Date.now()): number {
  const sale = activeSale(now);
  return sale ? clampDiscountPct(sale.pct) : 0;
}

/** Milliseconds left in the sale (0 once it has ended). */
export function saleTimeLeftMs(now: number = Date.now()): number {
  const sale = activeSale(now);
  if (!sale) return 0;
  return Math.max(0, Date.parse(sale.endsAt) - now);
}

/** Effective discount for a checkout, taking any teacher referral into account. */
export function bestDiscount(opts?: {
  referralPct?: number;
  now?: number;
}): { pct: number; source: DiscountSource; sale: Sale | null } {
  const now = opts?.now ?? Date.now();
  const sale = activeSale(now);
  const { pct, source } = pickDiscount({
    salePct: sale ? sale.pct : 0,
    referralPct: opts?.referralPct,
  });
  return { pct, source, sale };
}
