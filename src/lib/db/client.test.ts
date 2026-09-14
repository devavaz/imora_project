import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The resilience contract of the Neon adapter. Every case here is a production
 * failure mode that development traffic cannot produce: a connection Neon drops
 * while it was idle, a pool with no free socket, a serialization loser under
 * concurrent submits. They are pinned because each fix is one line that reads
 * like boilerplate and deletes cleanly.
 */

const pg = vi.hoisted(() => ({
  client: {
    query: vi.fn(),
    release: vi.fn(),
  },
  connect: vi.fn(),
  poolOn: vi.fn(),
  httpQuery: vi.fn(),
}));

vi.mock("@neondatabase/serverless", () => ({
  neon: () => ({ query: pg.httpQuery }),
  Pool: class {
    on = pg.poolOn;
    connect = pg.connect;
  },
}));

process.env.DATABASE_URL = "postgresql://u:p@example.neon.tech/db";

import { getPool, httpClient, isRetryableDbError, withTransaction } from "./client";

/** A `pg`-shaped failure: the `code` is what the driver actually sets. */
function dbError(message: string, code?: string): Error {
  const err = new Error(message);
  if (code) (err as Error & { code: string }).code = code;
  return err;
}

beforeEach(() => {
  vi.clearAllMocks();
  pg.connect.mockResolvedValue(pg.client);
  pg.client.query.mockResolvedValue({ rows: [] });
  pg.httpQuery.mockResolvedValue([]);
});

describe("isRetryableDbError", () => {
  it.each([
    ["serialization failure", dbError("could not serialize access", "40001")],
    ["deadlock", dbError("deadlock detected", "40P01")],
    ["connection exception", dbError("connection failure", "08006")],
    ["admin shutdown", dbError("terminating connection", "57P01")],
    ["out of connection slots", dbError("sorry, too many clients", "53300")],
    ["reset socket", dbError("read ECONNRESET", "ECONNRESET")],
    ["pool acquisition", dbError("timeout exceeded when trying to connect")],
    ["dropped mid-query", dbError("Connection terminated unexpectedly")],
    ["http transport", dbError("fetch failed")],
  ])("retries a %s", (_label, err) => {
    expect(isRetryableDbError(err)).toBe(true);
  });

  it.each([
    ["a syntax error", dbError('syntax error at or near "slect"', "42601")],
    ["a unique violation", dbError("duplicate key value", "23505")],
    ["a check violation", dbError("violates check constraint", "23514")],
    ["a bug in our own code", new TypeError("x is not a function")],
  ])("does not retry %s", (_label, err) => {
    expect(isRetryableDbError(err)).toBe(false);
  });
});

describe("pool", () => {
  // One `it`, because the pool is memoised per module: only the first
  // `getPool()` of the run constructs one and registers the listener.
  it("listens for 'error', so a dropped idle client cannot crash the instance", () => {
    getPool();
    const registered = pg.poolOn.mock.calls.find((c) => c[0] === "error");
    expect(registered).toBeDefined();
    // An EventEmitter with no `error` listener rethrows; with this one, the
    // event that Neon's autosuspend produces is just a log line.
    expect(() =>
      registered![1](dbError("Connection terminated unexpectedly")),
    ).not.toThrow();
  });
});

describe("withTransaction", () => {
  it("bounds statement and idle-in-transaction time in the BEGIN round trip", async () => {
    await withTransaction(async () => "ok");
    const opening = pg.client.query.mock.calls[0][0] as string;
    expect(opening).toContain("BEGIN");
    expect(opening).toContain("statement_timeout");
    expect(opening).toContain("idle_in_transaction_session_timeout");
  });

  it("retries the whole transaction when the attempt died before COMMIT", async () => {
    const body = vi
      .fn()
      .mockRejectedValueOnce(dbError("could not serialize access", "40001"))
      .mockResolvedValueOnce("second attempt");

    await expect(withTransaction(body)).resolves.toBe("second attempt");
    expect(body).toHaveBeenCalledTimes(2);
    // A retried attempt must take a fresh connection, not reuse the poisoned one.
    expect(pg.connect).toHaveBeenCalledTimes(2);
    expect(pg.client.release).toHaveBeenCalledTimes(2);
  });

  it("rolls back and releases the connection on a failure it will not retry", async () => {
    await expect(
      withTransaction(async () => {
        throw dbError("duplicate key value", "23505");
      }),
    ).rejects.toThrow("duplicate key value");

    expect(pg.client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(pg.client.release).toHaveBeenCalledTimes(1);
    expect(pg.connect).toHaveBeenCalledTimes(1);
  });

  it("does NOT retry a connection lost with COMMIT in flight", async () => {
    // The ambiguous case: the server may have committed. Retrying would apply
    // the learner's session — and its XP — a second time.
    pg.client.query.mockImplementation(async (text: string) => {
      if (text === "COMMIT") throw dbError("Connection terminated unexpectedly");
      return { rows: [] };
    });

    const body = vi.fn().mockResolvedValue("done");
    await expect(withTransaction(body)).rejects.toThrow("Connection terminated");
    expect(body).toHaveBeenCalledTimes(1);
  });

  it("gives up after the attempt budget rather than hammering a down database", async () => {
    pg.connect.mockRejectedValue(dbError("timeout exceeded when trying to connect"));
    await expect(withTransaction(async () => "never")).rejects.toThrow(
      "timeout exceeded",
    );
    expect(pg.connect).toHaveBeenCalledTimes(2);
  });
});

describe("httpClient", () => {
  it("retries a read", async () => {
    pg.httpQuery
      .mockRejectedValueOnce(dbError("fetch failed"))
      .mockResolvedValueOnce([{ data: {} }]);

    await expect(
      httpClient().query("SELECT data FROM documents WHERE id = $1", ["u1"]),
    ).resolves.toEqual([{ data: {} }]);
    expect(pg.httpQuery).toHaveBeenCalledTimes(2);
  });

  it("does NOT retry a write", async () => {
    // `FieldValue.increment` compiles to `jsonb_set(… current + $n …)` on this
    // path. Sending it twice pays the XP twice.
    pg.httpQuery.mockRejectedValue(dbError("Connection terminated unexpectedly"));

    await expect(
      httpClient().query(
        `UPDATE documents SET data = jsonb_set(data, '{xp}', to_jsonb((data #>> '{xp}')::numeric + $1))`,
        [25],
      ),
    ).rejects.toThrow("Connection terminated");
    expect(pg.httpQuery).toHaveBeenCalledTimes(1);
  });

  it("does not mistake a write dressed as a subquery for a read", async () => {
    pg.httpQuery.mockRejectedValue(dbError("fetch failed"));
    await expect(
      httpClient().query("SELECT * FROM (INSERT INTO documents DEFAULT VALUES RETURNING *) t"),
    ).rejects.toThrow("fetch failed");
    expect(pg.httpQuery).toHaveBeenCalledTimes(1);
  });
});
