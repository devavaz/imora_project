import { describe, expect, it } from "vitest";
import { formatMinutes, paceFor, TASK_PACE } from "./typing";

describe("typing pace", () => {
  it("turns a speed into minutes of the paper", () => {
    // 250 words at 25 wpm is ten minutes of Task 2's forty.
    const t2 = paceFor(25, 2)!;
    expect(t2.minutes).toBe(10);
    expect(t2.allowance).toBe(TASK_PACE[2].minutes);
    expect(t2.share).toBeCloseTo(0.25);
    // 150 words at 15 wpm is half of Task 1's twenty.
    expect(paceFor(15, 1)!.share).toBeCloseTo(0.5);
    expect(paceFor(0, 1)).toBeNull();
  });

  it("formats a duration a reader can hold in their head", () => {
    expect(formatMinutes(12.5)).toBe("12.5 min");
    expect(formatMinutes(0.5)).toBe("30 sec");
    expect(formatMinutes(21.4)).toBe("21.4 min");
    expect(formatMinutes(10)).toBe("10 min");
  });
});
