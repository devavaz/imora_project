import { applyReferralDiscount } from "@/lib/referrals/codes";
import { bestDiscount, type DiscountSource } from "@/lib/sale";

export type ModalPlan = "1month" | "3month" | "6month";

export const BASE_MONTHLY_PRICE = 59000;
export const USD_EXCHANGE_RATE = 12500;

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
 * strike through. Keep the pair at exactly LAUNCH_OFF_PCT apart — the page
 * derives the percentage from the numbers, it never hard-codes "50%".
 */
export const LAUNCH_OFF_PCT = 50;

export const PLAN_PRICES: Record<
  ModalPlan,
  { months: number; totalPrice: number; listPrice: number }
> = {
  "1month": { months: 1, totalPrice: 59000, listPrice: 118000 },
  "3month": { months: 3, totalPrice: 149000, listPrice: 298000 },
  "6month": { months: 6, totalPrice: 249000, listPrice: 498000 },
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
  const regularPrice = BASE_MONTHLY_PRICE * months;
  const savings = regularPrice - totalPrice;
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
    regularPrice,
    savings,
    listSavings,
    offListPct,
    monthlyEquivalent,
    usdAmount,
    formattedPrice: formatCurrency(totalPrice),
    formattedCatalogPrice: formatCurrency(catalogPrice),
    formattedListPrice: formatCurrency(listPrice),
    formattedListSavings: formatCurrency(listSavings),
    formattedMonthly: formatCurrency(monthlyEquivalent),
    formattedSavings: formatCurrency(savings),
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
