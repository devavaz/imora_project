import { applyReferralDiscount } from "@/lib/referrals/codes";
import { bestDiscount, type DiscountSource } from "@/lib/sale";

export type ModalPlan = "1month" | "3month" | "6month" | "12month";

const USD_EXCHANGE_RATE = 12500;

/** sessionStorage key for a code entered before sign-in. */
export const PENDING_REFERRAL_KEY = "imora.pendingReferralCode";

/**
 * "249 000" — space-grouped so'm.
 *
 * Formats via en-US (comma grouping in every ICU build) and swaps in a plain
 * space: uz-UZ grouping differs between Node and browser ICU, which showed up
 * as a hydration mismatch on every SSR'd price.
 */
export function formatCurrency(amount: number) {
  return Math.round(amount).toLocaleString("en-US").replace(/,/g, " ");
}

/**
 * Launch offer. `totalPrice` is what a student actually pays (and what the
 * UzCard transfer + order record use); `listPrice` is the pre-offer anchor we
 * strike through. The anchor is derived from the price, never typed: the
 * price over (1 − LAUNCH_OFF_PCT), rounded to the thousand so'm, which keeps
 * every card's "−N%" at exactly LAUNCH_OFF_PCT. The page derives the
 * percentage from the numbers, it never hard-codes it.
 */
export const LAUNCH_OFF_PCT = 70;

function launchListPrice(totalPrice: number) {
  return Math.round(totalPrice / (1 - LAUNCH_OFF_PCT / 100) / 1000) * 1000;
}

function planPrice(months: number, totalPrice: number) {
  return { months, totalPrice, listPrice: launchListPrice(totalPrice) };
}

export const PLAN_PRICES: Record<
  ModalPlan,
  { months: number; totalPrice: number; listPrice: number }
> = {
  "1month": planPrice(1, 59000),
  "3month": planPrice(3, 149000),
  "6month": planPrice(6, 249000),
  "12month": planPrice(12, 449000),
};

/**
 * Prices for one plan. `discountPct` is the *effective* discount — get it from
 * `planDiscount()` so the running sale and any teacher referral resolve the
 * same way everywhere (they never stack; the bigger one wins).
 */
export function calculatePlanMetrics(planId: ModalPlan, discountPct = 0) {
  const { months, totalPrice: catalogPrice, listPrice } = PLAN_PRICES[planId];
  const {
    totalPrice,
    discountAmount,
    discountPct: appliedPct,
  } = applyReferralDiscount(catalogPrice, discountPct);
  const monthlyEquivalent = Math.round(totalPrice / months);
  const usdAmount = Math.round(totalPrice / USD_EXCHANGE_RATE);
  // Off the list anchor, measured against what is actually charged — a teacher
  // code on top of the launch offer shows as a deeper cut, not a second one.
  const listSavings = Math.max(0, listPrice - totalPrice);
  const offListPct = listPrice > 0 ? Math.round((listSavings / listPrice) * 100) : 0;

  return {
    months,
    totalPrice,
    catalogPrice,
    listPrice,
    discountAmount,
    discountPct: appliedPct,
    listSavings,
    offListPct,
    monthlyEquivalent,
    usdAmount,
    formattedPrice: formatCurrency(totalPrice),
    formattedCatalogPrice: formatCurrency(catalogPrice),
    formattedListPrice: formatCurrency(listPrice),
    formattedListSavings: formatCurrency(listSavings),
    formattedMonthly: formatCurrency(monthlyEquivalent),
  };
}

/** Effective checkout discount: running sale vs teacher referral, bigger wins. */
export function planDiscount(referralPct?: number | null): {
  pct: number;
  source: DiscountSource;
  saleLabel: string | null;
} {
  const { pct, source, sale } = bestDiscount({ referralPct: referralPct ?? 0 });
  return { pct, source, saleLabel: sale?.label ?? null };
}
