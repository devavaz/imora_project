import { describe, expect, it } from "vitest";

import {
  READING_SECONDS_PER_QUESTION,
  formatDuration,
  paceVerdict,
} from "./drill-pace";

const onPace = (q: number) => q * READING_SECONDS_PER_QUESTION;

describe("formatDuration", () => {
  it("reads as seconds under a minute and as m:ss above", () => {
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(90)).toBe("1:30");
    expect(formatDuration(364)).toBe("6:04");
  });
});

describe("paceVerdict", () => {
  it("calls the exam allowance on pace", () => {
    expect(paceVerdict(onPace(13), 13, 0.8)?.level).toBe("on-pace");
  });

  it("tolerates a fifth either way rather than flagging every long question", () => {
    expect(paceVerdict(onPace(10) * 1.15, 10, 0.8)?.level).toBe("on-pace");
    expect(paceVerdict(onPace(10) * 0.85, 10, 0.8)?.level).toBe("on-pace");
  });

  it("states a slow run as the cost on the real paper", () => {
    const v = paceVerdict(onPace(10) * 2, 10, 0.8);
    expect(v?.level).toBe("slow");
    expect(v?.detail).toContain("Passage 3");
  });

  it("treats fast-and-wrong as a warning, not a win", () => {
    const rushed = paceVerdict(onPace(10) * 0.4, 10, 0.3);
    expect(rushed?.level).toBe("fast");
    expect(rushed?.detail).toContain("checking the text");

    const quick = paceVerdict(onPace(10) * 0.4, 10, 0.9);
    expect(quick?.detail).toContain("spare");
  });

  it("has nothing to say without a timed run", () => {
    expect(paceVerdict(0, 10, 1)).toBeNull();
    expect(paceVerdict(120, 0, 1)).toBeNull();
  });
});
