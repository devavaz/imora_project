import { describe, expect, it, vi } from "vitest";

import { createExamCountdown } from "./exam-clock";

/** Wall-clock base — every test drives `now` explicitly, nothing is real-time. */
const T0 = 1_700_000_000_000;

describe("createExamCountdown", () => {
  it("counts down from the deadline, not by decrementing", () => {
    const c = createExamCountdown(60);
    c.resume(T0);
    expect(c.get()).toBe(60);
    c.sync(T0 + 1_000);
    expect(c.get()).toBe(59);
    c.sync(T0 + 2_000);
    expect(c.get()).toBe(58);
  });

  it("does not hand back time when ticks are throttled away", () => {
    // A hidden tab gets ~1 interval call per minute. The old implementation
    // decremented once per call, so five minutes in another tab cost 5s.
    const c = createExamCountdown(3600);
    c.resume(T0);
    c.sync(T0 + 60_000);
    c.sync(T0 + 120_000);
    c.sync(T0 + 300_000);
    expect(c.get()).toBe(3600 - 300);
  });

  it("does not drift when the interval fires late", () => {
    const c = createExamCountdown(3600);
    c.resume(T0);
    // 3,600 intervals that each ran 4ms late would lose ~14s by subtraction.
    for (let i = 1; i <= 3600; i += 1) c.sync(T0 + i * 1004);
    expect(c.get()).toBe(0);
  });

  it("expires exactly once, even when zero is crossed while hidden", () => {
    const onExpire = vi.fn();
    const c = createExamCountdown(30, { onExpire });
    c.resume(T0);
    c.sync(T0 + 90_000); // came back long after the paper ran out
    expect(c.get()).toBe(0);
    expect(onExpire).toHaveBeenCalledTimes(1);
    c.sync(T0 + 120_000);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it("reports skipped thresholds as `<=`, which is how callers read them", () => {
    const seen: number[] = [];
    const c = createExamCountdown(1800, { onTick: (s) => seen.push(s) });
    c.resume(T0);
    c.sync(T0 + 1_000_000); // one huge jump past the 5-minute warning
    expect(seen).toEqual([800]);
    expect(seen.some((s) => s <= 900)).toBe(true);
  });

  it("freezes while paused and resumes from where it stopped", () => {
    const c = createExamCountdown(600);
    c.resume(T0);
    c.sync(T0 + 10_000);
    expect(c.get()).toBe(590);

    c.pause();
    c.sync(T0 + 400_000); // paused: the wall clock is irrelevant
    expect(c.get()).toBe(590);

    c.resume(T0 + 400_000);
    c.sync(T0 + 405_000);
    expect(c.get()).toBe(585);
  });

  it("notifies subscribers only when the displayed second changes", () => {
    const onChange = vi.fn();
    const c = createExamCountdown(60);
    c.subscribe(onChange);
    c.resume(T0);
    c.sync(T0 + 100);
    c.sync(T0 + 200);
    expect(onChange).not.toHaveBeenCalled(); // still 60
    c.sync(T0 + 1_000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("stops unsubscribed listeners", () => {
    const onChange = vi.fn();
    const c = createExamCountdown(60);
    const off = c.subscribe(onChange);
    c.resume(T0);
    c.sync(T0 + 1_000);
    off();
    c.sync(T0 + 2_000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("reset restarts the countdown, and re-arms expiry", () => {
    const onExpire = vi.fn();
    const c = createExamCountdown(30, { onExpire });
    c.resume(T0);
    c.sync(T0 + 30_000);
    expect(onExpire).toHaveBeenCalledTimes(1);

    c.reset(600, T0 + 30_000, false);
    expect(c.get()).toBe(600);
    c.sync(T0 + 630_000);
    expect(c.get()).toBe(0);
    expect(onExpire).toHaveBeenCalledTimes(2);
  });

  it("reset into a paused clock leaves it frozen", () => {
    const c = createExamCountdown(600);
    c.reset(1200, T0, true);
    c.sync(T0 + 60_000);
    expect(c.get()).toBe(1200);
  });

  it("restores a draft mid-paper without expiring early", () => {
    const onExpire = vi.fn();
    const c = createExamCountdown(742, { onExpire }); // resumed with 12:22 left
    c.resume(T0);
    c.sync(T0 + 1_000);
    expect(c.get()).toBe(741);
    expect(onExpire).not.toHaveBeenCalled();
  });

  it("restore jumps the countdown and keeps it running", () => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    try {
      const c = createExamCountdown(3600);
      c.resume(T0);
      c.restore(742);
      expect(c.get()).toBe(742);
      c.sync(T0 + 2_000);
      expect(c.get()).toBe(740);
    } finally {
      vi.useRealTimers();
    }
  });

  it("restore into a paused countdown leaves it frozen", () => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    try {
      const c = createExamCountdown(3600);
      c.pause();
      c.restore(742);
      c.sync(T0 + 60_000);
      expect(c.get()).toBe(742);
    } finally {
      vi.useRealTimers();
    }
  });

  it("treats a zero start as already expired rather than firing onExpire", () => {
    const onExpire = vi.fn();
    const c = createExamCountdown(0, { onExpire });
    c.resume(T0);
    c.sync(T0 + 5_000);
    expect(c.get()).toBe(0);
    expect(onExpire).not.toHaveBeenCalled();
  });
});
