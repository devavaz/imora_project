/**
 * Copy operational Firestore collections into Neon `documents`.
 * Does not copy Cambridge tests (those stay on disk).
 *
 * Usage:
 *   node scripts/db/migrate-firestore-to-neon.mjs
 *   node scripts/db/migrate-firestore-to-neon.mjs --dry-run
 */
import { neon } from "@neondatabase/serverless";
import { db as firestore } from "../lib/fb.mjs";

const dry = process.argv.includes("--dry-run");
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✗ DATABASE_URL is not set");
  process.exit(1);
}
const sql = neon(url);

const TOP_LEVEL = [
  "profiles",
  "practice_sessions",
  "study_plans",
  "telegramChats",
  "telegramLinks",
  "loginCodes",
  "loginUsers",
  "payment_orders",
  "teacher_partners",
  "referral_codes",
  "referrals",
  "vocab_saved",
  "vocab_progress",
  "ai_usage",
  "grade_usage",
  "grade_cache",
  "feedback",
  "drills",
  "cambridge_assets",
];

function toJson(value) {
  if (value == null) return value;
  if (typeof value.toDate === "function") {
    try {
      return value.toDate().toISOString();
    } catch {
      return String(value);
    }
  }
  if (typeof value.toMillis === "function" && typeof value.seconds === "number") {
    return new Date(value.toMillis()).toISOString();
  }
  if (Array.isArray(value)) return value.map(toJson);
  if (typeof value === "object") {
    if (value.constructor && value.constructor.name === "DocumentReference") {
      return { _ref: value.path };
    }
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = toJson(v);
    return out;
  }
  return value;
}

async function upsertMany(rows) {
  if (dry || rows.length === 0) return;
  const collections = rows.map((r) => r.collection);
  const ids = rows.map((r) => r.id);
  const payloads = rows.map((r) => JSON.stringify(r.data));
  await sql.query(
    `INSERT INTO documents (collection, id, data, updated_at)
     SELECT c, i, d::jsonb, now()
     FROM unnest($1::text[], $2::text[], $3::text[]) AS t(c, i, d)
     ON CONFLICT (collection, id)
     DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [collections, ids, payloads],
  );
}

async function upsert(collection, id, data) {
  await upsertMany([{ collection, id, data }]);
}

async function copyCollection(name) {
  let copied = 0;
  let cursor = null;
  for (;;) {
    let q = firestore.collection(name).orderBy("__name__").limit(200);
    if (cursor) q = q.startAfter(cursor);
    const snap = await q.get();
    if (snap.empty) break;
    await upsertMany(
      snap.docs.map((doc) => ({
        collection: name,
        id: doc.id,
        data: toJson(doc.data()) ?? {},
      })),
    );
    copied += snap.size;
    cursor = snap.docs[snap.docs.length - 1];
    if (snap.size < 200) break;
  }
  return copied;
}

async function copySubcollections(parentName, subNames) {
  let copied = 0;
  const parents = await firestore.collection(parentName).select().get();
  for (const parent of parents.docs) {
    for (const sub of subNames) {
      const snap = await parent.ref.collection(sub).get();
      for (const doc of snap.docs) {
        await upsert(`${parentName}/${parent.id}/${sub}`, doc.id, toJson(doc.data()) ?? {});
        copied++;
      }
    }
  }
  return copied;
}

async function copyNamedDoc(path) {
  const snap = await firestore.doc(path).get();
  if (!snap.exists) return 0;
  const parts = path.split("/");
  const id = parts.pop();
  const collection = parts.join("/");
  await upsert(collection, id, toJson(snap.data()) ?? {});
  return 1;
}

console.log(dry ? "Dry run — no writes" : "Copying Firestore → Neon");

for (const name of TOP_LEVEL) {
  process.stdout.write(`  ${name}… `);
  const n = await copyCollection(name);
  console.log(n);
}

process.stdout.write("  profiles/{uid}/dailyActivity+aggregates… ");
console.log(await copySubcollections("profiles", ["dailyActivity", "aggregates"]));

process.stdout.write("  users/{uid}/courses+meta… ");
console.log(await copySubcollections("users", ["courses", "meta"]));

process.stdout.write("  curriculum/ielts… ");
console.log(await copyNamedDoc("curriculum/ielts"));

process.stdout.write("  drills_meta/daily… ");
console.log(await copyNamedDoc("drills_meta/daily"));

process.stdout.write("  lessons… ");
console.log(await copyCollection("lessons"));

if (!dry) {
  const [row] = await sql`SELECT COUNT(*)::int AS n FROM documents`;
  console.log(`Done. Neon documents: ${row.n}`);
} else {
  console.log("Done (dry-run).");
}
