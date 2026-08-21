/**
 * Seed a local reading drill JSON file to Firestore `drills` collection.
 *
 *   node scripts/cambridge/seed-reading-drill.mjs <id>
 *   node scripts/cambridge/seed-reading-drill.mjs rd-coral-reefs-tfng
 *   node scripts/cambridge/seed-reading-drill.mjs rd-coral-reefs-tfng --dry-run
 */

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { db } from "../lib/fb.mjs";
import { rebuildDrillCounts } from "../lib/rebuild-drill-counts.mjs";

const id        = process.argv[2];
const dryRun    = process.argv.includes("--dry-run");
const overwrite = process.argv.includes("--overwrite");

if (!id) { console.error("Usage: node seed-reading-drill.mjs <id> [--dry-run]"); process.exit(1); }

const path = join(process.cwd(), "src/data/reading-drills", `${id}.json`);
if (!existsSync(path)) { console.error(`✗ File not found: ${path}`); process.exit(1); }

const doc = JSON.parse(readFileSync(path, "utf8"));

// Basic guard — run validate script first for full checks
if (!doc.data?.group || !doc.data?.passage) {
  console.error("✗ Missing data.group or data.passage — run validate-reading-drill.mjs first.");
  process.exit(1);
}

const docId = doc.id ?? id;

// Clobber guard — never silently replace an already-published drill.
const existing = await db.collection("drills").doc(docId).get();
if (existing.exists && !overwrite) {
  console.error(`✗ drills/${docId} already exists in Firestore.`);
  console.error(`  Seeding would clobber the existing published drill.`);
  console.error(`  Pass --overwrite to replace it, or choose a fresh id/topic for a new drill.`);
  process.exit(1);
}

if (dryRun) {
  const verb = existing.exists ? "OVERWRITE" : "create";
  console.log(`[dry-run] would ${verb} Firestore drills/${docId}:`);
  console.log(JSON.stringify(doc, null, 2).slice(0, 800) + "\n  ...");
  process.exit(0);
}

await db.collection("drills").doc(docId).set(doc);
console.log(`✓ Seeded → drills/${docId}`);
console.log(`  type: ${doc.question_type}  difficulty: ${doc.difficulty}  topic: ${doc.topic}`);
console.log(`  passage: "${doc.data.passage.title}" (${doc.data.passage.paragraphs.length} paragraphs)`);
console.log(`  questions: ${doc.data.group.range[0]}–${doc.data.group.range[1]}`);

try {
  await rebuildDrillCounts();
  console.log("✓ refreshed drills_meta/daily counts");
} catch (err) {
  console.warn("⚠ drills_meta rebuild failed (hub badges may be stale until npm run drills:rebuild-counts):", err?.message ?? err);
}

// The route matches DRILL_TYPES[].slug, which is hyphenated — printing the
// raw question_type gave a URL that silently falls through to not-found.
const slug = doc.question_type.replace(/_/g, "-");
console.log(`\nDrill URL: /drills/${slug}?skill=reading&id=${docId}`);
