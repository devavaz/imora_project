import { neon, Pool, type NeonQueryFunction } from "@neondatabase/serverless";

function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add the Neon connection string to .env.local (dev) or the host env (prod).",
    );
  }
  return url;
}

function envNum(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

/**
 * Connections are **per function instance**, and there are as many instances as
 * the platform decides to run. A pool of 3 × 200 warm instances is 600 sockets
 * against a Neon compute that grants ~112 on the smallest size, so raising this
 * to "handle more load" is how a busy hour becomes `too_many_connections` for
 * everybody at once. Small pool + fail-fast acquisition + retry is the pattern;
 * `DB_POOL_MAX` exists to tune against a measured Neon limit, not to guess.
 */
const POOL_MAX = Math.max(1, Math.trunc(envNum("DB_POOL_MAX", 3)));

/**
 * How long `pool.connect()` may queue for a free socket. Unset (the pg default)
 * this is **infinite**: with every slot busy, requests pile up silently until
 * the platform kills the invocation at its own timeout, which surfaces to the
 * reader as a blank 504 rather than as an error the app can answer. Bounded, a
 * saturated pool raises `isRetryableDbError` → one retry → an honest 503.
 */
const CONNECT_TIMEOUT_MS = envNum("DB_CONNECT_TIMEOUT_MS", 8_000);

/**
 * Neon closes connections it considers idle (and autosuspends the compute
 * entirely). Recycling ours first means the pool hands out sockets the server
 * still believes in, instead of discovering the close on the next query.
 */
const IDLE_TIMEOUT_MS = envNum("DB_IDLE_TIMEOUT_MS", 20_000);

/**
 * A query with no ceiling holds its pool slot for the life of the instance —
 * one pathological plan takes a third of this instance's capacity with it and
 * never gives it back. Applied per transaction with `SET LOCAL` (scoped to the
 * transaction, no reset needed, works over both the WS and HTTP transports)
 * alongside `idle_in_transaction_session_timeout`, which is what stops a
 * half-finished transaction from holding its `FOR UPDATE` row locks — and so
 * every other submit for that learner — until the socket dies.
 */
const STATEMENT_TIMEOUT_MS = envNum("DB_STATEMENT_TIMEOUT_MS", 15_000);
const IDLE_IN_TX_TIMEOUT_MS = envNum("DB_IDLE_IN_TX_TIMEOUT_MS", 10_000);

/** Attempts, not retries: 2 means one original try and one retry. */
const MAX_ATTEMPTS = Math.max(1, Math.trunc(envNum("DB_MAX_ATTEMPTS", 2)));

let httpSql: NeonQueryFunction<false, false> | null = null;
let pool: Pool | null = null;

export function sql(): NeonQueryFunction<false, false> {
  if (!httpSql) httpSql = neon(requireDatabaseUrl());
  return httpSql;
}

export function getPool(): Pool {
  if (!pool) {
    const created = new Pool({
      connectionString: requireDatabaseUrl(),
      max: POOL_MAX,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
      idleTimeoutMillis: IDLE_TIMEOUT_MS,
    });

    // A `Pool` is an EventEmitter, and an EventEmitter with no `error` listener
    // **rethrows**: an idle client dropped by Neon (autosuspend, a compute
    // restart, a scale event) becomes an uncaught exception that takes the whole
    // function instance down, killing every other request in flight with it.
    // Nothing in development holds a connection idle long enough to see it,
    // which is exactly why it waits for real traffic to show up.
    created.on("error", (err: unknown) => {
      console.error(
        JSON.stringify({
          level: "error",
          event: "db_pool_error",
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    });

    pool = created;
  }
  return pool;
}

/**
 * Wraps a failure that must not be retried even though it looks transient —
 * a connection lost with `COMMIT` already in flight. Keeps the original as
 * `cause` so logs and `instrumentation.ts` still see the real error.
 */
class NonRetryableDbError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = "NonRetryableDbError";
  }
}

/**
 * Postgres and socket failures that say "this attempt died", never "this
 * statement is wrong". Retrying anything else just runs a bug twice.
 *
 *  - `40001` / `40P01` — serialization failure and deadlock. Expected under the
 *    concurrent `SELECT … FOR UPDATE` traffic a submit generates; the whole
 *    point of them is that the loser retries.
 *  - `08***` / `57P01` — the connection or the server went away mid-flight.
 *  - `53300` — Neon out of connection slots. A brief spike, not a bug.
 *  - The string checks catch the transport layer, which throws plain `Error`s
 *    with no `code` (`fetch failed` on the HTTP path, `Connection terminated
 *    unexpectedly` when the pool's socket closes under a query).
 */
export function isRetryableDbError(err: unknown): boolean {
  // Set deliberately by `withTransaction` past the point of no return; its
  // message still matches the transport checks below, so this comes first.
  if (err instanceof NonRetryableDbError) return false;
  const code = (err as { code?: unknown } | null)?.code;
  if (typeof code === "string") {
    if (
      code === "40001" || // serialization_failure
      code === "40P01" || // deadlock_detected
      code === "57P01" || // admin_shutdown
      code === "53300" || // too_many_connections
      code.startsWith("08") || // connection_exception family
      code === "ECONNRESET" ||
      code === "ETIMEDOUT" ||
      code === "EPIPE" ||
      code === "ECONNREFUSED"
    ) {
      return true;
    }
  }
  const message = err instanceof Error ? err.message : "";
  return (
    message.includes("Connection terminated") ||
    message.includes("connection terminated") ||
    message.includes("timeout exceeded when trying to connect") ||
    message.includes("Client has encountered a connection error") ||
    message.includes("socket hang up") ||
    message.includes("fetch failed") ||
    message.includes("terminating connection")
  );
}

/** Jittered backoff. Jitter matters: a synchronised retry is the spike again. */
function backoffMs(attempt: number): number {
  return 60 * 2 ** (attempt - 1) + Math.floor(Math.random() * 50);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function withRetry<T>(label: string, run: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await run();
    } catch (err) {
      lastErr = err;
      if (attempt === MAX_ATTEMPTS || !isRetryableDbError(err)) throw err;
      console.warn(
        JSON.stringify({
          level: "warn",
          event: "db_retry",
          op: label,
          attempt,
          message: err instanceof Error ? err.message : String(err),
        }),
      );
      await sleep(backoffMs(attempt));
    }
  }
  throw lastErr;
}

export type SqlClient = {
  query: <T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ) => Promise<T[]>;
};

/**
 * Is this statement safe to send twice?
 *
 * Only a pure read is, and the distinction is not academic here: the
 * untransacted write path compiles `FieldValue.increment` into
 * `jsonb_set(… current + $n …)`, which is **not** idempotent. A connection that
 * dies after the statement reached Neon but before the response came back is
 * indistinguishable from one that died before it arrived, so a blanket retry on
 * that path would silently pay a learner's XP twice. Reads carry no such
 * ambiguity, and they are the overwhelming majority of this transport's traffic.
 *
 * Deliberately strict — a statement this cannot prove is a read is not retried.
 */
function isReadOnlyStatement(text: string): boolean {
  const head = text.trimStart().slice(0, 6).toUpperCase();
  if (head !== "SELECT") return false;
  return !/\b(INSERT|UPDATE|DELETE|MERGE)\b/i.test(text);
}

export function httpClient(): SqlClient {
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const run = () => sql().query(text, params);
      const rows = isReadOnlyStatement(text)
        ? await withRetry("http.read", run)
        : await run();
      return rows as T[];
    },
  };
}

/**
 * Run `fn` inside one transaction, retrying the **whole** transaction when the
 * attempt died before `COMMIT` was sent.
 *
 * That cut-off is the correctness line, and it is why this tracks a flag rather
 * than just asking `isRetryableDbError`. A connection lost *after* `COMMIT` is
 * on the wire is genuinely ambiguous — the server may well have committed — so
 * retrying there could apply a learner's session twice. Before `COMMIT`, no
 * work can have landed, and a fresh attempt re-reads everything under new row
 * locks, which is what makes it equivalent to the first.
 */
export async function withTransaction<T>(fn: (client: SqlClient) => Promise<T>): Promise<T> {
  return withRetry("transaction", async () => {
    let committing = false;
    const client = await getPool().connect();
    try {
      // One round trip, not three: CLAUDE.md's own measurement is that a
      // submit is a handful of sequential round trips and that is the latency budget.
      await client.query(
        `BEGIN;
         SET LOCAL statement_timeout = ${STATEMENT_TIMEOUT_MS};
         SET LOCAL idle_in_transaction_session_timeout = ${IDLE_IN_TX_TIMEOUT_MS}`,
      );
      const wrapped: SqlClient = {
        async query<R>(text: string, params: unknown[] = []) {
          const res = await client.query(text, params);
          return res.rows as R[];
        },
      };
      const result = await fn(wrapped);
      committing = true;
      await client.query("COMMIT");
      return result;
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* ignore */
      }
      // Past the COMMIT the outcome is unknown; surface it rather than risk a
      // second application of the same write.
      if (committing) throw new NonRetryableDbError(err);
      throw err;
    } finally {
      client.release();
    }
  });
}
