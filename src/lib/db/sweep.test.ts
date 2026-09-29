import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The sweep's predicates run in Postgres, so the fake below applies each
 * target's cutoff the way its SQL does and the SQL text itself is pinned —
 * together they cover "deletes only what has expired" without a database.
 */

type Row = { collection: string; id: string; data: Record<string, unknown>; updatedAt: number };
let table: Row[] = [];
const calls: { text: string; params: unknown[] }[] = [];

function matches(text: string, cutoff: number, r: Row): boolean {
  if (text.includes("starts_with(id, 'dedupe_')")) {
    return (
      r.id.startsWith("dedupe_") && /^profiles\/[^/]+\/aggregates$/.test(r.collection) && r.updatedAt < cutoff
    );
  }
  const col = /collection = '([A-Za-z_]+)'/.exec(text)![1];
  return r.collection === col && typeof r.data.expiresAt === "number" && r.data.expiresAt < cutoff;
}

vi.mock("./client", () => ({
  sql: () => ({
    async query(text: string, params: unknown[]) {
      calls.push({ text, params });
      const [cutoff, limit] = params as [number, number];
      const gone = table.filter((r) => matches(text, cutoff, r)).slice(0, limit);
      table = table.filter((r) => !gone.includes(r));
      return [{ n: gone.length }];
    },
  }),
}));

const { sweepExpired, sweepSql, SWEEP_TARGETS } = await import("./sweep");

const NOW = Date.parse("2026-09-29T22:00:00Z");
const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  table = [];
  calls.length = 0;
});

describe("sweepExpired", () => {
  it("deletes only rows past their window", async () => {
    table = [
      { collection: "profiles/u1/aggregates", id: "dedupe_old", data: {}, updatedAt: NOW - 25 * HOUR },
      { collection: "profiles/u1/aggregates", id: "dedupe_new", data: {}, updatedAt: NOW - HOUR },
      { collection: "profiles/u1/aggregates", id: "recent", data: {}, updatedAt: NOW - 90 * 24 * HOUR },
      { collection: "grade_cache", id: "g1", data: { expiresAt: NOW - 1 }, updatedAt: 0 },
      { collection: "grade_cache", id: "g2", data: { expiresAt: NOW + HOUR }, updatedAt: 0 },
      { collection: "loginCodes", id: "111111", data: { expiresAt: NOW - 25 * HOUR }, updatedAt: 0 },
      // Expired an hour ago: kept for a day so a late try still reads "expired".
      { collection: "loginCodes", id: "222222", data: { expiresAt: NOW - HOUR }, updatedAt: 0 },
      { collection: "loginSessions", id: "n1", data: { expiresAt: NOW - 25 * HOUR }, updatedAt: 0 },
      // Not swept: a link row may be the live chat binding, not a one-time token.
      { collection: "telegramLinks", id: "t1", data: { expiresAt: NOW - 25 * HOUR }, updatedAt: 0 },
      { collection: "profiles", id: "u1", data: { expiresAt: 0 }, updatedAt: 0 },
    ];
    const deleted = await sweepExpired({ now: NOW, deadline: Date.now() + 5_000 });
    expect(deleted).toEqual({
      dedupe: 1,
      grade_cache: 1,
      loginCodes: 1,
      loginSessions: 1,
    });
    expect(table.map((r) => r.id).sort()).toEqual(["222222", "dedupe_new", "g2", "recent", "t1", "u1"]);
  });

  it("keeps going in batches while they come back full, and stops at the deadline", async () => {
    table = Array.from({ length: 2500 }, (_, i) => ({
      collection: "grade_cache",
      id: `g${i}`,
      data: { expiresAt: 0 },
      updatedAt: 0,
    }));
    const deleted = await sweepExpired({ now: NOW, deadline: Date.now() + 5_000 });
    expect(deleted.grade_cache).toBe(2500);
    expect(calls.filter((c) => c.text.includes("'grade_cache'")).length).toBe(3);

    calls.length = 0;
    await sweepExpired({ now: NOW, deadline: Date.now() - 1 });
    expect(calls).toEqual([]);
  });

  it("bounds every delete with a LIMIT and guards the expiresAt cast", () => {
    for (const t of SWEEP_TARGETS) {
      const text = sweepSql(t.where);
      expect(text).toContain("LIMIT $2");
      if (t.where.includes("expiresAt")) {
        expect(text).toContain("CASE WHEN jsonb_typeof(data #> '{expiresAt}') = 'number'");
      }
    }
  });

  it("the dedupe predicate matches documents_dedupe_updated_idx", () => {
    const schema = readFileSync(resolve(process.cwd(), "scripts/db/db-init.mjs"), "utf8");
    expect(schema).toContain("ON documents (updated_at) WHERE starts_with(id, 'dedupe_')");
    expect(SWEEP_TARGETS.find((t) => t.name === "dedupe")!.where).toContain(
      "starts_with(id, 'dedupe_')",
    );
  });
});
