import { describe, expect, it } from "vitest";
import { nextFreeStart, quickTask } from "./quick-add";

const ok = { id: "task-1", title: "  Maps   drill ", type: "listening", minutes: 20, at: "19:25" };

describe("quickTask", () => {
  it("builds a reader's own task that survives a re-plan", () => {
    expect(quickTask(ok)).toEqual({
      id: "task-1",
      title: "Maps drill",
      type: "listening",
      minutes: 20,
      timeEstimate: "20m",
      href: "/drills/listening",
      custom: true,
      at: "19:25",
    });
  });

  it("names an untitled task after its skill", () => {
    expect(quickTask({ ...ok, type: "vocab", title: "   " })?.title).toBe("Vocabulary review");
  });

  it("marks a to-do, links it to the planner, and names it To-do when untitled", () => {
    const gym = quickTask({ ...ok, title: "Gym", todo: true });
    expect(gym).toMatchObject({ title: "Gym", todo: true, href: "/planner", custom: true });
    // The skill stays one of the five, for readers that know only those.
    expect(gym?.type).toBe("listening");
    expect(quickTask({ ...ok, title: "", todo: true })?.title).toBe("To-do");
    // Only a real `true` makes a to-do.
    expect(quickTask({ ...ok, todo: "yes" })).not.toHaveProperty("todo");
  });

  it("refuses anything the panel could not have sent", () => {
    for (const bad of [
      { ...ok, id: "a b" },
      { ...ok, type: "maths" },
      { ...ok, minutes: 17 },
      { ...ok, at: "19:23" },
      { ...ok, at: "7pm" },
      null,
    ]) {
      expect(quickTask(bad)).toBeNull();
    }
  });
});

describe("nextFreeStart", () => {
  const day = { startMs: Date.parse("2026-09-27T00:00:00Z"), endMs: Date.parse("2026-09-28T00:00:00Z") };
  const at = (hhmm: string) => Date.parse(`2026-09-27T${hhmm}:00Z`);

  it("starts at the next five-minute mark when nothing is ahead", () => {
    expect(nextFreeStart([], at("19:02"), day, 15)).toBe(at("19:05"));
  });

  it("queues after the last task still ahead, ignoring finished ones", () => {
    const timed = [
      { startMs: at("19:00"), minutes: 20 },
      { startMs: at("19:30"), minutes: 15 },
      { startMs: at("21:00"), minutes: 30, done: true },
    ];
    expect(nextFreeStart(timed, at("19:10"), day, 15)).toBe(at("19:45"));
  });

  it("never runs past the end of the day", () => {
    expect(nextFreeStart([], at("23:55"), day, 30)).toBe(day.endMs - 30 * 60_000);
  });
});
