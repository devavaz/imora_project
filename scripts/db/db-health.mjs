/**
 * Live health check against Neon. Does not print secrets.
 * Usage: node --env-file=.env.local scripts/db/db-health.mjs
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { neon, Pool } from "@neondatabase/serverless";

function loadEnv(file) {
  try {
    const raw = readFileSync(resolve(process.cwd(), file), "utf-8");
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {
    /* missing is fine */
  }
}
loadEnv(".env");
loadEnv(".env.local");

const failed = [];
const passed = [];
function ok(name, extra = "") {
  passed.push(name);
  console.log(`  PASS  ${name}${extra ? ` — ${extra}` : ""}`);
}
function fail(name, err) {
  failed.push(name);
  const msg = err instanceof Error ? err.message : String(err);
  console.log(`  FAIL  ${name} — ${msg}`);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

try {
  const u = new URL(url);
  console.log(
    `Connecting to ${u.hostname} / ${u.pathname.slice(1) || "neondb"} (user ${u.username})`,
  );
} catch {
  console.log("Connecting…");
}

const sql = neon(url);

// 1. HTTP ping
try {
  const [row] = await sql`SELECT 1::int AS n, now() AS ts`;
  if (row.n !== 1) throw new Error("unexpected ping");
  ok("HTTP connection", `server time ${row.ts}`);
} catch (e) {
  fail("HTTP connection", e);
}

// 2. Schema
try {
  const cols = await sql`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_name = 'documents'
    ORDER BY ordinal_position
  `;
  const names = cols.map((c) => c.column_name).join(",");
  if (!names.includes("collection") || !names.includes("data")) {
    throw new Error(`unexpected columns: ${names}`);
  }
  ok("documents table", names);
} catch (e) {
  fail("documents table", e);
}

// 3. Live row counts
try {
  const [c] = await sql`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE collection = 'profiles')::int AS profiles,
      COUNT(*) FILTER (WHERE collection = 'practice_sessions')::int AS sessions,
      COUNT(*) FILTER (WHERE collection = 'drills')::int AS drills,
      COUNT(*) FILTER (WHERE collection = 'lessons')::int AS lessons,
      COUNT(*) FILTER (WHERE collection = 'curriculum')::int AS curriculum
    FROM documents
  `;
  if (c.total < 1) throw new Error("table is empty — copy has not run");
  if (c.profiles < 1) throw new Error("no profiles");
  ok(
    "copied data",
    `${c.total} rows (profiles ${c.profiles}, sessions ${c.sessions}, drills ${c.drills}, lessons ${c.lessons}, curriculum ${c.curriculum})`,
  );
} catch (e) {
  fail("copied data", e);
}

// 4. Query a real profile
try {
  const top = await sql`
    SELECT id, data->>'displayName' AS name, (data->>'xp')::int AS xp
    FROM documents
    WHERE collection = 'profiles'
    ORDER BY NULLIF(data->>'xp','')::numeric DESC NULLS LAST
    LIMIT 1
  `;
  if (!top[0]?.id) throw new Error("no profile row");
  ok("read profile", `${top[0].name} xp=${top[0].xp}`);
} catch (e) {
  fail("read profile", e);
}

// 5. Query sessions by user_id
try {
  const [p] = await sql`
    SELECT id FROM documents WHERE collection = 'profiles' LIMIT 1
  `;
  const sessions = await sql`
    SELECT COUNT(*)::int AS n
    FROM documents
    WHERE collection = 'practice_sessions' AND data->>'user_id' = ${p.id}
  `;
  ok("session lookup", `${sessions[0].n} sessions for one user`);
} catch (e) {
  fail("session lookup", e);
}

// 6. Interactive transaction (Pool)
const pool = new Pool({ connectionString: url, max: 1 });
try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query("SELECT 2::int AS n");
    if (r.rows[0].n !== 2) throw new Error("bad tx select");
    await client.query("COMMIT");
    ok("interactive transaction");
  } finally {
    client.release();
  }
} catch (e) {
  fail("interactive transaction", e);
}

// 7. App store: write / increment / read / delete
const { db, FieldValue } = await import("../../src/lib/db/index.ts");
const testId = `__health_${Date.now()}__`;
const ref = db.collection("profiles").doc(testId);
try {
  await ref.set({ displayName: "HealthCheck", xp: 10, email: "health@test.local" });
  const created = await ref.get();
  if (!created.exists || created.data().xp !== 10) throw new Error("set/get mismatch");
  ok("store set/get", "xp=10");

  await db.runTransaction(async (tx) => {
    await tx.get(ref);
    tx.set(ref, { xp: FieldValue.increment(7) }, { merge: true });
  });
  const after = await ref.get();
  if (after.data().xp !== 17) throw new Error(`increment got ${after.data().xp}`);
  ok("store transaction increment", "10+7=17");

  const q = await db
    .collection("profiles")
    .where("email", "==", "health@test.local")
    .limit(1)
    .get();
  if (q.empty || q.docs[0].id !== testId) throw new Error("where query missed test doc");
  ok("store where query");
} catch (e) {
  fail("store write path", e);
} finally {
  try {
    await ref.delete();
    const gone = await ref.get();
    if (gone.exists) throw new Error("delete left the row");
    ok("store delete");
  } catch (e) {
    fail("store delete", e);
  }
  await pool.end().catch(() => {});
}

console.log("");
console.log(`${passed.length} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
console.log("Neon is working.");
