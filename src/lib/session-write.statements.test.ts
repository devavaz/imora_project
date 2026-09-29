import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Round trips per practice submit, counted against the real store adapter.
 * `docs/runtime-and-reliability.md` is why this is a number worth pinning:
 * every statement is one sequential Neon round trip inside the transaction,
 * and it used to be ~18 (a lock read per document, then a write each).
 */
const clients = vi.hoisted(() => ({
  statements: [] as string[],
  rows: new Map<string, Record<string, unknown>>(),
}));

vi.mock("@/lib/db/client", () => ({
  httpClient: () => ({ query: vi.fn(async () => []) }),
  withTransaction: async (fn: (client: { query: (sql: string, params?: unknown[]) => Promise<unknown[]> }) => Promise<unknown>) => {
    clients.statements.push("BEGIN");
    const result = await fn({
      async query(sql, params = []) {
        clients.statements.push(sql);
        if (sql.includes("DO UPDATE SET data = documents.data RETURNING data")) {
          const path = `${params[0]}/${params[1]}`;
          return [{ data: clients.rows.get(path) ?? JSON.parse(String(params[2] ?? "{}")) }];
        }
        if (sql.includes("unnest(")) {
          const [cols, ids] = params as [string[], string[]];
          return cols.flatMap((collection, i) => {
            const data = clients.rows.get(`${collection}/${ids[i]}`);
            return data ? [{ collection, id: ids[i], data }] : [];
          });
        }
        if (sql.includes("FOR UPDATE")) {
          const data = clients.rows.get(`${params[0]}/${params[1]}`);
          return data ? [{ data }] : [];
        }
        if (sql.startsWith("WITH")) {
          const n = sql.match(/\bw\d+ AS \(/g)!.length;
          return [Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, 1]))];
        }
        return [];
      },
    });
    clients.statements.push("COMMIT");
    return result;
  },
}));
vi.mock("@/lib/home-data", () => ({ invalidateHomePayload: vi.fn() }));
vi.mock("@/lib/planner/auto-complete.server", () => ({ autoCompletePlanTasks: vi.fn() }));

import { writePracticeSession } from "./session-write";
import { currentSeason } from "./leaderboard/season";
import { scoreDocId } from "./leaderboard/record";

const drillSubmit = {
  uid: "u1",
  module: "drill",
  skill: "reading",
  correct_count: 8,
  total_questions: 10,
  drill_ids: ["drill-a"],
  submit_id: "submit-1",
};

beforeEach(() => {
  clients.statements.length = 0;
  clients.rows.clear();
});

describe("writePracticeSession round trips", () => {
  it("a returning learner's drill submit is five statements", async () => {
    clients.rows.set("profiles/u1", { xp: 100, displayName: "Ada" });
    clients.rows.set("profiles/u1/aggregates/recent", { sessions: [] });
    clients.rows.set("profiles/u1/aggregates/completed_drills", { ids: ["drill-old"] });
    clients.rows.set(`leaderboard_scores/${scoreDocId(currentSeason().id, "u1")}`, {
      division_id: "bronze-1",
      xp: 10,
    });

    const result = await writePracticeSession(drillSubmit);
    expect(result.duplicate).toBeUndefined();
    // BEGIN · profile claim+lock · one locking read of everything else ·
    // one packed write · COMMIT (was 18).
    expect(clients.statements).toHaveLength(5);
    expect(clients.statements[3]).toMatch(/^WITH /);
  });

  it("a dedupe hit stops after the reads", async () => {
    clients.rows.set("profiles/u1", { xp: 100 });
    const { createHash } = await import("crypto");
    const id = createHash("sha256").update("u1\0submit-1").digest("hex").slice(0, 40);
    clients.rows.set(`profiles/u1/aggregates/dedupe_${id}`, {
      completedAt: new Date().toISOString(),
      xp_earned: 7,
      sessionId: "s0",
    });
    const result = await writePracticeSession(drillSubmit);
    expect(result).toMatchObject({ duplicate: true, xp_earned: 7, sessionId: "s0" });
    expect(clients.statements).toEqual(["BEGIN", expect.any(String), expect.any(String), "COMMIT"]);
  });
});
