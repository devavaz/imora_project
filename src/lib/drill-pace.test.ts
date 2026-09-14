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

describe("paceVerdict on a whole paper", () => {
  it("drops the extrapolation clause and names the allowance instead", () => {
    // 78 minutes on a 60-minute paper — 30% over, past the 20% tolerance.
    const drill = paceVerdict(4700, 40, 0.65);
    const paper = paceVerdict(4700, 40, 0.65, { wholePaper: true });
    expect(drill?.level).toBe("slow");
    expect(paper?.level).toBe("slow");
    // Same arithmetic, one clause less.
    expect(drill?.headline).toBe(paper?.headline);
    expect(drill?.deltaSec).toBe(paper?.deltaSec);
    expect(drill?.detail).toContain("for every 40 questions");
    expect(paper?.detail).not.toContain("for every 40 questions");
    expect(paper?.detail).toContain("past the allowance");
  });

  it("leaves the on-pace and fast verdicts untouched", () => {
    expect(paceVerdict(3600, 40, 0.7, { wholePaper: true })?.detail).toBe(
      paceVerdict(3600, 40, 0.7)?.detail,
    );
    expect(paceVerdict(2400, 40, 0.8, { wholePaper: true })?.detail).toBe(
      paceVerdict(2400, 40, 0.8)?.detail,
    );
  });
});
