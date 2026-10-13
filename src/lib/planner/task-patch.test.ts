import { describe, expect, it } from "vitest";
import { quickTask } from "./quick-add";
import { applyTaskPatch, parseTaskPatch, type TaskPatch } from "./task-patch";
import type { PlanTask, TaskMap } from "./types";

const own = quickTask({ id: "own-1", title: "Maps drill", type: "listening", minutes: 20, at: "19:25" })!;
const generated: PlanTask = {
  id: "wk-2026-10-12-0",
  title: "Reading: Cambridge 15 Test 1",
  type: "reading",
  timeEstimate: "20m",
  minutes: 20,
  href: "/exam/cambridge-15/1/reading?part=1",
  at: "18:00",
};

function plan(): TaskMap {
  return {
    "2026-10-12": [generated, own],
    "2026-10-13": [{ ...generated, id: "wk-2026-10-13-0" }],
  };
}

function parsed(body: Record<string, unknown>): TaskPatch {
  const p = parseTaskPatch({ taskId: "own-1", ...body });
  if (!p.ok) throw new Error(p.error);
  return p.patch;
}

describe("parseTaskPatch", () => {
  it("reads the two fields the web has always sent", () => {
    expect(parseTaskPatch({ taskId: "a", done: true })).toEqual({ ok: true, taskId: "a", patch: { done: true } });
    expect(parseTaskPatch({ taskId: "a", at: "07:05" })).toEqual({ ok: true, taskId: "a", patch: { at: "07:05" } });
    expect(parseTaskPatch({ taskId: "a", at: null })).toEqual({ ok: true, taskId: "a", patch: { at: null } });
  });

  it("keeps the old messages for the old mistakes", () => {
    const required = { ok: false, error: "taskId and done or at are required" };
    expect(parseTaskPatch({ taskId: "a" })).toEqual(required);
    expect(parseTaskPatch({ done: true })).toEqual(required);
    expect(parseTaskPatch({ taskId: "", done: true })).toEqual(required);
    expect(parseTaskPatch(null)).toEqual(required);
    expect(parseTaskPatch({ taskId: "a", done: true, at: "7pm" })).toEqual({ ok: false, error: "at must be HH:mm" });
  });

  it("cleans a title the way quick add does", () => {
    expect(parsed({ title: "  Gym \n  session " })).toEqual({ title: "Gym session" });
    expect(parsed({ title: "x".repeat(300) }).title).toHaveLength(120);
    // Blank is allowed: it means "name it for me".
    expect(parsed({ title: "   " })).toEqual({ title: "" });
  });

  it("reads every field of an edit at once", () => {
    expect(
      parsed({ title: "Essay", minutes: 45, type: "writing", todo: false, dateKey: "2026-10-14", done: false, at: "20:00" }),
    ).toEqual({ title: "Essay", minutes: 45, type: "writing", todo: false, dateKey: "2026-10-14", done: false, at: "20:00" });
  });

  it("refuses an invalid or unknown value instead of ignoring it", () => {
    for (const bad of [
      { done: "yes" },
      { at: "25:00" },
      { at: 1900 },
      { title: 5 },
      { minutes: 17 },
      { minutes: "20" },
      { type: "maths" },
      { type: "grammar" },
      { todo: "true" },
      { dateKey: "2026-13-01" },
      { dateKey: "2026-02-30" },
      { dateKey: "tomorrow" },
      { dateKey: null },
      { done: true, colour: "red" },
      { done: true, custom: false },
      { done: true, href: "https://evil.example" },
    ]) {
      const res = parseTaskPatch({ taskId: "own-1", ...bad });
      expect(res.ok, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("applyTaskPatch", () => {
  it("ticks and times any task, and changes nothing else about it", () => {
    const res = applyTaskPatch(plan(), generated.id, { done: true, at: "06:30" });
    expect(res).toMatchObject({ ok: true, task: { ...generated, done: true, at: "06:30" } });
    if (!res.ok) return;
    expect(res.tasks["2026-10-12"]).toEqual([{ ...generated, done: true, at: "06:30" }, own]);
    expect(res.tasks["2026-10-13"]).toEqual(plan()["2026-10-13"]);
  });

  it("clears a start time with null", () => {
    const res = applyTaskPatch(plan(), "own-1", { at: null });
    expect(res.ok && "at" in res.task).toBe(false);
  });

  it("does not mutate the map it was given", () => {
    const before = plan();
    applyTaskPatch(before, "own-1", { done: true, dateKey: "2026-10-20" });
    expect(before).toEqual(plan());
  });

  it("keeps empty and malformed days exactly as the old handler did when nothing moves", () => {
    const raw = { ...plan(), "2026-10-15": [], "2026-10-16": "junk" } as unknown as TaskMap;
    const res = applyTaskPatch(raw, "own-1", { done: true });
    expect(res.ok && Object.keys(res.tasks)).toEqual(["2026-10-12", "2026-10-13", "2026-10-15"]);
  });

  it("renames, resizes and retypes a task the reader added", () => {
    const res = applyTaskPatch(plan(), "own-1", parsed({ title: " Essay  plan ", minutes: 60, type: "writing" }));
    expect(res).toMatchObject({
      ok: true,
      task: {
        id: "own-1",
        title: "Essay plan",
        minutes: 60,
        timeEstimate: "1h",
        type: "writing",
        href: "/drills/writing",
        custom: true,
        at: "19:25",
      },
    });
  });

  it("gives a blank title the name quick add would have", () => {
    const blank = parsed({ title: "  " });
    expect(applyTaskPatch(plan(), "own-1", blank)).toMatchObject({ task: { title: "Listening practice" } });
    expect(applyTaskPatch(plan(), "own-1", { ...blank, type: "vocab" })).toMatchObject({
      task: { title: "Vocabulary review" },
    });
    expect(applyTaskPatch(plan(), "own-1", { ...blank, todo: true })).toMatchObject({ task: { title: "To-do" } });
  });

  it("turns a task into a to-do and back, moving the link with it", () => {
    const todo = applyTaskPatch(plan(), "own-1", { todo: true });
    expect(todo).toMatchObject({ ok: true, task: { todo: true, href: "/planner", type: "listening", title: "Maps drill" } });
    if (!todo.ok) return;
    // A new skill on a to-do is remembered but still links nowhere.
    const retyped = applyTaskPatch(todo.tasks, "own-1", { type: "reading" });
    expect(retyped).toMatchObject({ task: { todo: true, href: "/planner", type: "reading" } });
    if (!retyped.ok) return;
    const back = applyTaskPatch(retyped.tasks, "own-1", { todo: false });
    expect(back).toMatchObject({ task: { href: "/drills/reading", type: "reading" } });
    expect(back.ok && "todo" in back.task).toBe(false);
  });

  it("renames a task that was never named when its skill changes, and leaves a named one alone", () => {
    const unnamed = quickTask({ id: "own-2", title: "", type: "listening", minutes: 10, at: "08:00" })!;
    const map = { "2026-10-12": [unnamed, own] };
    expect(applyTaskPatch(map, "own-2", { type: "reading" })).toMatchObject({ task: { title: "Reading practice" } });
    expect(applyTaskPatch(map, "own-2", { todo: true })).toMatchObject({ task: { title: "To-do" } });
    expect(applyTaskPatch(map, "own-1", { type: "reading" })).toMatchObject({ task: { title: "Maps drill" } });
  });

  it("refuses to rewrite what a generated task is, and changes nothing", () => {
    for (const patch of [{ title: "Mine" }, { minutes: 10 }, { type: "vocab" as const }, { todo: true }, { done: true, title: "x" }]) {
      expect(applyTaskPatch(plan(), generated.id, patch)).toEqual({ ok: false, reason: "not-custom" });
    }
  });

  it("moves any task to the end of another day", () => {
    const res = applyTaskPatch(plan(), generated.id, { dateKey: "2026-10-13" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tasks["2026-10-12"]).toEqual([own]);
    expect(res.tasks["2026-10-13"].map((t) => t.id)).toEqual(["wk-2026-10-13-0", generated.id]);
    expect(res.task).toEqual(generated);
  });

  it("creates the day it moves to and drops the day it empties", () => {
    const res = applyTaskPatch({ "2026-10-12": [own] }, "own-1", { dateKey: "2026-11-01", done: true });
    expect(res).toEqual({ ok: true, task: { ...own, done: true }, tasks: { "2026-11-01": [{ ...own, done: true }] } });
  });

  it("keeps a task in place when it is moved to the day it is already on", () => {
    const res = applyTaskPatch(plan(), generated.id, { dateKey: "2026-10-12" });
    expect(res.ok && res.tasks["2026-10-12"].map((t) => t.id)).toEqual([generated.id, "own-1"]);
  });

  it("reports a task that is not in the plan", () => {
    expect(applyTaskPatch(plan(), "gone", { done: true })).toEqual({ ok: false, reason: "not-found" });
    expect(applyTaskPatch({}, "gone", { done: true })).toEqual({ ok: false, reason: "not-found" });
  });
});
