import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { TaskMap } from "@/lib/planner/plan";

const fetchWithSessionRetry = vi.fn();
vi.mock("@/lib/session-client", () => ({
  fetchWithSessionRetry: (...args: unknown[]) => fetchWithSessionRetry(...args),
}));

const { applyTaskDone, checkPlanVersion, homeQueryKey, PLANNER_KEY } = await import("./plan-sync");

const UID = "u1";

function tasks(done = false): TaskMap {
  return {
    "2026-08-24": [
      { id: "a", title: "Reading: Coral reefs", type: "reading", href: "/drills", timeEstimate: "20m", done },
      { id: "b", title: "Listening: Campus tour", type: "listening", href: "/drills", timeEstimate: "15m" },
    ],
  } as unknown as TaskMap;
}

function seeded(): QueryClient {
  const qc = new QueryClient();
  qc.setQueryData(homeQueryKey(UID), {
    profile: { xp: 10 },
    planner: { tasks: tasks(), config: null, updatedAt: "v1" },
  });
  qc.setQueryData(PLANNER_KEY, { tasks: tasks(), config: null, updatedAt: "v1" });
  return qc;
}

function doneOf(plan: { tasks?: TaskMap } | undefined, id: string) {
  const list = (plan?.tasks?.["2026-08-24"] ?? []) as { id: string; done?: boolean }[];
  return list.find((t) => t.id === id)?.done;
}

beforeEach(() => {
  fetchWithSessionRetry.mockReset();
});

describe("applyTaskDone", () => {
  it("ticks the task in both plan caches", () => {
    const qc = seeded();
    applyTaskDone(qc, UID, "b", true);

    const home = qc.getQueryData(homeQueryKey(UID)) as { planner: { tasks: TaskMap } };
    expect(doneOf(home.planner, "b")).toBe(true);
    expect(doneOf(qc.getQueryData(PLANNER_KEY) as { tasks: TaskMap }, "b")).toBe(true);
  });

  it("leaves the rest of the home payload alone", () => {
    const qc = seeded();
    applyTaskDone(qc, UID, "b", true);
    const home = qc.getQueryData(homeQueryKey(UID)) as { profile: { xp: number } };
    expect(home.profile).toEqual({ xp: 10 });
  });

  it("untick is the same write in reverse", () => {
    const qc = seeded();
    applyTaskDone(qc, UID, "a", false);
    expect(doneOf(qc.getQueryData(PLANNER_KEY) as { tasks: TaskMap }, "a")).toBe(false);
  });

  it("ignores a task id the plan does not carry", () => {
    const qc = seeded();
    const before = qc.getQueryData(PLANNER_KEY);
    applyTaskDone(qc, UID, "gone", true);
    // Same object, not a rewritten copy: an unknown id must not churn the cache.
    expect(qc.getQueryData(PLANNER_KEY)).toBe(before);
  });
});

describe("checkPlanVersion", () => {
  const reply = (updatedAt: string | null) => ({
    ok: true,
    json: async () => ({ updatedAt }),
  });

  it("does nothing when the server is on the revision already held", async () => {
    const qc = seeded();
    const spy = vi.spyOn(qc, "invalidateQueries");
    fetchWithSessionRetry.mockResolvedValue(reply("v1"));

    expect(await checkPlanVersion(qc, UID, "v1")).toBe("v1");
    expect(spy).not.toHaveBeenCalled();
  });

  it("refetches both plan caches when another device moved it", async () => {
    const qc = seeded();
    const spy = vi.spyOn(qc, "invalidateQueries").mockResolvedValue(undefined);
    fetchWithSessionRetry.mockResolvedValue(reply("v2"));

    expect(await checkPlanVersion(qc, UID, "v1")).toBe("v2");
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls.map((c) => c[0]?.queryKey)).toEqual([
      homeQueryKey(UID),
      PLANNER_KEY,
    ]);
  });

  it("keeps the held revision when the check fails, so the next focus retries", async () => {
    const qc = seeded();
    const spy = vi.spyOn(qc, "invalidateQueries");
    fetchWithSessionRetry.mockResolvedValue({ ok: false, json: async () => ({}) });

    expect(await checkPlanVersion(qc, UID, "v1")).toBe("v1");
    expect(spy).not.toHaveBeenCalled();
  });

  it("treats a plan appearing where there was none as a change", async () => {
    const qc = seeded();
    const spy = vi.spyOn(qc, "invalidateQueries").mockResolvedValue(undefined);
    fetchWithSessionRetry.mockResolvedValue(reply("v1"));

    expect(await checkPlanVersion(qc, UID, null)).toBe("v1");
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
