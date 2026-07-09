/**
 * Export cambridge books from Firestore → local JSON files
 * Only writes books/tests that don't already have local JSON files.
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

// Get all cambridge books from Firestore
const booksSnap = await db.collection("cambridge_books").get();
const books = booksSnap.docs.map(d => d.data()).filter(b => b.id?.startsWith("cambridge-"));
books.sort((a, b) => {
  const na = parseInt(a.id.replace(/\D+/g, ""));
  const nb = parseInt(b.id.replace(/\D+/g, ""));
  return na - nb;
});

for (const book of books) {
  const bookDir = join(BOOKS_DIR, book.id);
  const bookJsonPath = join(bookDir, "book.json");

  if (!existsSync(bookDir)) mkdirSync(bookDir, { recursive: true });

  if (!existsSync(bookJsonPath)) {
    writeFileSync(bookJsonPath, JSON.stringify(book, null, 2) + "\n");
    console.log(`  wrote ${book.id}/book.json`);
  } else {
    console.log(`  skip  ${book.id}/book.json (exists)`);
  }

  // Export each test
  for (const testNum of book.testNumbers ?? []) {
    const testPath = join(bookDir, `test-${testNum}.json`);
    if (existsSync(testPath)) {
      console.log(`  skip  ${book.id}/test-${testNum}.json (exists)`);
      continue;
    }

    const docId = `${book.id}__test-${testNum}`;
    const testDoc = await db.collection("cambridge_tests").doc(docId).get();
    if (!testDoc.exists) {
      console.log(`  MISSING IN FIRESTORE: ${docId}`);
      continue;
    }
    const data = testDoc.data();
    // cambridge_tests stores { book_id, test_number, data } — unwrap if needed
    const testData = data.data ?? data;
    writeFileSync(testPath, JSON.stringify(testData, null, 2) + "\n");
    console.log(`  wrote ${book.id}/test-${testNum}.json`);
  }
}

console.log("\nDone.");
process.exit(0);
