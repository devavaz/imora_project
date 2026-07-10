import { describe, expect, it } from "vitest";

import { drillRemark } from "./drill-remark";

describe("drillRemark", () => {
  it("computes accuracy as a rounded percentage", () => {
    expect(drillRemark(3, 4).accuracy).toBe(75);
    expect(drillRemark(2, 3).accuracy).toBe(67);
  });

  it("returns a perfect-score remark at 100%", () => {
    const r = drillRemark(5, 5);
    expect(r.accuracy).toBe(100);
    expect(r.title).toBe("Perfect score");
  });

  it("tiers remarks by accuracy band", () => {
    expect(drillRemark(9, 10).title).toBe("Excellent work"); // 90%
    expect(drillRemark(7, 10).title).toBe("Strong work"); // 70%
    expect(drillRemark(5, 10).title).toBe("Good effort"); // 50%
    expect(drillRemark(2, 10).title).toBe("Keep practising"); // 20%
  });

  it("handles an empty set without dividing by zero", () => {
    const r = drillRemark(0, 0);
    expect(r.accuracy).toBe(0);
    expect(r.title).toBe("Nice work");
  });
});
