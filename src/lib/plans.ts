/**
 * Plan catalog + Pro entitlement helpers (no I/O).
 * Safe to import from client and unit tests.
 */

/**
 * Rough UZS→USD rate used ONLY by the LemonSqueezy webhook's underpayment
 * floor (reject payments under 50% of the expected USD price). Not a display
 * rate. Revisit when the som moves meaningfully.
 * Last reviewed: 2026-08-20 (~12,500 UZS/USD).
 */
export const UZS_PER_USD = 12500;

/**
 * Plans on sale — what the pricing page shows and create-order accepts.
 * `months` is the length as sold (per-month figures divide by it);
 * `durationDays` is what an activation actually grants.
 */
export const PLANS = {
  "1month": { amount: 59000, durationDays: 30, months: 1, label: "1 Month" },
  "3month": { amount: 149000, durationDays: 90, months: 3, label: "3 Months" },
  "6month": { amount: 249000, durationDays: 180, months: 6, label: "6 Months" },
  "12month": { amount: 449000, durationDays: 365, months: 12, label: "1 Year" },
} as const;

/**
 * Plans no longer sold that still have to resolve: profiles carry the id
 * until they expire, and an order created before a plan came off sale can
 * still be paid and must activate. Never offered to a buyer. Empty today —
 * move an entry here from PLANS when a length comes off sale.
 */
export const LEGACY_PLANS: Record<
  never,
  { amount: number; durationDays: number; months: number; label: string }
> = {};

export type PlanId = keyof typeof PLANS;
export type LegacyPlanId = keyof typeof LEGACY_PLANS;
/** Any plan id a payment or profile may legitimately carry. */
export type KnownPlanId = PlanId | LegacyPlanId;

/** True only for plans on sale. */
export function isPlanId(plan: unknown): plan is PlanId {
  // Own keys only: `"constructor" in PLANS` is true, and that string reaching
  // `PLANS[plan].durationDays` produces a NaN expiry.
  return typeof plan === "string" && Object.hasOwn(PLANS, plan);
}

/** On sale or retired — for activating existing orders and labelling profiles. */
export function isKnownPlanId(plan: unknown): plan is KnownPlanId {
  return (
    isPlanId(plan) ||
    (typeof plan === "string" && Object.hasOwn(LEGACY_PLANS, plan))
  );
}

export function planInfo(plan: KnownPlanId) {
  return isPlanId(plan) ? PLANS[plan] : LEGACY_PLANS[plan];
}

/** Cheapest plan on sale, in so'm — the "from" figure. */
export const LOWEST_PLAN_AMOUNT = Math.min(
  ...Object.values(PLANS).map((p) => p.amount),
);

/** Lowest per-month price on sale (the 1-year plan), rounded to the so'm. */
export const LOWEST_MONTHLY_AMOUNT = Math.min(
  ...Object.values(PLANS).map((p) => Math.round(p.amount / p.months)),
);

/**
 * Authoritative Pro check. Expired subs are not Pro even if isPro was left true.
 * Legacy profiles with isPro and no expiry remain active.
 */
export function isProActive(
  profile?: {
    isPro?: unknown;
    proExpiresAt?: unknown;
  } | null,
): boolean {
  if (!profile || profile.isPro !== true) return false;
  if (typeof profile.proExpiresAt !== "string" || !profile.proExpiresAt) {
    return true;
  }
  const exp = Date.parse(profile.proExpiresAt);
  if (Number.isNaN(exp)) return false;
  return exp > Date.now();
}
