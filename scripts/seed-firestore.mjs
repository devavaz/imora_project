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
 * Cambridge JSON under `src/data/cambridge/books/` is the authoring source of
 * truth (get9admin writes there). Firestore is the production fallback. Seed
 * creates missing tests by default; pass `--force` to push local JSON
 * (including `title` / `layout` edits) over existing Firestore docs.
 *
 * Run:
 *   node scripts/seed-firestore.mjs
 *   node scripts/seed-firestore.mjs --dry-run
 *   node scripts/seed-firestore.mjs --only=lessons
 *   node scripts/seed-firestore.mjs --only=cambridge --books=cambridge-19 --force
 */

import { readFileSync, readdirSync } from "node:fs";
import { resolve, join, basename } from "node:path";
import admin from "firebase-admin";
import { cleanLessonBody } from "./courses/lesson-clean.mjs";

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
const force  = process.argv.includes("--force");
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

// ── batched writer ──────────────────────────────────────────────────────────
// Firestore limits: 500 ops/commit and ~10 MiB request size. Cambridge test
// docs average ~125KB, so packing hundreds of sets into one commit trips the
// size limit and the default 60s gRPC deadline (DEADLINE_EXCEEDED).
const BATCH_MAX_OPS = 40;
const BATCH_MAX_BYTES = 6 * 1024 * 1024; // stay well under the 10 MiB cap
const BATCH_MAX_RETRIES = 5;

function estimateBytes(data) {
  try {
    return Buffer.byteLength(JSON.stringify(data), "utf8");
  } catch {
    return 256 * 1024;
  }
}

function isRetryableFirestoreError(err) {
  const code = err?.code;
  // gRPC: 4 DEADLINE_EXCEEDED, 8 RESOURCE_EXHAUSTED, 13 INTERNAL, 14 UNAVAILABLE
  if (code === 4 || code === 8 || code === 13 || code === 14) return true;
  const msg = String(err?.message ?? err ?? "");
  return /DEADLINE_EXCEEDED|UNAVAILABLE|RESOURCE_EXHAUSTED|ECONNRESET|ETIMEDOUT|RST_STREAM|GOAWAY/i.test(msg);
}

async function commitWithRetry(batch, meta = {}) {
  let attempt = 0;
  for (;;) {
    try {
      await batch.commit();
      return;
    } catch (err) {
      attempt++;
      if (!isRetryableFirestoreError(err) || attempt > BATCH_MAX_RETRIES) throw err;
      const delay = Math.min(30_000, 1000 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 400);
      const ops = meta.ops ?? "?";
      const kb = meta.bytes != null ? `${Math.round(meta.bytes / 1024)}KB` : "?";
      console.warn(
        `  ⚠ batch commit failed (${ops} ops, ~${kb}, attempt ${attempt}/${BATCH_MAX_RETRIES}): ${String(err.message ?? err).slice(0, 100)} — retry in ${delay}ms`,
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

function makeWriter() {
  let batch = db.batch();
  let n = 0;
  let bytes = 0;
  let committed = 0;
  let batches = 0;

  async function commitPending() {
    if (n === 0) return;
    await commitWithRetry(batch, { ops: n, bytes });
    committed += n;
    batches++;
    batch = db.batch();
    n = 0;
    bytes = 0;
  }

  return {
    async set(ref, data, options) {
      if (dryRun) {
        committed++;
        return;
      }
      const size = estimateBytes(data);
      // Flush first if this doc would push us over soft limits (single large docs still go alone).
      if (n > 0 && (n >= BATCH_MAX_OPS || bytes + size > BATCH_MAX_BYTES)) {
        await commitPending();
      }
      if (options) batch.set(ref, data, options);
      else batch.set(ref, data);
      n++;
      bytes += size;
      if (n >= BATCH_MAX_OPS || bytes >= BATCH_MAX_BYTES) {
        await commitPending();
      }
    },
    async flush() {
      if (!dryRun) await commitPending();
      return { committed, batches };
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
// Pruned per-test summary stored on the cambridge_books doc so the /tests hub
// and free-pack selection never download full test docs (~7.6MB collection).
// Shape must stay a structural subset of CambridgeTest — see CatalogTestSummary
// in src/data/cambridge/queries.ts.
function questionRangeOf(section) {
  const qr = section?.questionRange;
  if (Array.isArray(qr) && qr.length === 2) return qr;
  const nums = (section?.groups ?? [])
    .flatMap((g) => (g.items ?? []).map((i) => i.id ?? i.number))
    .filter((n) => typeof n === "number")
    .sort((a, b) => a - b);
  return nums.length ? [nums[0], nums[nums.length - 1]] : null;
}

function summariseTest(data) {
  const truncate = (s, n) => (typeof s === "string" && s.length > n ? s.slice(0, n) : s);
  const writingTasks = Array.isArray(data.writing) ? data.writing : Object.values(data.writing ?? {});
  const summary = {
    reading: (data.reading ?? []).map((p) => {
      const qr = questionRangeOf(p);
      return { title: p.title ?? "", ...(qr ? { questionRange: qr } : {}) };
    }),
    listening: (data.listening ?? []).map((s) => {
      const qr = questionRangeOf(s);
      return {
        ...(s.audioUrl ? { audioUrl: s.audioUrl } : {}),
        ...(s.context ? { context: truncate(s.context, 160) } : {}),
        ...(qr ? { questionRange: qr } : {}),
      };
    }),
    writing: writingTasks.map((t) => ({
      ...(t?.prompt
        ? { prompt: truncate(t.prompt, 160) }
        : t?.instruction
          ? { instruction: truncate(t.instruction, 160) }
          : {}),
    })),
    // Full enough for the speaking gym (Part 2 cue + Part 1/3 Qs) without
    // shipping the entire test payload on the books index doc.
    speaking: (data.speaking ?? []).map((p) => ({
      number: p.number ?? p.part ?? undefined,
      topic: truncate(p.topic ?? "", 240) || "",
      ...(p.cueCard ? { cueCard: truncate(String(p.cueCard), 900) } : {}),
      ...(Array.isArray(p.questions) && p.questions.length
        ? {
            questions: p.questions
              .slice(0, 8)
              .map((q) => truncate(typeof q === "string" ? q : String(q ?? ""), 220))
              .filter(Boolean),
          }
        : {}),
    })),
  };
  return summary;
}

/**
 * Rewrite OCR/legacy group.type aliases (e.g. "matching" → "matching_features")
 * so Firestore never serves types the exam UI cannot render.
 * Keep in sync with scripts/cambridge/lib/schema.mjs TYPE_ALIASES.
 */
const TYPE_ALIASES = {
  matching: "matching_features",
  classification: "matching_features",
  classify: "matching_features",
  matching_feature: "matching_features",
  sentence_ending: "matching_sentence_endings",
  sentence_endings: "matching_sentence_endings",
  matching_sentence_ending: "matching_sentence_endings",
  matching_heading: "matching_headings",
  matching_info: "matching_information",
  summary_completion_word_bank: "summary_completion",
  form: "form_completion",
  tfng: "true_false_not_given",
  ynng: "yes_no_not_given",
  true_false: "true_false_not_given",
  yes_no: "yes_no_not_given",
  mcq: "multiple_choice",
  multiple_choice_single: "multiple_choice",
  multi_choice: "multiple_choice_multi",
  note: "note_completion",
  summary: "summary_completion",
  table: "table_completion",
  flowchart: "flow_chart_completion",
  flow_chart: "flow_chart_completion",
  diagram: "diagram_labeling",
  map: "map_labeling",
  plan: "map_labeling",
  plan_labeling: "map_labeling",
  short: "short_answer",
};

function canonicalizeGroupTypes(data) {
  let fixed = 0;
  for (const skill of ["reading", "listening"]) {
    for (const section of data?.[skill] ?? []) {
      for (const group of section?.groups ?? []) {
        if (!group?.type) continue;
        const key = String(group.type).trim().toLowerCase().replace(/[\s-]+/g, "_");
        const next = TYPE_ALIASES[key];
        if (next && next !== group.type) {
          group.type = next;
          fixed++;
        }
      }
    }
  }
  return fixed;
}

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

  // Local JSON is the authoring source of truth (get9admin writes it). Seed
  // creates missing Firestore tests by default and skips existing ones so a
  // casual re-seed cannot wipe production. Pass --force to push JSON
  // (titles, layout, content fixes) over live docs:
  //   npm run seed:firestore -- --only=cambridge --books=cambridge-19 --force
  // To pull live Firestore edits back into JSON use
  //   node scripts/export-firestore-cambridge.mjs
  let existing = new Set();
  if (!force && !dryRun) {
    const existingSnap = await db.collection("cambridge_tests").select().get();
    existing = new Set(existingSnap.docs.map((d) => d.id));
    if (existing.size > 0) {
      console.log(
        `  ℹ  ${existing.size} existing test(s) will be skipped — JSON edits (title/layout/…) need --force to overwrite Firestore\n`,
      );
    }
  } else if (force) {
    console.log("  ⚠  --force: overwriting existing cambridge_tests from local JSON\n");
  }

  const w = makeWriter();
  let books = 0, tests = 0, skipped = 0, typeFixes = 0;
  for (const bookId of bookIds) {
    if (bookFilter && !bookFilter.has(bookId)) continue;
    let book;
    try { book = JSON.parse(readFileSync(join(BOOKS_DIR, bookId, "book.json"), "utf8")); } catch { continue; }
    const testSummaries = {};
    for (const n of book.testNumbers ?? []) {
      const docId = `${bookId}__test-${n}`;
      let data;
      try { data = JSON.parse(readFileSync(join(BOOKS_DIR, bookId, `test-${n}.json`), "utf8")); } catch { continue; }
      if (existing.has(docId)) {
        // Firestore is authoritative — never overwrite a live doc. Still include
        // this test in testSummaries (read from Firestore) so the hub stays accurate.
        const live = await db.collection("cambridge_tests").doc(docId).get();
        if (live.exists) {
          testSummaries[String(n)] = summariseTest(live.data().data ?? data);
        }
        skipped++;
        continue;
      }
      typeFixes += canonicalizeGroupTypes(data);
      await w.set(db.collection("cambridge_tests").doc(docId), {
        book_id: bookId, test_number: n, data,
      });
      testSummaries[String(n)] = summariseTest(data);
      tests++;
    }
    await w.set(db.collection("cambridge_books").doc(bookId), {
      id: book.id, title: book.title, publishedYear: book.publishedYear, testNumbers: book.testNumbers ?? [],
      testSummaries,
    });
    books++;
    // Per-book progress keeps long seeds visible and forces a flush cadence
    // even when a book has few tests.
    if (books % 5 === 0) process.stdout.write(`  … ${books} books / ${tests} tests committed so far\r`);
  }
  const { batches } = await w.flush();
  if (books >= 5) process.stdout.write("\n");
  console.log(
    `  cambridge_books: ${books}  ·  cambridge_tests: ${tests}` +
      (skipped ? `  ·  existing (skipped, bootstrap-only): ${skipped}` : "") +
      `  ·  batches: ${batches ?? 0}` +
      (typeFixes ? `  ·  type aliases fixed: ${typeFixes}` : ""),
  );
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
    const raw = readFileSync(file, "utf8");
    // Last-line defence: never ship a generator sign-off ("Summary of Work
    // Done…") as lesson copy, even if it slipped past gen/verify.
    const body = cleanLessonBody(raw);
    if (body !== raw) console.log(`    stripped generator commentary: ${skill}/${courseId}/${lessonId}`);
    await w.set(db.collection("lessons").doc(`${skill}__${courseId}__${lessonId}`), {
      skill, courseId, lessonId, body,
    });
    count++;
  }
  await w.flush();
  console.log(`  lessons: ${count}`);
}

// ── Cambridge summaries backfill (no content rewrite) ───────────────────────
// `--only=cambridge-summaries` reads the existing cambridge_tests docs FROM
// FIRESTORE (so admin answer-key edits are preserved — nothing is overwritten)
// and merge-writes the pruned `testSummaries` map onto each cambridge_books
// doc. Use this to enable the lightweight /tests catalog without a full
// content re-seed.
async function seedCambridgeSummaries() {
  const snap = await db.collection("cambridge_tests").get();
  const byBook = new Map();
  for (const doc of snap.docs) {
    const { book_id, test_number, data } = doc.data();
    if (!book_id || !Number.isFinite(test_number) || !data) continue;
    if (!byBook.has(book_id)) byBook.set(book_id, {});
    byBook.get(book_id)[String(test_number)] = summariseTest(data);
  }

  const w = makeWriter();
  let books = 0, tests = 0;
  for (const [bookId, testSummaries] of byBook) {
    await w.set(db.collection("cambridge_books").doc(bookId), { testSummaries }, { merge: true });
    books++;
    tests += Object.keys(testSummaries).length;
  }
  await w.flush();
  console.log(`  cambridge_books summaries: ${books} books · ${tests} tests`);
}

// ── run ─────────────────────────────────────────────────────────────────────
try {
  if (want("cambridge") && !only?.has("cambridge-summaries")) await seedCambridge();
  if (only?.has("cambridge-summaries")) await seedCambridgeSummaries();
  if (want("drills")) console.log("  drills: skipped (Firestore is the source of truth; no local drill library)");
  if (want("curriculum")) await seedCurriculum();
  if (want("lessons")) await seedLessons();
  console.log(`\n${dryRun ? "DRY-RUN complete — nothing written." : "✓ Seed complete."}`);
  process.exit(0);
} catch (err) {
  console.error("\n✗ Seed failed:", err);
  process.exit(1);
}
