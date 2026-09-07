/**
 * Patch cambridge_tests Firestore docs to add audioUrl to listening sections.
 *
 * Targets books that have audio files in R2 but no audioUrl in Firestore.
 * Idempotent — re-running only overwrites audioUrl, leaves everything else intact.
 *
 * Run:
 *   node scripts/cambridge/patch-audio-urls.mjs
 *   node scripts/cambridge/patch-audio-urls.mjs --dry-run
 *   node scripts/cambridge/patch-audio-urls.mjs --books=cambridge-1,cambridge-3
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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

const dryRun = process.argv.includes("--dry-run");
const booksArg = process.argv.find((a) => a.startsWith("--books="));
const bookFilter = booksArg
  ? new Set(booksArg.slice("--books=".length).split(",").map((s) => s.trim()))
  : new Set(["cambridge-1", "cambridge-3"]);

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) {
  console.error("✗ Missing Firebase admin env vars.");
  process.exit(1);
}
if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();

console.log(`${dryRun ? "DRY-RUN " : ""}Patching audioUrl → books: ${[...bookFilter].join(", ")}\n`);

let patched = 0;
let skipped = 0;

const snap = await db.collection("cambridge_tests").get();
for (const doc of snap.docs) {
  const x = doc.data();
  const bookId = x.book_id;
  const testNum = x.test_number;
  if (!bookFilter.has(bookId)) continue;

  const data = x.data;
  if (!data?.listening?.length) {
    console.log(`  ⚠  ${doc.id}: no listening sections`);
    continue;
  }

  let changed = false;
  const newListening = data.listening.map((section) => {
    const sectionNum = section.number;
    const expectedUrl = `/cambridge/${bookId}/test-${testNum}/listening-section-${sectionNum}.mp3`;
    if (section.audioUrl === expectedUrl) return section;
    changed = true;
    return { ...section, audioUrl: expectedUrl };
  });

  if (!changed) {
    skipped++;
    console.log(`  ⏭  ${doc.id} (audioUrls already set)`);
    continue;
  }

  const newData = { ...data, listening: newListening };

  if (dryRun) {
    console.log(`  · ${doc.id} — would add audioUrls to ${newListening.length} sections`);
    patched++;
    continue;
  }

  await doc.ref.update({ data: newData });
  patched++;
  console.log(`  ✓ ${doc.id} (patched ${newListening.length} sections)`);
}

console.log(`\n${dryRun ? "Would patch" : "Patched"} ${patched} doc(s), skipped ${skipped}`);
process.exit(0);
