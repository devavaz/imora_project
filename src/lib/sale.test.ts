import { describe, expect, it } from "vitest";
import {
  MAX_DISCOUNT_PCT,
  SALE,
  type Sale,
  checkoutDiscountPct,
  clampDiscountPct,
  countdownParts,
  formatCountdown,
  pickDiscount,
  resolveSale,
  isFullBleedPath,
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
      "/drills",
      "/drills/reading",
      "/drills/listening",
      "/courses/reading",
      "/courses/reading/reading-foundations",
      "/admission",
      "/admission/packages/ivy-league",
      "/podcast/p09v622k",
      "/profile",
    ]) {
      expect(showsSaleBar(path)).toBe(true);
    }
  });

  it("shows on the landing page, which prices nothing itself", () => {
    // The one marketing surface that keeps the bar: /pricing states the sale
    // in its own prices, / never mentions a plan. See SALE_BAR_HIDDEN_EXACT.
    expect(showsSaleBar("/")).toBe(true);
    // And it has to escape the sidebar gutter, like the page under it.
    expect(isFullBleedPath("/")).toBe(true);
  });

  it("hides on marketing, auth, pricing and admin surfaces", () => {
    for (const path of [
      "/login",
      "/pricing",
      "/pricing/route-preview",
      "/partners",
      "/learn",
      "/auth/action",
      "/admin",
      "/admin/tests",
      "/terms",
    ]) {
      expect(showsSaleBar(path)).toBe(false);
    }
  });

  it("hides across the whole exam route group", () => {
    expect(showsSaleBar("/tests/reading/cambridge-19/test-1")).toBe(false);
    expect(showsSaleBar("/tests/listening/cambridge-19/test-2")).toBe(false);
    expect(showsSaleBar("/tests/mock/cambridge-19/test-1")).toBe(false);
    // No book/test segments, but still the full-bleed exam shell.
    expect(showsSaleBar("/tests/speaking")).toBe(false);
    // Legacy query-string redirects live in the same group.
    expect(showsSaleBar("/tests/reading")).toBe(false);
  });

  it("hides inside a lesson shell", () => {
    expect(showsSaleBar("/courses/reading/reading-foundations/lesson-1")).toBe(false);
    expect(showsSaleBar("/admission/packages/ivy-league/personal-statement")).toBe(false);
    expect(showsSaleBar("/general")).toBe(false);
    expect(showsSaleBar("/general/grammar")).toBe(false);
    expect(showsSaleBar("/grammar")).toBe(false);
  });

  it("hides on a drill player (exam shell) but not on the skill hubs", () => {
    expect(showsSaleBar("/drills/matching-headings")).toBe(false);
    expect(showsSaleBar("/drills/note-completion")).toBe(false);
    // Static routes — hubs with the sidebar, never a drill id.
    expect(showsSaleBar("/drills/reading")).toBe(true);
    expect(showsSaleBar("/drills/listening")).toBe(true);
    expect(showsSaleBar("/drills/writing")).toBe(true);
    expect(showsSaleBar("/drills/speaking")).toBe(true);
    // Writing/speaking players are boards one level down.
    expect(showsSaleBar("/drills/writing/chart-overview")).toBe(false);
    expect(showsSaleBar("/drills/speaking/rapid-fire")).toBe(false);
  });

  it("ignores a trailing slash and handles no path", () => {
    expect(showsSaleBar("/pricing/")).toBe(false);
    expect(showsSaleBar("/home/")).toBe(true);
    expect(showsSaleBar(null)).toBe(false);
    expect(showsSaleBar("")).toBe(false);
  });
});

describe("checkoutDiscountPct", () => {
  it("uses pct when checkoutPct is omitted", () => {
    expect(checkoutDiscountPct(sale({ pct: 25 }))).toBe(25);
    expect(checkoutDiscountPct(null)).toBe(0);
  });

  it("lets checkoutPct be 0 so a launch announcement does not stack", () => {
    expect(checkoutDiscountPct(sale({ pct: 50, checkoutPct: 0 }))).toBe(0);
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

  it("if enabled, has not already ended and does not cut launch prices again", () => {
    if (!SALE.enabled) return;
    expect(Date.parse(SALE.endsAt)).toBeGreaterThan(Date.now());
    expect(checkoutDiscountPct(SALE)).toBe(0);
  });
});

describe("isFullBleedPath", () => {
  it("matches the surfaces that escape the sidebar gutter", () => {
    expect(isFullBleedPath("/vocabulary/academic-1/review")).toBe(true);
    // Cross-deck "due today" review renders the same full-bleed client.
    expect(isFullBleedPath("/vocabulary/review")).toBe(true);
    // Every game wears the same session chrome. Listed one by one on purpose:
    // three of these were full-bleed in the app before this predicate knew
    // they existed, and the bar hung short of the left edge on all three.
    expect(isFullBleedPath("/vocabulary/match")).toBe(true);
    expect(isFullBleedPath("/vocabulary/collocations/")).toBe(true);
    expect(isFullBleedPath("/vocabulary/speed")).toBe(true);
    expect(isFullBleedPath("/vocabulary/true-false")).toBe(true);
    expect(isFullBleedPath("/vocabulary/memory")).toBe(true);
  });

  it("leaves gutter-respecting hub pages alone", () => {
    expect(isFullBleedPath("/vocabulary/academic-1")).toBe(false);
    // The hub itself, and a deck that happens to be named like a game.
    expect(isFullBleedPath("/vocabulary")).toBe(false);
    expect(isFullBleedPath("/vocabulary/match/anything")).toBe(false);
    // A removed game is an ordinary deck id again.
    expect(isFullBleedPath("/vocabulary/gap-fill")).toBe(false);
    expect(isFullBleedPath("/courses/reading/reading-foundations")).toBe(false);
    // Lesson shells never render the bar, so they are not this predicate's job.
    expect(isFullBleedPath("/courses/reading/reading-foundations/lesson-1")).toBe(false);
    expect(isFullBleedPath("/home")).toBe(false);
    expect(isFullBleedPath(null)).toBe(false);
  });
});
