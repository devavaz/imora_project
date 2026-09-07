/**
 * Publish lesson MDX bodies from disk into the Neon product store.
 *
 * `src/data/courses/lessons/**.mdx` is the source of truth; the lesson page
 * reads `lessons/<skill>__<course>__<lesson>` through src/lib/db (Neon), so an
 * edited file is invisible until it is seeded here. (scripts/db/seed-firestore.mjs
 * --only=lessons still writes the Firestore copy, which is fallback only.)
 *
 *   node scripts/courses/seed-lessons.mjs                 # publish every lesson
 *   node scripts/courses/seed-lessons.mjs --dry-run       # show what would change
 *   node scripts/courses/seed-lessons.mjs start           # one skill
 *   node scripts/courses/seed-lessons.mjs start ielts-101 # one course
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, basename, resolve } from "node:path";
import { neon } from "@neondatabase/serverless";
import { bustContentCache } from "../lib/bust-content-cache.mjs";
import { cleanLessonBody } from "./lesson-clean.mjs";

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

const args = process.argv.slice(2);
const dry = args.includes("--dry-run") || args.includes("--dry");
const [onlySkill, onlyCourse] = args.filter((a) => !a.startsWith("--"));

if (!process.env.DATABASE_URL) {
  console.error("✗ DATABASE_URL is not set");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL);

const DIR = "src/data/courses/lessons";
const files = [];
(function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p);
    else if (entry.endsWith(".mdx")) files.push(p);
  }
})(DIR);

const docs = [];
for (const file of files) {
  const parts = file.split("/");
  const lessonId = basename(file, ".mdx");
  const courseId = parts.at(-2);
  const skill = parts.at(-3);
  if (!skill || !courseId) continue;
  if (onlySkill && skill !== onlySkill) continue;
  if (onlyCourse && courseId !== onlyCourse) continue;
  const raw = readFileSync(file, "utf8");
  // Never publish a generator sign-off ("Summary of Work Done…") as lesson copy.
  const body = cleanLessonBody(raw);
  if (body !== raw) console.log(`  cleaned body (commentary/LaTeX): ${skill}/${courseId}/${lessonId}`);
  docs.push({ id: `${skill}__${courseId}__${lessonId}`, data: { skill, courseId, lessonId, body } });
}

const existing = new Map(
  (await sql`select id, data->>'body' as body from documents where collection = 'lessons'`)
    .map((r) => [r.id, r.body]),
);
const changed = docs.filter((d) => existing.get(d.id) !== d.data.body);

console.log(`lessons on disk: ${docs.length} · changed: ${changed.length}${dry ? " (dry run)" : ""}`);
for (const d of changed) console.log(`  ${existing.has(d.id) ? "update" : "create"} ${d.id}`);

if (!dry && changed.length) {
  for (let i = 0; i < changed.length; i += 100) {
    const batch = changed.slice(i, i + 100);
    await sql.query(
      `INSERT INTO documents (collection, id, data, updated_at)
       SELECT 'lessons', i, d::jsonb, now()
       FROM unnest($1::text[], $2::text[]) AS t(i, d)
       ON CONFLICT (collection, id)
       DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [batch.map((b) => b.id), batch.map((b) => JSON.stringify(b.data))],
    );
  }
  console.log(`✓ published ${changed.length} lesson${changed.length === 1 ? "" : "s"}`);
  // Lesson bodies are held for an hour in prod. Clear the whole content cache
  // rather than 300-odd individual keys — the route caps `keys` at 50.
  await bustContentCache();
}
