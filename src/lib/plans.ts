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

export const PLANS = {
  "1month": { amount: 59000, durationDays: 30, label: "1 Month" },
  "3month": { amount: 149000, durationDays: 90, label: "3 Months" },
  "6month": { amount: 249000, durationDays: 180, label: "6 Months" },
} as const;

export type PlanId = keyof typeof PLANS;

export function isPlanId(plan: unknown): plan is PlanId {
  // Own keys only: `"constructor" in PLANS` is true, and that string reaching
  // `PLANS[plan].durationDays` produces a NaN expiry.
  return typeof plan === "string" && Object.hasOwn(PLANS, plan);
}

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
