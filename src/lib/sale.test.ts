import { describe, expect, it } from "vitest";
import { LAUNCH_OFF_PCT } from "@/app/pricing/config";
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
  it("shows on the two surfaces a session starts on, and nowhere else", () => {
    expect(showsSaleBar("/")).toBe(true);
    expect(showsSaleBar("/home")).toBe(true);
    // And / has to escape the sidebar gutter, like the page under it.
    expect(isFullBleedPath("/")).toBe(true);
  });

  it("hides on every other in-app page", () => {
    /*
      These all carried the bar under the old denylist. The bar is an advert,
      not chrome, and an advert on a drill hub, a podcast episode or someone's
      own profile is charging every screen in the product a strip of height to
      repeat what they read on the way in.
    */
    for (const path of [
      "/tests",
      "/drills",
      "/drills/reading",
      "/drills/listening",
      "/drills/writing",
      "/courses/reading",
      "/courses/reading/reading-foundations",
      "/admission",
      "/admission/packages/ivy-league",
      "/podcast/p09v622k",
      "/profile",
      "/vocabulary",
      "/leaderboard",
      "/planner",
    ]) {
      expect(`${path}: ${showsSaleBar(path)}`).toBe(`${path}: false`);
    }
  });

  it("still hides on the surfaces that must never carry it", () => {
    /*
      An allowlist makes each of these false for free, which is the point — but
      they are the reasons the denylist existed and every one of them is still
      a reason. If the allowlist ever widens, this is the list that has to keep
      passing: /pricing prices the sale itself, so a bar over it says the same
      thing twice; auth and admin are not marketing surfaces; and every path
      below is a timed or immersive shell where the bar either interrupts a run
      or pushes the primary action off a laptop screen.
    */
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
      "/privacy",
      "/refund-policy",
      "/profile/about",
      // The exam route group, end to end.
      "/tests/reading/cambridge-19/test-1",
      "/tests/listening/cambridge-19/test-2",
      "/tests/mock/cambridge-19/test-1",
      "/tests/speaking",
      // Lesson shells.
      "/courses/reading/reading-foundations/lesson-1",
      "/admission/packages/ivy-league/personal-statement",
      // Drill players.
      "/drills/matching-headings",
      "/drills/note-completion",
      "/drills/writing/chart-overview",
      // Full-viewport path boards.
      "/general",
      "/roadmap",
    ]) {
      expect(`${path}: ${showsSaleBar(path)}`).toBe(`${path}: false`);
    }
  });

  it("ignores a trailing slash and handles no path", () => {
    expect(showsSaleBar("/home/")).toBe(true);
    expect(showsSaleBar("/pricing/")).toBe(false);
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
    if (checkoutDiscountPct(SALE) > 0) {
      expect(SALE.pct).toBeLessThanOrEqual(MAX_DISCOUNT_PCT);
    }
    expect(Number.isNaN(Date.parse(SALE.endsAt))).toBe(false);
    expect(SALE.id.trim().length).toBeGreaterThan(0);
    expect(SALE.label.trim().length).toBeGreaterThan(0);
  });

  it("if enabled, has not already ended and does not cut launch prices again", () => {
    if (!SALE.enabled) return;
    expect(Date.parse(SALE.endsAt)).toBeGreaterThan(Date.now());
    expect(checkoutDiscountPct(SALE)).toBe(0);
  });

  it("advertises the same percent the pricing page prints", () => {
    if (checkoutDiscountPct(SALE) === 0) expect(SALE.pct).toBe(LAUNCH_OFF_PCT);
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
