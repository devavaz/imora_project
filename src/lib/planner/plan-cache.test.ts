import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { applyServerTicks, applyTaskDone, homeQueryKey, PLANNER_KEY } from "./plan-cache";
import type { PlanTask, TaskMap } from "./types";

const task = (id: string, done = false): PlanTask => ({
  id,
  title: id,
  type: "reading",
  timeEstimate: "20m",
  href: `/x/${id}`,
  done,
});

const tasks = (): TaskMap => ({
  "2026-09-17": [task("a"), task("b")],
  "2026-09-18": [task("c")],
});

function seeded(uid: string | null = "u1") {
  const qc = new QueryClient();
  qc.setQueryData(homeQueryKey(uid), { planner: { tasks: tasks(), updatedAt: "v1" } });
  qc.setQueryData(PLANNER_KEY, { tasks: tasks(), updatedAt: "v1" });
  return qc;
}

const homeTasks = (qc: QueryClient, uid: string | null = "u1") =>
  (qc.getQueryData(homeQueryKey(uid)) as { planner?: { tasks?: TaskMap } })?.planner?.tasks;
const plannerTasks = (qc: QueryClient) =>
  (qc.getQueryData(PLANNER_KEY) as { tasks?: TaskMap } | undefined)?.tasks;

const idsDone = (map: TaskMap | undefined) =>
  Object.values(map ?? {})
    .flat()
    .filter((t) => t.done)
    .map((t) => t.id)
    .sort();

describe("applyTaskDone", () => {
  it("writes the tick into both caches, never only one", () => {
    // Patching one leaves the other to overwrite it the next time that one
    // wins, which is how a tick "comes back" a few seconds later.
    const qc = seeded();
    applyTaskDone(qc, "u1", "b", true);
    expect(idsDone(homeTasks(qc))).toEqual(["b"]);
    expect(idsDone(plannerTasks(qc))).toEqual(["b"]);
  });

  it("un-ticks too, for the revert after a failed PATCH", () => {
    const qc = seeded();
    applyTaskDone(qc, "u1", "b", true);
    applyTaskDone(qc, "u1", "b", false);
    expect(idsDone(homeTasks(qc))).toEqual([]);
  });

  it("leaves a cache alone when the task is not in it", () => {
    const qc = seeded();
    const before = plannerTasks(qc);
    applyTaskDone(qc, "u1", "nope", true);
    expect(plannerTasks(qc)).toBe(before);
  });
});

describe("applyServerTicks", () => {
  it("closes rows the server has already closed, without knowing the uid", () => {
    const qc = seeded("some-other-uid");
    applyServerTicks(qc, ["a", "c"]);
    expect(idsDone(homeTasks(qc, "some-other-uid"))).toEqual(["a", "c"]);
    expect(idsDone(plannerTasks(qc))).toEqual(["a", "c"]);
  });

  it("is a no-op for an empty list or ids the plan does not hold", () => {
    const qc = seeded();
    const home = qc.getQueryData(homeQueryKey("u1"));
    applyServerTicks(qc, []);
    applyServerTicks(qc, ["missing"]);
    expect(qc.getQueryData(homeQueryKey("u1"))).toBe(home);
  });

  it("survives a cache holding no plan at all", () => {
    const qc = new QueryClient();
    qc.setQueryData(homeQueryKey("u1"), { planner: null });
    expect(() => applyServerTicks(qc, ["a"])).not.toThrow();
  });
});
