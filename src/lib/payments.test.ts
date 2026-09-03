import { describe, expect, it } from "vitest";
import { isPlanId, isProActive, PLANS, UZS_PER_USD } from "./plans";

describe("plans helpers", () => {
  it("validates plan ids", () => {
    expect(isPlanId("1month")).toBe(true);
    expect(isPlanId("fivemonth")).toBe(false);
    expect(isPlanId("constructor")).toBe(false);
    expect(isPlanId(null)).toBe(false);
  });

  it("exposes three plans", () => {
    expect(Object.keys(PLANS)).toEqual(["1month", "3month", "6month"]);
  });

  it("LS underpayment floor is meaningful for every plan", () => {
    // The webhook rejects payments under 50% of round(amount / UZS_PER_USD)
    // USD. If the rate drifts far enough that a plan rounds to $0, the floor
    // silently stops guarding — pin that it never does.
    for (const [id, { amount }] of Object.entries(PLANS)) {
      const expectedUsdApprox = Math.round(amount / UZS_PER_USD);
      expect(expectedUsdApprox, `plan ${id}`).toBeGreaterThan(0);
    }
    // Sanity: 1month ≈ $5 at the reviewed rate.
    expect(Math.round(PLANS["1month"].amount / UZS_PER_USD)).toBe(5);
  });

  it("isProActive respects expiry", () => {
    expect(isProActive({ isPro: true, proExpiresAt: "2099-01-01T00:00:00.000Z" })).toBe(true);
    expect(isProActive({ isPro: true, proExpiresAt: "2020-01-01T00:00:00.000Z" })).toBe(false);
    expect(isProActive({ isPro: false })).toBe(false);
    expect(isProActive({ isPro: true })).toBe(true);
  });
});
