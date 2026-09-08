/**
 * Dump listening data from Firestore for Cambridge books 1, 2, 3
 * Output: /tmp/cambridge-listening-dump.json
 *
 * Run: node scripts/cambridge/dump-cambridge-listening.mjs
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import admin from "firebase-admin";

// ── Load env vars ────────────────────────────────────────────────────────────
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

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n");

if (!projectId || !clientEmail || !privateKey) {
  console.error("Missing Firebase credentials in env");
  process.exit(1);
}

if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();

// ── Fetch data ───────────────────────────────────────────────────────────────
const bookIds = ["cambridge-1", "cambridge-2", "cambridge-3"];
const result = {};

for (const bookId of bookIds) {
  result[bookId] = {};
  // Use doc ID prefix range instead of compound query (avoids index requirement)
  const snap = await db.collection("cambridge_tests")
    .where("book_id", "==", bookId)
    .get();

  console.log(`${bookId}: found ${snap.size} test docs`);

  for (const doc of snap.docs) {
    const docData = doc.data();
    const testNum = docData.test_number;
    const listening = docData.data?.listening;

    result[bookId][`test-${testNum}`] = {
      docId: doc.id,
      test_number: testNum,
      listening: listening || null,
    };

    if (!listening) {
      console.warn(`  WARNING: No listening data in ${doc.id}`);
    } else {
      console.log(`  test-${testNum}: ${listening.length} sections`);
      for (const sec of listening) {
        const groups = sec.groups || [];
        const qCount = groups.reduce((s, g) => s + (g.items?.length || 0), 0);
        console.log(`    Section ${sec.number}: questionRange=${sec.questionRange}, ${groups.length} groups, ${qCount} items`);
      }
    }
  }
}

writeFileSync("/tmp/cambridge-listening-dump.json", JSON.stringify(result, null, 2));
console.log("\nDumped to /tmp/cambridge-listening-dump.json");
process.exit(0);
