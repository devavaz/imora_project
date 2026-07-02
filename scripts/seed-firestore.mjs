/**
 * Seed ALL local IELTS content into Firestore so the DB is the single source
 * of truth. Idempotent — re-running overwrites each doc by a deterministic id.
 *
 * Collections written:
 *   cambridge_books   doc: <bookId>                     { id, title, publishedYear, testNumbers }
 *   cambridge_tests   doc: <bookId>__test-<n>           { book_id, test_number, data }
 *   curriculum        doc: ielts                        { skills }
 *   lessons           doc: <skill>__<course>__<lesson>  { skill, courseId, lessonId, body }
 *
 * Run:
 *   node scripts/seed-firestore.mjs
 *   node scripts/seed-firestore.mjs --dry-run
 *   node scripts/seed-firestore.mjs --only=lessons
 */

import { readFileSync, readdirSync } from "node:fs";
import { resolve, join, basename } from "node:path";
import admin from "firebase-admin";

// ── env (.env then .env.local, first wins) ──────────────────────────────────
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
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env");
loadEnv(".env.local");

const dryRun = process.argv.includes("--dry-run");
const onlyArg = process.argv.find((a) => a.startsWith("--only="));
const only = onlyArg ? new Set(onlyArg.slice("--only=".length).split(",").map((s) => s.trim())) : null;
const want = (name) => !only || only.has(name);

// ── admin init ──────────────────────────────────────────────────────────────
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) {
  console.error("✗ Missing Firebase admin env vars (NEXT_PUBLIC_FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).");
  process.exit(1);
}
if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();
const ROOT = process.cwd();

console.log(`${dryRun ? "DRY-RUN " : ""}Seeding Firestore → project "${projectId}"${only ? ` (only: ${[...only].join(", ")})` : ""}\n`);

// ── batched writer (Firestore caps at 500 ops/commit) ───────────────────────
function makeWriter() {
  let batch = db.batch();
  let n = 0;
  let committed = 0;
  return {
    async set(ref, data) {
      if (dryRun) { committed++; return; }
      batch.set(ref, data);
      n++;
      if (n >= 450) { await batch.commit(); batch = db.batch(); committed += n; n = 0; }
    },
    async flush() {
      if (!dryRun && n > 0) { await batch.commit(); committed += n; n = 0; }
      return committed;
    },
  };
}

function walk(dir, pred) {
  const out = [];
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, pred));
    else if (e.isFile() && pred(e.name)) out.push(full);
  }
  return out;
}

// ── 1. Cambridge books + tests ──────────────────────────────────────────────
async function seedCambridge() {
  const BOOKS_DIR = join(ROOT, "src/data/cambridge/books");
  let bookIds;
  try {
    bookIds = readdirSync(BOOKS_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch { console.log("  cambridge: no books dir, skipped"); return; }

  // Optional: restrict to specific books, e.g. --books=cambridge-3,cambridge-14
  const booksArg = process.argv.find((a) => a.startsWith("--books="));
  const bookFilter = booksArg
    ? new Set(booksArg.slice("--books=".length).split(",").map((s) => s.trim()))
    : null;

  const w = makeWriter();
  let books = 0, tests = 0;
  for (const bookId of bookIds) {
    if (bookFilter && !bookFilter.has(bookId)) continue;
    let book;
    try { book = JSON.parse(readFileSync(join(BOOKS_DIR, bookId, "book.json"), "utf8")); } catch { continue; }
    await w.set(db.collection("cambridge_books").doc(bookId), {
      id: book.id, title: book.title, publishedYear: book.publishedYear, testNumbers: book.testNumbers ?? [],
    });
    books++;
    for (const n of book.testNumbers ?? []) {
      let data;
      try { data = JSON.parse(readFileSync(join(BOOKS_DIR, bookId, `test-${n}.json`), "utf8")); } catch { continue; }
      await w.set(db.collection("cambridge_tests").doc(`${bookId}__test-${n}`), {
        book_id: bookId, test_number: n, data,
      });
      tests++;
    }
  }
  await w.flush();
  console.log(`  cambridge_books: ${books}  ·  cambridge_tests: ${tests}`);
}

// ── 2. Curriculum (single doc) ──────────────────────────────────────────────
async function seedCurriculum() {
  let raw;
  try { raw = JSON.parse(readFileSync(join(ROOT, "src/data/courses/curriculum.json"), "utf8")); } catch { console.log("  curriculum: not found, skipped"); return; }
  const w = makeWriter();
  await w.set(db.collection("curriculum").doc("ielts"), { skills: raw.skills ?? [] });
  await w.flush();
  const skills = (raw.skills ?? []).length;
  const courses = (raw.skills ?? []).reduce((a, s) => a + (s.courses?.length ?? 0), 0);
  console.log(`  curriculum: 1 doc (${skills} skills, ${courses} courses)`);
}

// ── 3. Lesson MDX bodies ────────────────────────────────────────────────────
async function seedLessons() {
  const DIR = join(ROOT, "src/data/courses/lessons");
  const files = walk(DIR, (n) => n.endsWith(".mdx"));
  const w = makeWriter();
  let count = 0;
  for (const file of files) {
    // .../lessons/<skill>/<courseId>/<lessonId>.mdx
    const parts = file.split("/");
    const lessonId = basename(file, ".mdx");
    const courseId = parts[parts.length - 2];
    const skill = parts[parts.length - 3];
    if (!skill || !courseId) continue;
    const body = readFileSync(file, "utf8");
    await w.set(db.collection("lessons").doc(`${skill}__${courseId}__${lessonId}`), {
      skill, courseId, lessonId, body,
    });
    count++;
  }
  await w.flush();
  console.log(`  lessons: ${count}`);
}

// ── 4. Dictation topics ─────────────────────────────────────────────────────
async function seedDictation() {
  const DATA_DIR = join(ROOT, "src/data/dictation");
  // Support multiple section files: section1.json, section2.json, …
  let files;
  try { files = readdirSync(DATA_DIR).filter((f) => f.endsWith(".json")); }
  catch { console.log("  dictation: no data dir, skipped"); return; }

  const w = makeWriter();
  let count = 0;
  for (const file of files) {
    let data;
    try { data = JSON.parse(readFileSync(join(DATA_DIR, file), "utf8")); } catch { continue; }
    const section = data.section;
    for (const topic of data.topics ?? []) {
      const docId = `section${section}__topic-${topic.id}`;
      await w.set(db.collection("dictation_topics").doc(docId), {
        section,
        ...topic,
      });
      count++;
    }
  }
  await w.flush();
  console.log(`  dictation_topics: ${count}`);
}

// ── run ─────────────────────────────────────────────────────────────────────
try {
  if (want("cambridge")) await seedCambridge();
  if (want("drills")) console.log("  drills: skipped (Firestore is the source of truth; no local drill library)");
  if (want("curriculum")) await seedCurriculum();
  if (want("lessons")) await seedLessons();
  if (want("dictation")) await seedDictation();
  console.log(`\n${dryRun ? "DRY-RUN complete — nothing written." : "✓ Seed complete."}`);
  process.exit(0);
} catch (err) {
  console.error("\n✗ Seed failed:", err);
  process.exit(1);
}
