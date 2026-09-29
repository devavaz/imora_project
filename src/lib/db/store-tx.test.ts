import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Round-trip packing inside a transaction: `getAll`, `getOrCreate`, and the
 * buffered-write flush. Same client double as store-write.test.ts — every
 * `clients.transaction` call is one statement on the wire.
 */
const clients = vi.hoisted(() => ({
  http: vi.fn(),
  transaction: vi.fn(),
  begin: vi.fn(),
  commit: vi.fn(),
  rollback: vi.fn(),
}));

vi.mock("./client", () => ({
  httpClient: () => ({ query: clients.http }),
  withTransaction: async (fn: (client: { query: typeof clients.transaction }) => Promise<unknown>) => {
    clients.begin();
    try {
      const result = await fn({ query: clients.transaction });
      clients.commit();
      return result;
    } catch (error) {
      clients.rollback();
      throw error;
    }
  },
}));

import { db, txGetAll, txGetOrCreate, type Tx } from "./store";
import { FieldValue } from "./field-value";

beforeEach(() => {
  vi.resetAllMocks();
  clients.http.mockResolvedValue([]);
  clients.transaction.mockResolvedValue([]);
});

const doc = (path: string) => db.doc(path);
const sqlAt = (i: number) => clients.transaction.mock.calls[i]![0] as string;
const paramsAt = (i: number) => clients.transaction.mock.calls[i]![1] as unknown[];

describe("tx.getAll", () => {
  it("reads and locks several documents in one statement, in the given order", async () => {
    clients.transaction.mockResolvedValueOnce([
      { collection: "profiles/u1/aggregates", id: "recent", data: { sessions: [1] } },
      { collection: "profiles", id: "u1", data: { xp: 5 } },
    ]);
    const refs = [doc("profiles/u1"), doc("profiles/u1/aggregates/recent"), doc("profiles/u1/aggregates/missing")];
    await db.runTransaction(async (tx) => {
      const snaps = await tx.getAll!(refs);
      expect(snaps.map((s) => s.exists)).toEqual([true, true, false]);
      expect(snaps[0]!.data()).toEqual({ xp: 5 });
      expect(snaps[1]!.data()).toEqual({ sessions: [1] });
      // Served from the cache: no further statement for any of the three.
      expect((await tx.get(refs[2]!)).exists).toBe(false);
      expect((await tx.get(refs[0]!)).data()).toEqual({ xp: 5 });
    });
    expect(clients.transaction).toHaveBeenCalledTimes(1);
    expect(sqlAt(0)).toContain("WITH ORDINALITY");
    expect(sqlAt(0)).toContain("ORDER BY k.ord");
    expect(sqlAt(0)).toContain("FOR UPDATE OF d");
    expect(paramsAt(0)).toEqual([
      ["profiles", "profiles/u1/aggregates", "profiles/u1/aggregates"],
      ["u1", "recent", "missing"],
    ]);
  });

  it("skips refs already read and uses the single-row SELECT for one", async () => {
    clients.transaction.mockResolvedValueOnce([{ data: { xp: 1 } }]).mockResolvedValueOnce([]);
    await db.runTransaction(async (tx) => {
      await tx.get(doc("profiles/u1"));
      const snaps = await tx.getAll!([doc("profiles/u1"), doc("profiles/u2"), doc("profiles/u2")]);
      expect(snaps.map((s) => s.exists)).toEqual([true, false, false]);
    });
    expect(clients.transaction).toHaveBeenCalledTimes(2);
    expect(sqlAt(1)).toBe("SELECT data FROM documents WHERE collection = $1 AND id = $2 FOR UPDATE");
    expect(paramsAt(1)).toEqual(["profiles", "u2"]);
  });

  it("txGetAll falls back to sequential gets on a Tx without getAll", async () => {
    const seen: string[] = [];
    const fake = { get: async (ref: { path: string }) => (seen.push(ref.path), { exists: false }) } as unknown as Tx;
    await txGetAll(fake, [doc("a/1"), doc("b/2")]);
    expect(seen).toEqual(["a/1", "b/2"]);
  });
});

describe("tx.getOrCreate", () => {
  it("claims and locks in one statement and caches the latest row", async () => {
    clients.transaction.mockResolvedValueOnce([{ data: { index: 3, filled: 7 } }]);
    await db.runTransaction(async (tx) => {
      const snap = await tx.getOrCreate!(doc("leaderboard_divisions/s__bronze"), { index: 1, filled: 0 });
      expect(snap.data()).toEqual({ index: 3, filled: 7 });
      expect((await tx.get(doc("leaderboard_divisions/s__bronze"))).data()).toEqual({ index: 3, filled: 7 });
    });
    expect(clients.transaction).toHaveBeenCalledTimes(1);
    expect(sqlAt(0)).toContain("DO UPDATE SET data = documents.data RETURNING data");
    expect(JSON.parse(paramsAt(0)[2] as string)).toEqual({ index: 1, filled: 0 });
  });

  it("txGetOrCreate falls back to claim then get", async () => {
    const calls: string[] = [];
    const fake = {
      claim: async () => (calls.push("claim"), true),
      get: async () => (calls.push("get"), { exists: true }),
    } as unknown as Tx;
    await txGetOrCreate(fake, doc("a/1"), {});
    expect(calls).toEqual(["claim", "get"]);
  });
});

describe("buffered write flush", () => {
  it("packs a transaction's writes into one statement of CTEs", async () => {
    clients.transaction.mockImplementation(async (sql: string) =>
      sql.startsWith("WITH") ? [{ w0: 1, w1: 1, w2: 1, w3: 1 }] : [],
    );
    await db.runTransaction(async (tx) => {
      tx.set(doc("practice_sessions/s1"), { xp_earned: 5 });
      tx.set(doc("profiles/u1"), { xp: FieldValue.increment(5) }, { merge: true });
      tx.update(doc("profiles/u2"), { gone: FieldValue.delete() });
      tx.delete(doc("profiles/u3"));
    });
    expect(clients.transaction).toHaveBeenCalledTimes(1);
    const text = sqlAt(0);
    expect(text).toMatch(/^WITH w0 AS \(INSERT/);
    expect(text).toContain("w2 AS (UPDATE documents SET data = (documents.data || $");
    expect(text).toContain("w3 AS (DELETE FROM documents WHERE collection = $");
    expect(text).toContain("(SELECT count(*) FROM w3)::int AS w3");
    // Every placeholder is bound, and each write got its own collection/id.
    const params = paramsAt(0);
    const max = Math.max(...[...text.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])));
    expect(max).toBe(params.length);
    expect(params.filter((p) => p === "profiles")).toHaveLength(3);
  });

  it("rejects an update of a missing row reported by the packed statement", async () => {
    clients.transaction.mockResolvedValueOnce([{ w0: 1, w1: 0 }]);
    await expect(
      db.runTransaction(async (tx) => {
        tx.set(doc("profiles/u1"), { a: 1 });
        tx.update(doc("profiles/u2"), { a: 1 });
      }),
    ).rejects.toThrow("No document to update: profiles/u2");
    expect(clients.rollback).toHaveBeenCalledOnce();
  });

  it("applies arrayUnion to a row this transaction holds without re-reading it", async () => {
    clients.transaction
      .mockResolvedValueOnce([{ data: { ids: ["a"], keep: true } }])
      .mockResolvedValueOnce([{ w0: 1, w1: 1 }]);
    await db.runTransaction(async (tx) => {
      await tx.get(doc("profiles/u1/aggregates/completed_drills"));
      tx.set(doc("profiles/u1/aggregates/completed_drills"), { ids: FieldValue.arrayUnion("a", "b") }, { merge: true });
      tx.set(doc("profiles/u1/aggregates/recent"), { sessions: [] });
    });
    expect(clients.transaction).toHaveBeenCalledTimes(2);
    expect(sqlAt(1)).toContain("DO UPDATE SET data = EXCLUDED.data");
    expect(JSON.parse(paramsAt(1)[2] as string)).toEqual({ ids: ["a", "b"], keep: true });
  });

  it("locks a row read as missing before patching it, after the writes queued ahead", async () => {
    clients.transaction
      .mockResolvedValueOnce([]) // get: missing, so no lock is held
      .mockResolvedValueOnce([]) // the write queued before it
      .mockResolvedValueOnce([{ data: { ids: ["concurrent"] } }]) // locking insert
      .mockResolvedValueOnce([]); // patched upsert
    await db.runTransaction(async (tx) => {
      await tx.get(doc("profiles/u1/aggregates/completed_drills"));
      tx.set(doc("practice_sessions/s1"), { a: 1 });
      tx.set(doc("profiles/u1/aggregates/completed_drills"), { ids: FieldValue.arrayUnion("b") }, { merge: true });
    });
    expect(clients.transaction).toHaveBeenCalledTimes(4);
    expect(paramsAt(1)).toEqual(["practice_sessions", "s1", JSON.stringify({ a: 1 })]);
    expect(sqlAt(2)).toContain("DO UPDATE SET data = documents.data RETURNING data");
    expect(JSON.parse(paramsAt(3)[2] as string)).toEqual({ ids: ["concurrent", "b"] });
  });

  it("never modifies one row twice in a statement, and never patches a stale cache", async () => {
    clients.transaction
      .mockResolvedValueOnce([{ data: { ids: ["a"] } }]) // get
      .mockResolvedValueOnce([]) // first write
      .mockResolvedValueOnce([{ data: { ids: ["a"], n: 1 } }]) // locking re-read
      .mockResolvedValueOnce([]); // patched upsert
    await db.runTransaction(async (tx) => {
      const ref = doc("profiles/u1/aggregates/completed_drills");
      await tx.get(ref);
      tx.set(ref, { n: 1 }, { merge: true });
      tx.set(ref, { ids: FieldValue.arrayUnion("b") }, { merge: true });
    });
    expect(clients.transaction).toHaveBeenCalledTimes(4);
    expect(sqlAt(1)).not.toMatch(/^WITH/);
    expect(JSON.parse(paramsAt(3)[2] as string)).toEqual({ ids: ["a", "b"], n: 1 });
  });

  it("commits a WriteBatch in one statement", async () => {
    clients.transaction.mockResolvedValueOnce([{ w0: 1, w1: 1, w2: 1 }]);
    await db
      .batch()
      .set(doc("a/1"), { x: 1 })
      .set(doc("a/2"), { x: FieldValue.increment(1) }, { merge: true })
      .delete(doc("a/3"))
      .commit();
    expect(clients.begin).toHaveBeenCalledTimes(1);
    expect(clients.transaction).toHaveBeenCalledTimes(1);
    expect(sqlAt(0)).toMatch(/^WITH w0 AS/);
  });
});
