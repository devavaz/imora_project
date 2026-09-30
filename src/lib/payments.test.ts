import { describe, expect, it } from "vitest";
import {
  isKnownPlanId,
  isPlanId,
  isProActive,
  LEGACY_PLANS,
  LOWEST_MONTHLY_AMOUNT,
  LOWEST_PLAN_AMOUNT,
  planInfo,
  PLANS,
  UZS_PER_USD,
} from "./plans";

describe("plans helpers", () => {
  it("validates plan ids", () => {
    expect(isPlanId("1month")).toBe(true);
    expect(isPlanId("3month")).toBe(true);
    expect(isPlanId("12month")).toBe(true);
    expect(isPlanId("fivemonth")).toBe(false);
    expect(isPlanId("constructor")).toBe(false);
    expect(isPlanId(null)).toBe(false);
  });

  it("exposes four plans", () => {
    expect(Object.keys(PLANS)).toEqual(["1month", "3month", "6month", "12month"]);
  });

  it("resolves every plan on sale as known", () => {
    expect(isKnownPlanId("1month")).toBe(true);
    expect(planInfo("1month").durationDays).toBe(30);
    expect(isKnownPlanId("constructor")).toBe(false);
  });

  it("prices the 1-year plan as decided", () => {
    expect(PLANS["12month"]).toMatchObject({
      amount: 449000,
      durationDays: 365,
      months: 12,
      label: "1 Year",
    });
  });

  it("derives the 'from' figures from the plans on sale", () => {
    expect(LOWEST_PLAN_AMOUNT).toBe(PLANS["1month"].amount);
    expect(LOWEST_MONTHLY_AMOUNT).toBe(Math.round(PLANS["12month"].amount / 12));
  });

  it("LS underpayment floor is meaningful for every plan", () => {
    // The webhook rejects payments under 50% of round(amount / UZS_PER_USD)
    // USD. If the rate drifts far enough that a plan rounds to $0, the floor
    // silently stops guarding — pin that it never does.
    for (const [id, { amount }] of Object.entries({ ...PLANS, ...LEGACY_PLANS })) {
      const expectedUsdApprox = Math.round(amount / UZS_PER_USD);
      expect(expectedUsdApprox, `plan ${id}`).toBeGreaterThan(0);
    }
    // Sanity at the reviewed rate: 1month ≈ $5, 12month ≈ $36.
    expect(Math.round(PLANS["1month"].amount / UZS_PER_USD)).toBe(5);
    expect(Math.round(PLANS["3month"].amount / UZS_PER_USD)).toBe(12);
    expect(Math.round(PLANS["12month"].amount / UZS_PER_USD)).toBe(36);
  });

  it("isProActive respects expiry", () => {
    expect(isProActive({ isPro: true, proExpiresAt: "2099-01-01T00:00:00.000Z" })).toBe(true);
    expect(isProActive({ isPro: true, proExpiresAt: "2020-01-01T00:00:00.000Z" })).toBe(false);
    expect(isProActive({ isPro: false })).toBe(false);
    expect(isProActive({ isPro: true })).toBe(true);
  });
});
