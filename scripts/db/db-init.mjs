/**
 * Create the Neon documents table + indexes.
 * Usage: node scripts/db/db-init.mjs
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { neon } from "@neondatabase/serverless";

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

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✗ DATABASE_URL is not set");
  process.exit(1);
}

const sql = neon(url);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS documents (
  collection text NOT NULL,
  id text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (collection, id)
);

-- ── Index expressions MUST byte-match what src/lib/db/store.ts emits ──
-- The query builder filters with  data #> '{field}'  (jsonb) and orders with
-- data #>> '{field}'  (text) or NULLIF(data #>> '{field}','')::numeric.
-- Postgres matches expression indexes by parse-tree equality, so an index on
-- data->>'field' never fires for these queries. Partial WHERE predicates on
-- collection are avoided too (collection arrives as a bind parameter, which
-- defeats partial-index matching under generic plans) — collection is a
-- leading index column instead. Pinned by src/lib/db/store-sql.test.ts.

-- Drop the old ->>-based indexes (unusable, see above) and the collection
-- index (redundant: the PK already leads with collection).
DROP INDEX IF EXISTS documents_collection_idx;
DROP INDEX IF EXISTS documents_user_id_idx;
DROP INDEX IF EXISTS documents_sessions_user_tab_at_idx;
DROP INDEX IF EXISTS documents_sessions_completed_at_idx;
DROP INDEX IF EXISTS documents_profiles_xp_idx;
DROP INDEX IF EXISTS documents_profiles_email_idx;
DROP INDEX IF EXISTS documents_profiles_tg_idx;
DROP INDEX IF EXISTS documents_referrals_teacher_idx;
DROP INDEX IF EXISTS documents_codes_teacher_idx;
DROP INDEX IF EXISTS documents_partners_code_idx;
DROP INDEX IF EXISTS documents_partners_status_idx;
DROP INDEX IF EXISTS documents_orders_promo_idx;
DROP INDEX IF EXISTS documents_orders_teacher_meta_idx;

-- Any "collection + user_id ==" lookup.
CREATE INDEX IF NOT EXISTS documents_user_id_idx
  ON documents (collection, (data #> '{user_id}'));

-- practice_sessions per user (+ optional tab), newest first.
CREATE INDEX IF NOT EXISTS documents_sessions_user_tab_at_idx
  ON documents (
    collection,
    (data #> '{user_id}'),
    (data #> '{tab}'),
    (data #>> '{completed_at}') DESC NULLS LAST
  );

-- Recent sessions across all users (admin activity feed).
CREATE INDEX IF NOT EXISTS documents_sessions_completed_at_idx
  ON documents (collection, (data #>> '{completed_at}') DESC NULLS LAST, id DESC);

-- Leaderboard: profiles by xp (numeric order path in the builder).
CREATE INDEX IF NOT EXISTS documents_profiles_xp_idx
  ON documents (
    collection,
    ((NULLIF(data #>> '{xp}', ''))::numeric) DESC NULLS LAST,
    id DESC
  );

CREATE INDEX IF NOT EXISTS documents_profiles_email_idx
  ON documents (collection, (data #> '{email}'));

-- Hourly Telegram cron: profiles with reminders enabled.
CREATE INDEX IF NOT EXISTS documents_profiles_tg_idx
  ON documents (collection, (data #> '{telegramRemindersEnabled}'));

-- Daily expiry sweep (src/lib/db/sweep.ts): submit-dedupe markers by age.
-- They live under every profile's aggregates subcollection, so no collection
-- prefix can find them -- without this the sweep is a scan of the whole table.
-- The predicate must stay byte-identical to the sweep's starts_with(...).
CREATE INDEX IF NOT EXISTS documents_dedupe_updated_idx
  ON documents (updated_at) WHERE starts_with(id, 'dedupe_');

-- Covers referrals AND referral_codes (both filter on teacherUid).
CREATE INDEX IF NOT EXISTS documents_teacher_uid_idx
  ON documents (collection, (data #> '{teacherUid}'));

CREATE INDEX IF NOT EXISTS documents_partners_code_idx
  ON documents (collection, (data #> '{code}'));

CREATE INDEX IF NOT EXISTS documents_partners_status_idx
  ON documents (collection, (data #> '{status}'));

CREATE INDEX IF NOT EXISTS documents_orders_promo_idx
  ON documents (collection, (data #> '{promoCode}'));

CREATE INDEX IF NOT EXISTS documents_orders_teacher_meta_idx
  ON documents (collection, (data #> '{meta,teacherUid}'));

-- Daily drills by question type (+ difficulty for the per-level counts).
-- Both the list page's projected SQL (src/data/drills/list.ts) and the count
-- queries in src/data/drills/counts.ts filter on these, and without the index
-- each one sequentially scanned every document in the table -- pulling ~3MB of
-- drill bodies off disk to answer a question about 65 rows.
CREATE INDEX IF NOT EXISTS documents_drills_type_idx
  ON documents (
    collection,
    (data #> '{question_type}'),
    (data #> '{difficulty}')
  );

-- Weekly leaderboard: one division's board, ranked.
-- src/lib/leaderboard/queries.ts writes these expressions by hand and they
-- must byte-match, or the RANK() query degrades to a scan of the whole table.
-- (No semicolons in these comments -- this SCHEMA string is split on them.)
CREATE INDEX IF NOT EXISTS documents_leaderboard_scores_idx
  ON documents (
    collection,
    (data #>> '{season_id}'),
    (data #>> '{division_id}'),
    (COALESCE((NULLIF(data #>> '{xp}', ''))::numeric, 0)) DESC,
    (data #>> '{first_at}') ASC
  );

-- Division count per tier, for the 'Division 2 of 4' label.
CREATE INDEX IF NOT EXISTS documents_leaderboard_tier_idx
  ON documents (collection, (data #>> '{season_id}'), (data #>> '{tier}'));
`;

const statements = SCHEMA.split(";")
  .map((s) => s.trim())
  .filter(Boolean);

for (const stmt of statements) {
  await sql.query(stmt);
}

const [row] = await sql`SELECT COUNT(*)::int AS n FROM documents`;
console.log(`✓ Neon documents table ready (${row.n} rows)`);
