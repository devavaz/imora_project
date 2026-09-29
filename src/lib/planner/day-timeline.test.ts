import { describe, expect, it } from "vitest";
import { HOUR_PX, PILL_PX, layoutDay, startFromTop, taskBox, toDaySession } from "./day-timeline";

const NOW = Date.parse("2026-09-27T21:40:00Z");

describe("toDaySession", () => {
  it("derives the start from the finish and the duration", () => {
    const s = toDaySession("a", {
      module: "reading",
      topic: "Matching headings",
      completed_at: "2026-09-27T21:28:00Z",
      time_spent_seconds: 18 * 60,
      total_questions: 13,
      correct_count: 9,
    });
    expect(s).toMatchObject({
      skill: "reading",
      title: "Matching headings",
      startAt: "2026-09-27T21:10:00.000Z",
      minutes: 18,
      score: "9/13",
    });
  });

  it("prefers the band, and names a bare module by its skill", () => {
    const s = toDaySession("b", {
      module: "writing",
      topic: "writing",
      completed_at: "2026-09-27T20:00:00Z",
      band_estimate: 6.5,
    });
    expect(s?.title).toBe("Writing");
    expect(s?.score).toBe("Band 6.5");
  });

  it("reads a drill's skill off `skill`, and drops rows with no time", () => {
    expect(toDaySession("c", { module: "drill", skill: "listening", completed_at: "2026-09-27T20:00:00Z" })?.skill).toBe("listening");
    expect(toDaySession("d", { module: "reading" })).toBeNull();
  });

  it("caps a tab left open", () => {
    const s = toDaySession("e", { module: "reading", completed_at: "2026-09-27T20:00:00Z", time_spent_seconds: 9 * 3600 });
    expect(s?.minutes).toBe(240);
  });
});

describe("layoutDay", () => {
  const at = (id: string, end: string, minutes: number) =>
    toDaySession(id, { module: "reading", completed_at: end, time_spent_seconds: minutes * 60 })!;

  it("runs newest first, from the hour after now", () => {
    const l = layoutDay([], NOW);
    expect(new Date(l.topMs).toISOString()).toBe("2026-09-27T23:00:00.000Z");
    expect(l.hours[1].ms).toBeLessThan(l.hours[0].ms);
    expect(l.nowY).toBeCloseTo((80 / 60) * HOUR_PX);
  });

  it("draws a long session as a span of its own length", () => {
    const [p] = layoutDay([at("x", "2026-09-27T21:00:00Z", 90)], NOW).placed;
    expect(p.block).toBe(true);
    expect(p.height).toBeCloseTo(1.5 * HOUR_PX);
  });

  it("pushes a pill logged in the same minute beneath the other", () => {
    const l = layoutDay([at("x", "2026-09-27T21:00:00Z", 1), at("y", "2026-09-27T21:00:00Z", 1)], NOW);
    expect(l.placed[1].top).toBeGreaterThanOrEqual(l.placed[0].top + PILL_PX);
  });

  it("draws nothing below the rail's last hour", () => {
    const dayEndMs = Date.parse("2026-09-28T00:00:00Z");
    const now = Date.parse("2026-09-27T03:30:00Z");
    // Inside the route's 26-hour window, but a day before the rail begins.
    const old = at("old", "2026-09-26T04:00:00Z", 10);
    const l = layoutDay([old, at("new", "2026-09-27T02:00:00Z", 10)], now, { dayEndMs });
    expect(l.placed.map((p) => p.session.id)).toEqual(["new"]);
    for (const p of l.placed) expect(p.top + p.height).toBeLessThanOrEqual(l.height);
  });

  it("reaches the end of today, so this evening's plan is on the rail", () => {
    const dayEndMs = Date.parse("2026-09-28T00:00:00Z");
    expect(layoutDay([], Date.parse("2026-09-27T09:00:00Z"), { dayEndMs }).topMs).toBe(dayEndMs);
  });

  it("centres a short task's pill on its start time", () => {
    const l = layoutDay([], NOW, {
      tasks: [{ id: "t", startMs: Date.parse("2026-09-27T21:00:00Z"), minutes: 15 }],
    });
    const t = l.tasks[0];
    expect(t.block).toBe(false);
    expect(t.top + t.height / 2).toBeCloseTo(2 * HOUR_PX);
  });

  it("draws a long task as a span from its end down to its start", () => {
    const l = layoutDay([], NOW, {
      tasks: [{ id: "m", startMs: Date.parse("2026-09-27T20:00:00Z"), minutes: 60 }],
    });
    expect(l.tasks[0]).toMatchObject({ block: true, top: 2 * HOUR_PX, height: HOUR_PX });
  });
});

describe("task columns", () => {
  const at = (id: string, hhmm: string, minutes = 15) => ({ // pills, 46px tall
    id,
    startMs: Date.parse(`2026-09-27T${hhmm}:00Z`),
    minutes,
  });
  const cols = (tasks: ReturnType<typeof at>[]) =>
    Object.fromEntries(layoutDay([], NOW, { tasks }).tasks.map((t) => [t.id, [t.col, t.cols]]));

  it("puts two tasks at the same time side by side", () => {
    expect(cols([at("a", "19:00"), at("b", "19:00")])).toEqual({ a: [0, 2], b: [1, 2] });
  });

  it("leaves tasks that do not overlap full width", () => {
    // 20 minutes apart is how a week plan lays them out.
    expect(cols([at("a", "19:00"), at("b", "19:20")])).toEqual({ a: [0, 1], b: [0, 1] });
  });
});

describe("startFromTop", () => {
  const topMs = Date.parse("2026-09-28T00:00:00Z");
  const day = { startMs: Date.parse("2026-09-27T00:00:00Z"), endMs: topMs };

  it("inverts taskBox, snapped to five minutes, for pills and spans", () => {
    const startMs = Date.parse("2026-09-27T19:20:00Z");
    for (const minutes of [15, 60]) {
      const { top } = taskBox(topMs, { startMs, minutes });
      expect(startFromTop(topMs, top + 3, minutes, day)).toBe(startMs);
    }
  });

  it("keeps a task inside today", () => {
    expect(startFromTop(topMs, -500, 15, day)).toBe(topMs - 15 * 60_000);
    expect(startFromTop(topMs, 99_999, 15, day)).toBe(day.startMs);
  });
});
