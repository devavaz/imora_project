import { describe, expect, it } from "vitest";
import { isPlanId, isProActive, PLANS } from "./plans";

describe("plans helpers", () => {
  it("validates plan ids", () => {
    expect(isPlanId("1month")).toBe(true);
    expect(isPlanId("fivemonth")).toBe(false);
    expect(isPlanId(null)).toBe(false);
  });

  it("exposes three plans", () => {
    expect(Object.keys(PLANS)).toEqual(["1month", "3month", "6month"]);
  });

  it("isProActive respects expiry", () => {
    expect(isProActive({ isPro: true, proExpiresAt: "2099-01-01T00:00:00.000Z" })).toBe(true);
    expect(isProActive({ isPro: true, proExpiresAt: "2020-01-01T00:00:00.000Z" })).toBe(false);
    expect(isProActive({ isPro: false })).toBe(false);
    expect(isProActive({ isPro: true })).toBe(true);
  });
});
