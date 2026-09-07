/**
 * One-time backfill: stamp a denormalised `tab` field on every existing
 * `practice_sessions` doc so the Attempts history can paginate with an indexed
 * query instead of scanning the whole collection.
 *
 *   tab = (module/mode === "drill") ? skill : module/mode
 *
 * Drills predating the `skill` field can't be classified into reading/listening
 * — they're left without a `tab` (they already never appeared in Attempts, so
 * this is no regression) and reported as `skipped`.
 *
 * Idempotent — re-running only touches docs whose `tab` is missing or stale.
 *
 * Run:
 *   node scripts/db/backfill-session-tab.mjs
 *   node scripts/db/backfill-session-tab.mjs --dry-run
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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

function tabOf(d) {
  const m = d.module ?? d.mode;
  if (m === "drill") return typeof d.skill === "string" && d.skill ? d.skill : "";
  return typeof m === "string" ? m : "";
}

console.log(`${dryRun ? "DRY-RUN " : ""}Backfilling practice_sessions.tab → project "${projectId}"\n`);

const snap = await db.collection("practice_sessions").get();
console.log(`Scanned ${snap.size} sessions.`);

let updated = 0;
let skipped = 0;
let unchanged = 0;
const skipReasons = {}; // aggregate-only diagnostics (no record contents)
let batch = db.batch();
let n = 0;

for (const doc of snap.docs) {
  const data = doc.data();
  const tab = tabOf(data);
  if (!tab) {                                  // unclassifiable (legacy drill w/o skill, or no module)
    const m = data.module ?? data.mode ?? "<none>";
    const reason = m === "drill" ? "drill without skill" : `module/mode="${m}"`;
    skipReasons[reason] = (skipReasons[reason] || 0) + 1;
    skipped++;
    continue;
  }
  if (data.tab === tab) { unchanged++; continue; } // already correct
  if (!dryRun) {
    batch.set(doc.ref, { tab }, { merge: true });
    n++;
    if (n >= 450) { await batch.commit(); batch = db.batch(); n = 0; }
  }
  updated++;
}
if (!dryRun && n > 0) await batch.commit();

console.log(`\n✓ ${dryRun ? "would update" : "updated"}: ${updated}  ·  unchanged: ${unchanged}  ·  skipped (no tab): ${skipped}`);
if (skipped > 0) {
  console.log("  skipped breakdown:");
  for (const [reason, count] of Object.entries(skipReasons).sort()) {
    console.log(`    ${count} ×  ${reason}`);
  }
}
process.exit(0);
