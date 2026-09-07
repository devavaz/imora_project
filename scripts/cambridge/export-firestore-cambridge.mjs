/**
 * Pull cambridge content from Firestore → local JSON files.
 *
 * Firestore is the source of truth (edited via get9admin). This exports the
 * live docs back into git-tracked JSON so you have version history + diffs.
 *
 * Usage:
 *   node scripts/cambridge/export-firestore-cambridge.mjs                 # pull ALL books (overwrite)
 *   node scripts/cambridge/export-firestore-cambridge.mjs --dry           # preview, write nothing
 *   node scripts/cambridge/export-firestore-cambridge.mjs --book=succeed-ielts-9
 *   node scripts/cambridge/export-firestore-cambridge.mjs --books=zim-1,gold-1
 *   node scripts/cambridge/export-firestore-cambridge.mjs --no-overwrite  # only write files that don't exist (bootstrap)
 *
 * Review the git diff before committing.
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import admin from "firebase-admin";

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

const dry = process.argv.includes("--dry") || process.argv.includes("--dry-run");
const overwrite = !process.argv.includes("--no-overwrite");
const booksArg = process.argv.find((a) => a.startsWith("--book=") || a.startsWith("--books="));
const bookFilter = booksArg
  ? new Set(booksArg.slice(booksArg.indexOf("=") + 1).split(",").map((s) => s.trim()).filter(Boolean))
  : null;

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    }),
  });
}

const db = admin.firestore();
const BOOKS_DIR = resolve(process.cwd(), "src/data/cambridge/books");

console.log(
  `Pull Firestore → JSON` +
    (dry ? "  (dry-run)" : "") +
    (overwrite ? "  (overwrite)" : "  (no-overwrite: only missing files)") +
    (bookFilter ? `  [books: ${[...bookFilter].join(", ")}]` : "") +
    "\n",
);

// Get all books from Firestore (every catalog, not just cambridge-*).
const booksSnap = await db.collection("cambridge_books").get();
let books = booksSnap.docs.map((d) => ({ ...d.data(), id: d.data().id ?? d.id }));
if (bookFilter) books = books.filter((b) => bookFilter.has(b.id));
books.sort((a, b) => {
  // Numeric-suffix aware sort so cambridge-2 precedes cambridge-10, but any id works.
  const na = parseInt(String(a.id).replace(/\D+/g, ""), 10);
  const nb = parseInt(String(b.id).replace(/\D+/g, ""), 10);
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  return String(a.id).localeCompare(String(b.id));
});

let wrote = 0;
let skipped = 0;
let missing = 0;

const writeJson = (path, obj, label) => {
  if (existsSync(path) && !overwrite) {
    console.log(`  skip  ${label} (exists, --no-overwrite)`);
    skipped++;
    return;
  }
  if (dry) {
    console.log(`  would write ${label}`);
    wrote++;
    return;
  }
  writeFileSync(path, JSON.stringify(obj, null, 2) + "\n");
  console.log(`  wrote ${label}`);
  wrote++;
};

for (const book of books) {
  const bookDir = join(BOOKS_DIR, book.id);
  const bookJsonPath = join(bookDir, "book.json");
  if (!existsSync(bookDir) && !dry) mkdirSync(bookDir, { recursive: true });

  writeJson(bookJsonPath, book, `${book.id}/book.json`);

  for (const testNum of book.testNumbers ?? []) {
    const testPath = join(bookDir, `test-${testNum}.json`);
    const label = `${book.id}/test-${testNum}.json`;
    if (existsSync(testPath) && !overwrite) {
      console.log(`  skip  ${label} (exists, --no-overwrite)`);
      skipped++;
      continue;
    }

    const docId = `${book.id}__test-${testNum}`;
    const testDoc = await db.collection("cambridge_tests").doc(docId).get();
    if (!testDoc.exists) {
      console.log(`  MISSING IN FIRESTORE: ${docId}`);
      missing++;
      continue;
    }
    const data = testDoc.data();
    // cambridge_tests stores { book_id, test_number, data } — unwrap the payload.
    const testData = data.data ?? data;
    writeJson(testPath, testData, label);
  }
}

console.log(
  `\nDone.  ${dry ? "would write" : "wrote"}: ${wrote}` +
    (skipped ? `  ·  skipped: ${skipped}` : "") +
    (missing ? `  ·  missing in Firestore: ${missing}` : ""),
);
process.exit(0);
