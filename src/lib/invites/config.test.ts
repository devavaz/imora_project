import { describe, expect, it } from "vitest";
import { hasAdmissionAccess, isProActive } from "@/lib/pro/access";
import {
  INVITE_PLANS_EXCLUDED_FROM_ADMISSION,
  INVITE_REWARD_DAYS,
  INVITE_REWARD_PLAN,
  INVITE_TRIAL_CAP,
  INVITE_TRIAL_DAYS,
  INVITE_TRIAL_PLAN,
} from "./config";

const future = new Date(Date.now() + 86_400_000).toISOString();

describe("invite plan labels", () => {
  it("grant Pro", () => {
    // isProActive reads only isPro + proExpiresAt; the label rides along for
    // hasAdmissionAccess below, which is the function that reads it.
    expect(isProActive({ isPro: true, proExpiresAt: future })).toBe(true);
  });

  it("never unlock the Admission Center", () => {
    // hasAdmissionAccess treats "", "6month" and "lifetime" as entitlement, so
    // a label that collided with one of those would hand a 7-day invite trial
    // the consultant call the 6-month plan is sold on.
    for (const plan of INVITE_PLANS_EXCLUDED_FROM_ADMISSION) {
      expect(plan).not.toBe("");
      expect(
        hasAdmissionAccess({ isPro: true, proExpiresAt: future, proPlan: plan }),
      ).toBe(false);
    }
  });

  it("are not catalog plan ids", () => {
    for (const plan of INVITE_PLANS_EXCLUDED_FROM_ADMISSION) {
      expect(["1month", "3month", "6month", "lifetime"]).not.toContain(plan);
    }
    expect(INVITE_TRIAL_PLAN).not.toBe(INVITE_REWARD_PLAN);
  });
});

describe("the deal", () => {
  it("pays the inviter more than the friend, and both something", () => {
    expect(INVITE_TRIAL_DAYS).toBeGreaterThan(0);
    expect(INVITE_REWARD_DAYS).toBeGreaterThan(INVITE_TRIAL_DAYS);
  });

  it("caps how much Pro one account can give away", () => {
    expect(INVITE_TRIAL_CAP).toBeGreaterThan(0);
    expect(INVITE_TRIAL_CAP).toBeLessThanOrEqual(50);
  });
});
