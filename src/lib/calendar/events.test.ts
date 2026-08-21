import { describe, expect, it } from "vitest";
import {
  addDays,
  buildDesiredEvents,
  eventId,
  eventMatches,
  MAX_EVENTS,
} from "./events";
import type { PlanTask, TaskMap } from "@/lib/planner/plan";

const task = (over: Partial<PlanTask> = {}): PlanTask => ({
  id: "t1",
  title: "Reading drill",
  type: "reading" as PlanTask["type"],
  timeEstimate: "20 min",
  href: "/drills",
  minutes: 20,
  ...over,
});

const base = {
  uid: "uid-1",
  examDate: null,
  from: "2026-03-01",
  plannerUrl: "https://imora.uz/planner",
};

describe("addDays", () => {
  it("crosses month and year boundaries", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("handles a leap day", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("eventId", () => {
  it("only uses characters Google accepts in an event id", () => {
    const id = eventId("uid-1", "day", "2026-03-02");
    expect(id).toMatch(/^[a-v0-9]{5,1024}$/);
  });

  it("is stable for the same inputs and distinct across users", () => {
    expect(eventId("uid-1", "day", "2026-03-02")).toBe(eventId("uid-1", "day", "2026-03-02"));
    expect(eventId("uid-1", "day", "2026-03-02")).not.toBe(
      eventId("uid-2", "day", "2026-03-02"),
    );
    expect(eventId("uid-1", "day", "2026-03-02")).not.toBe(
      eventId("uid-1", "exam", "2026-03-02"),
    );
  });
});

describe("buildDesiredEvents", () => {
  it("emits one all-day event per study day, summarising the tasks", () => {
    const tasks: TaskMap = {
      "2026-03-02": [task(), task({ id: "t2", title: "Listening drill", minutes: 40 })],
    };
    const [event] = buildDesiredEvents({ ...base, tasks });

    expect(event.start).toBe("2026-03-02");
    expect(event.end).toBe("2026-03-03");
    expect(event.summary).toBe("IELTS study — 2 tasks · 1h");
    expect(event.description).toContain("Reading drill");
    expect(event.description).toContain("Listening drill");
    expect(event.description).toContain(base.plannerUrl);
    // Study blocks must not mark the whole day busy.
    expect(event.transparency).toBe("transparent");
  });

  it("skips days before the floor and past the horizon", () => {
    const tasks: TaskMap = {
      "2026-02-27": [task()],
      "2026-03-02": [task()],
      "2027-01-01": [task()],
    };
    const events = buildDesiredEvents({ ...base, tasks });
    expect(events.map((e) => e.start)).toEqual(["2026-03-02"]);
  });

  it("drops a day once every task on it is done", () => {
    const tasks: TaskMap = {
      "2026-03-02": [task({ done: true }), task({ id: "t2", done: true })],
      "2026-03-03": [task({ done: true }), task({ id: "t3" })],
    };
    const events = buildDesiredEvents({ ...base, tasks });
    expect(events.map((e) => e.start)).toEqual(["2026-03-03"]);
    expect(events[0].summary).toBe("IELTS study — 1 task · 20 min");
  });

  it("adds an exam-day event that blocks the day and keeps default reminders", () => {
    const events = buildDesiredEvents({ ...base, tasks: {}, examDate: "2026-04-10" });
    expect(events).toHaveLength(1);
    expect(events[0].summary).toBe("IELTS exam day 🎯");
    expect(events[0].transparency).toBe("opaque");
    expect(events[0].useDefaultReminders).toBe(true);
  });

  it("ignores an exam date already in the past", () => {
    const events = buildDesiredEvents({ ...base, tasks: {}, examDate: "2026-01-01" });
    expect(events).toEqual([]);
  });

  it("ignores malformed date keys rather than emitting a broken event", () => {
    const tasks = { "not-a-date": [task()], "2026-03-02": [task()] } as TaskMap;
    const events = buildDesiredEvents({ ...base, tasks });
    expect(events.map((e) => e.start)).toEqual(["2026-03-02"]);
  });

  it("returns events sorted by date and capped", () => {
    const tasks: TaskMap = {};
    for (let i = 0; i < 150; i++) tasks[addDays("2026-03-02", i)] = [task()];
    const events = buildDesiredEvents({ ...base, tasks });

    expect(events.length).toBeLessThanOrEqual(MAX_EVENTS);
    const dates = events.map((e) => e.start);
    expect([...dates].sort()).toEqual(dates);
  });

  it("gives each day a distinct id so days never overwrite each other", () => {
    const tasks: TaskMap = { "2026-03-02": [task()], "2026-03-03": [task()] };
    const events = buildDesiredEvents({ ...base, tasks });
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
  });
});

describe("eventMatches", () => {
  const tasks: TaskMap = { "2026-03-02": [task()] };
  const [desired] = buildDesiredEvents({ ...base, tasks });

  const remote = {
    summary: desired.summary,
    description: desired.description,
    start: { date: desired.start },
    end: { date: desired.end },
    transparency: desired.transparency,
    status: "confirmed",
  };

  it("matches an identical remote event so the sync can skip the write", () => {
    expect(eventMatches(desired, remote)).toBe(true);
  });

  it("treats a missing transparency as the Google default of opaque", () => {
    const examEvents = buildDesiredEvents({ ...base, tasks: {}, examDate: "2026-04-10" });
    expect(
      eventMatches(examEvents[0], {
        summary: examEvents[0].summary,
        description: examEvents[0].description,
        start: { date: examEvents[0].start },
        end: { date: examEvents[0].end },
        transparency: null,
      }),
    ).toBe(true);
  });

  it("detects drift in any synced field", () => {
    expect(eventMatches(desired, { ...remote, summary: "Something else" })).toBe(false);
    expect(eventMatches(desired, { ...remote, description: "stale" })).toBe(false);
    expect(eventMatches(desired, { ...remote, start: { date: "2026-03-09" } })).toBe(false);
    expect(eventMatches(desired, { ...remote, transparency: "opaque" })).toBe(false);
  });

  it("never matches a cancelled event, so it gets rewritten", () => {
    expect(eventMatches(desired, { ...remote, status: "cancelled" })).toBe(false);
  });
});
