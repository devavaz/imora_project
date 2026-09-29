import { describe, expect, it, vi } from "vitest";

/**
 * What this file protects: `/home` reads one day of the study plan
 * (`fetchPlanDay`) rather than the whole ~37KB body, and the payload it builds
 * from that is the one it built from the whole plan — same ids, same stamp,
 * same scrubbing — for the day it draws.
 */
const queries: { text: string; params: unknown[] }[] = [];
vi.mock("@/lib/db/client", () => ({
  httpClient: () => ({
    query: async (text: string, params: unknown[]) => {
      queries.push({ text, params });
      return [];
    },
  }),
  sql: () => ({ query: async () => [] }),
}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/profile-server", () => ({ resolveProfile: async () => ({}) }));
vi.mock("@/lib/recent-sessions", () => ({ backfillRecentSessions: async () => [] }));

const { homePlanner } = await import("./home-data");
const { fetchPlanDay } = await import("./planner/stamp.server");

const task = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: id,
  href: "/drills/reading",
  done: false,
  ...extra,
});

describe("fetchPlanDay", () => {
  it("projects the day and the scalars, never selecting the whole body", async () => {
    expect(await fetchPlanDay("u-1", "2026-09-29")).toBeNull();
    const { text, params } = queries.at(-1)!;
    expect(params).toEqual(["u-1", "2026-09-29"]);
    expect(text).toContain("data -> 'tasks' -> $2::text");
    expect(text).toContain("data -> 'config'");
    expect(text).toContain("data -> 'updated_at'");
    expect(text).toContain("data -> 'generated_at'");
    expect(text).not.toMatch(/SELECT\s+data\s+FROM/);
  });
});

describe("homePlanner", () => {
  const today = "2026-09-29";

  it("carries today only, with config and the version stamp", () => {
    const planner = homePlanner(
      {
        tasks: { [today]: [task("a")] },
        config: { perWeek: 5 },
        updated_at: "2026-09-29T08:00:00.000Z",
        generated_at: "2026-09-01T00:00:00.000Z",
      },
      today,
    );
    expect(planner).toEqual({
      tasks: { [today]: [task("a")] },
      config: { perWeek: 5 },
      updatedAt: "2026-09-29T08:00:00.000Z",
    });
  });

  it("repairs repeated ids against the whole plan, then cuts today out", () => {
    // The SQL hands back the whole map when any id repeats, because whether
    // today's copy is renamed depends on the days before it.
    const planner = homePlanner(
      {
        tasks: {
          "2026-09-28": [task("x")],
          [today]: [task("x"), task("y")],
          "2026-09-30": [task("z")],
        },
        config: null,
        updated_at: null,
        generated_at: "2026-09-01T00:00:00.000Z",
      },
      today,
    );
    expect(Object.keys(planner.tasks)).toEqual([today]);
    expect((planner.tasks[today] as { id: string }[]).map((t) => t.id)).toEqual(["x-2", "y"]);
    expect(planner.updatedAt).toBe("2026-09-01T00:00:00.000Z");
  });

  it("is empty, not missing, with no plan or no tasks today", () => {
    expect(homePlanner(null, today)).toEqual({ tasks: {}, config: null, updatedAt: null });
    expect(
      homePlanner({ tasks: { [today]: null }, config: null, updated_at: 5, generated_at: null }, today),
    ).toEqual({ tasks: {}, config: null, updatedAt: null });
  });
});
