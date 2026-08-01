import { applyReferralDiscount } from "@/lib/referrals/codes";
import { bestDiscount, type DiscountSource } from "@/lib/sale";

export type ModalPlan = "1month" | "3month" | "6month";

export const BASE_MONTHLY_PRICE = 59000;
export const USD_EXCHANGE_RATE = 12500;

/** sessionStorage key for a code entered before sign-in. */
export const PENDING_REFERRAL_KEY = "get9.pendingReferralCode";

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

export const PLAN_PRICES: Record<ModalPlan, { months: number; totalPrice: number }> = {
  "1month": { months: 1, totalPrice: 59000 },
  "3month": { months: 3, totalPrice: 149000 },
  "6month": { months: 6, totalPrice: 249000 },
};

/**
 * Prices for one plan. `discountPct` is the *effective* discount — get it from
 * `planDiscount()` so the running sale and any teacher referral resolve the
 * same way everywhere (they never stack; the bigger one wins).
 */
export function calculatePlanMetrics(planId: ModalPlan, discountPct = 0) {
  const { months, totalPrice: catalogPrice } = PLAN_PRICES[planId];
  const {
    totalPrice,
    discountAmount,
    discountPct: appliedPct,
  } = applyReferralDiscount(catalogPrice, discountPct);
  const regularPrice = BASE_MONTHLY_PRICE * months;
  const savings = regularPrice - totalPrice;
  const monthlyEquivalent = Math.round(totalPrice / months);
  const usdAmount = Math.round(totalPrice / USD_EXCHANGE_RATE);

  return {
    months,
    totalPrice,
    catalogPrice,
    discountAmount,
    discountPct: appliedPct,
    regularPrice,
    savings,
    monthlyEquivalent,
    usdAmount,
    formattedPrice: formatCurrency(totalPrice),
    formattedCatalogPrice: formatCurrency(catalogPrice),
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
