import { describe, expect, it } from "vitest";
import {
  applyReferralDiscount,
  isValidReferralCodeFormat,
  normalizeReferralCode,
} from "./codes";

describe("normalizeReferralCode", () => {
  it("uppercases and strips spaces", () => {
    expect(normalizeReferralCode("  dil noza ")).toBe("DILNOZA");
  });

  it("strips invalid characters", () => {
    expect(normalizeReferralCode("get9_pro!")).toBe("GET9PRO");
  });

  it("keeps hyphens", () => {
    expect(normalizeReferralCode("get9-pro")).toBe("GET9-PRO");
  });
});

describe("isValidReferralCodeFormat", () => {
  it("accepts simple codes", () => {
    expect(isValidReferralCodeFormat("DIL")).toBe(true);
    expect(isValidReferralCodeFormat("DILNOZA")).toBe(true);
    expect(isValidReferralCodeFormat("GET9-PRO")).toBe(true);
  });

  it("rejects short or messy codes", () => {
    expect(isValidReferralCodeFormat("AB")).toBe(false);
    expect(isValidReferralCodeFormat("-ABC")).toBe(false);
    expect(isValidReferralCodeFormat("ABC-")).toBe(false);
    expect(isValidReferralCodeFormat("A--B")).toBe(false);
  });
});

describe("applyReferralDiscount", () => {
  it("applies percent and rounds to 1000", () => {
    const r = applyReferralDiscount(59_000, 10);
    expect(r.discountPct).toBe(10);
    expect(r.totalPrice).toBe(53_000);
    expect(r.discountAmount).toBe(6_000);
  });

  it("no-ops on zero discount", () => {
    const r = applyReferralDiscount(59_000, 0);
    expect(r.totalPrice).toBe(59_000);
    expect(r.discountAmount).toBe(0);
  });
});
