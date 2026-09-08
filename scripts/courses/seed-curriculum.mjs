/**
 * Publish src/data/courses/curriculum.json into the Neon product store.
 *
 * The courses pages read `curriculum/ielts` through src/lib/db (Neon), so a
 * course added by scripts/courses/add-course.mjs is invisible in the app until it is
 * seeded here. (scripts/db/seed-firestore.mjs --only=curriculum still writes the
 * Firestore copy, which is fallback only.)
 *
 *   node scripts/courses/seed-curriculum.mjs            # publish
 *   node scripts/courses/seed-curriculum.mjs --dry-run  # show the diff, write nothing
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { neon } from "@neondatabase/serverless";
import { bustContentCache } from "../lib/bust-content-cache.mjs";

function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(process.cwd(), file), "utf8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env");
loadEnv(".env.local");

const dry = process.argv.includes("--dry-run") || process.argv.includes("--dry");

if (!process.env.DATABASE_URL) {
  console.error("✗ DATABASE_URL is not set");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL);

const local = JSON.parse(readFileSync("src/data/courses/curriculum.json", "utf8"));
const all = local.skills ?? [];

// A section marked `internal` in curriculum.json is not published. It goes to
// its own document instead, and `curriculum/ielts` — the doc the public
// /api/curriculum reads — never contains it. Only the website's admin-session
// loaders
// (`getViewerSections`) read the second document, so the isolation is in the
// data rather than in a UI check somebody can forget to write.
const skills = all.filter((s) => !s.internal);
const internal = all.filter((s) => s.internal);

const [row] = await sql`select data from documents where collection = 'curriculum' and id = 'ielts'`;
const live = row?.data?.skills ?? [];

/** Order-insensitive comparison — Neon returns jsonb with its own key order. */
const canon = (v) =>
  Array.isArray(v)
    ? v.map(canon)
    : v && typeof v === "object"
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]))
      : v;
const eq = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

const index = (list) =>
  new Map(list.flatMap((s) => (s.courses ?? []).map((c) => [`${s.key}/${c.slug}`, c])));
const liveIdx = index(live);
const localIdx = index(skills);

for (const [key, course] of localIdx) {
  const before = liveIdx.get(key);
  if (!before) console.log(`  create ${key} (${course.lessons?.length ?? 0} lessons)`);
  else if (!eq(before, course)) console.log(`  update ${key}`);
}
for (const key of liveIdx.keys()) if (!localIdx.has(key)) console.log(`  REMOVE ${key} (not in curriculum.json)`);

const same = eq(live, skills);
console.log(
  `curriculum: ${skills.length} skills · ${localIdx.size} courses${same ? " · already up to date" : ""}${dry ? " (dry run)" : ""}`,
);

if (!same && !dry) {
  await sql.query(
    `INSERT INTO documents (collection, id, data, updated_at)
     VALUES ('curriculum', 'ielts', $1::jsonb, now())
     ON CONFLICT (collection, id)
     DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [JSON.stringify({ skills })],
  );
  console.log("✓ published curriculum → Neon (curriculum/ielts)");
  // Curriculum is held for an hour in prod; without this the new content is
  // invisible until the TTL rolls over.
  await bustContentCache(["curriculum:ielts"]);
}

// ── Internal sections → curriculum/internal ──────────────────────────────────
const [internalRow] = await sql`select data from documents where collection = 'curriculum' and id = 'internal'`;
const liveInternal = internalRow?.data?.skills ?? [];
const internalSame = eq(liveInternal, internal);
const internalCourses = internal.reduce((n, s) => n + (s.courses?.length ?? 0), 0);

console.log(
  `internal: ${internal.length} skill(s) · ${internalCourses} course(s)${internalSame ? " · already up to date" : ""}${dry ? " (dry run)" : ""}`,
);

if (!internalSame && !dry) {
  await sql.query(
    `INSERT INTO documents (collection, id, data, updated_at)
     VALUES ('curriculum', 'internal', $1::jsonb, now())
     ON CONFLICT (collection, id)
     DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [JSON.stringify({ skills: internal })],
  );
  console.log("✓ published internal sections → Neon (curriculum/internal)");
  await bustContentCache(["curriculum:internal"]);
}
