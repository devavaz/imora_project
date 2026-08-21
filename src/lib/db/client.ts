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

let httpSql: NeonQueryFunction<false, false> | null = null;
let pool: Pool | null = null;

export function sql(): NeonQueryFunction<false, false> {
  if (!httpSql) httpSql = neon(requireDatabaseUrl());
  return httpSql;
}

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: requireDatabaseUrl(), max: 3 });
  }
  return pool;
}

export type SqlClient = {
  query: <T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ) => Promise<T[]>;
};

export function httpClient(): SqlClient {
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const rows = await sql().query(text, params);
      return rows as T[];
    },
  };
}

export async function withTransaction<T>(fn: (client: SqlClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const wrapped: SqlClient = {
      async query<R>(text: string, params: unknown[] = []) {
        const res = await client.query(text, params);
        return res.rows as R[];
      },
    };
    const result = await fn(wrapped);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* ignore */
    }
    throw err;
  } finally {
    client.release();
  }
}
