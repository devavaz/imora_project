import { describe, expect, it } from "vitest";
import { PLANS } from "@/lib/plans";
import { calculatePlanMetrics, LAUNCH_OFF_PCT, PLAN_PRICES } from "./config";

describe("pricing config", () => {
  it("prices every plan on sale at its catalog amount", () => {
    expect(Object.keys(PLAN_PRICES)).toEqual(Object.keys(PLANS));
    for (const [id, { amount, months }] of Object.entries(PLANS)) {
      const p = PLAN_PRICES[id as keyof typeof PLAN_PRICES];
      expect(p.totalPrice, id).toBe(amount);
      expect(p.months, id).toBe(months);
    }
  });

  it("strikes every card through at exactly the launch discount", () => {
    expect(LAUNCH_OFF_PCT).toBe(70);
    for (const id of Object.keys(PLAN_PRICES) as (keyof typeof PLAN_PRICES)[]) {
      expect(calculatePlanMetrics(id).offListPct, id).toBe(LAUNCH_OFF_PCT);
    }
  });
});
