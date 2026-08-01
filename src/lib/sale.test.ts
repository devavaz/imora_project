import { describe, expect, it } from "vitest";
import {
  MAX_DISCOUNT_PCT,
  SALE,
  type Sale,
  clampDiscountPct,
  countdownParts,
  formatCountdown,
  pickDiscount,
  resolveSale,
  showsSaleBar,
} from "./sale";

const T0 = Date.parse("2026-08-02T12:00:00.000Z");

function sale(overrides: Partial<Sale> = {}): Sale {
  return {
    id: "test-sale",
    enabled: true,
    label: "Test sale",
    pct: 25,
    endsAt: "2026-08-09T19:00:00.000Z",
    ...overrides,
  };
}

describe("resolveSale", () => {
  it("returns the sale inside its window", () => {
    expect(resolveSale(sale(), T0)?.pct).toBe(25);
  });

  it("is null when disabled, missing, or zero percent", () => {
    expect(resolveSale(sale({ enabled: false }), T0)).toBeNull();
    expect(resolveSale(null, T0)).toBeNull();
    expect(resolveSale(sale({ pct: 0 }), T0)).toBeNull();
  });

  it("is null at and after the end instant", () => {
    const ends = Date.parse(sale().endsAt);
    expect(resolveSale(sale(), ends - 1)).not.toBeNull();
    expect(resolveSale(sale(), ends)).toBeNull();
    expect(resolveSale(sale(), ends + 60_000)).toBeNull();
  });

  it("respects startsAt", () => {
    const s = sale({ startsAt: "2026-08-05T00:00:00.000Z" });
    expect(resolveSale(s, T0)).toBeNull();
    expect(resolveSale(s, Date.parse("2026-08-06T00:00:00.000Z"))).not.toBeNull();
  });

  it("is null on unparseable dates rather than running forever", () => {
    expect(resolveSale(sale({ endsAt: "soon" }), T0)).toBeNull();
    expect(resolveSale(sale({ startsAt: "yesterday" }), T0)).toBeNull();
  });
});

describe("clampDiscountPct", () => {
  it("clamps to 0…MAX and rounds", () => {
    expect(clampDiscountPct(24.6)).toBe(25);
    expect(clampDiscountPct(-10)).toBe(0);
    expect(clampDiscountPct(90)).toBe(MAX_DISCOUNT_PCT);
    expect(clampDiscountPct("25")).toBe(0);
    expect(clampDiscountPct(Number.NaN)).toBe(0);
  });
});

describe("pickDiscount", () => {
  it("takes the bigger of sale and referral", () => {
    expect(pickDiscount({ salePct: 25, referralPct: 10 })).toEqual({
      pct: 25,
      source: "sale",
    });
    expect(pickDiscount({ salePct: 25, referralPct: 40 })).toEqual({
      pct: 40,
      source: "referral",
    });
  });

  it("never stacks the two", () => {
    expect(pickDiscount({ salePct: 25, referralPct: 25 }).pct).toBe(25);
  });

  it("falls back to each offer alone", () => {
    expect(pickDiscount({ referralPct: 15 })).toEqual({
      pct: 15,
      source: "referral",
    });
    expect(pickDiscount({ salePct: 20 })).toEqual({ pct: 20, source: "sale" });
    expect(pickDiscount({})).toEqual({ pct: 0, source: "none" });
  });
});

describe("formatCountdown", () => {
  it("ticks seconds under a day", () => {
    expect(formatCountdown((23 * 3600 + 46 * 60 + 3) * 1000)).toBe("23h 46m 03s");
  });

  it("switches to days at 24h or more", () => {
    expect(formatCountdown((6 * 86_400 + 23 * 3600 + 46 * 60) * 1000)).toBe(
      "6d 23h 46m",
    );
  });

  it("floors at zero", () => {
    expect(formatCountdown(0)).toBe("00h 00m 00s");
    expect(formatCountdown(-5000)).toBe("00h 00m 00s");
  });
});

describe("countdownParts", () => {
  it("splits value from unit", () => {
    expect(countdownParts((3 * 3600 + 9 * 60 + 41) * 1000)).toEqual([
      { value: "03", unit: "h" },
      { value: "09", unit: "m" },
      { value: "41", unit: "s" },
    ]);
  });

  it("drops seconds once days show", () => {
    expect(countdownParts((2 * 86_400 + 60_000) * 1000).map((p) => p.unit)).toEqual(
      ["d", "h", "m"],
    );
  });
});

describe("showsSaleBar", () => {
  it("shows on in-app pages", () => {
    for (const path of [
      "/home",
      "/tests",
      "/tests/reading",
      "/drills/matching-headings",
      "/courses/reading",
      "/podcast/p09v622k",
      "/profile",
    ]) {
      expect(showsSaleBar(path)).toBe(true);
    }
  });

  it("hides on marketing, auth, pricing and admin surfaces", () => {
    for (const path of [
      "/",
      "/login",
      "/pricing",
      "/pricing/route-preview",
      "/partners",
      "/auth/action",
      "/admin",
      "/admin/tests",
      "/terms",
    ]) {
      expect(showsSaleBar(path)).toBe(false);
    }
  });

  it("hides inside a timed exam run", () => {
    expect(showsSaleBar("/tests/reading/cambridge-19/test-1")).toBe(false);
    expect(showsSaleBar("/tests/listening/cambridge-19/test-2")).toBe(false);
  });

  it("ignores a trailing slash and handles no path", () => {
    expect(showsSaleBar("/pricing/")).toBe(false);
    expect(showsSaleBar("/home/")).toBe(true);
    expect(showsSaleBar(null)).toBe(false);
    expect(showsSaleBar("")).toBe(false);
  });
});

describe("shipped SALE config", () => {
  it("has a payable percent and a parseable end date", () => {
    expect(SALE.pct).toBeGreaterThan(0);
    expect(SALE.pct).toBeLessThanOrEqual(MAX_DISCOUNT_PCT);
    expect(Number.isNaN(Date.parse(SALE.endsAt))).toBe(false);
    expect(SALE.id.trim().length).toBeGreaterThan(0);
    expect(SALE.label.trim().length).toBeGreaterThan(0);
  });
});
