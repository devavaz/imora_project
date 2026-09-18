/**
 * Publish a reading-drill draft to the Neon `drills` collection — the store
 * the product reads.
 *
 *   node scripts/cambridge/seed-reading-drill.mjs <id>
 *   node scripts/cambridge/seed-reading-drill.mjs rd-coral-reefs-tfng --dry-run
 *   node scripts/cambridge/seed-reading-drill.mjs rd-coral-reefs-tfng --overwrite
 *
 * The draft is `.tmp/reading-drills/<id>.json`, written by
 * `cambridge:gen-reading` and checked by `cambridge:validate-reading`. On a
 * successful publish the draft is **deleted**: the row is the only copy from
 * then on, so an admin edit or a `rebalance-keys` fix can never be pushed back
 * over by a stale file. Keep the draft with `--keep`.
 *
 * This used to write to Firestore through `firebase-admin`, which the app had
 * not read since the product store moved to Neon — a publish that reached no
 * reader. Judge a seed script by its import, not its name.
 */

import {
  deleteDraft,
  neonDrillExists,
  readDraft,
  upsertNeonDrill,
} from "../lib/drill-corpus.mjs";
import { rebuildDrillCounts } from "../lib/rebuild-drill-counts.mjs";
import { bustContentCache } from "../lib/bust-content-cache.mjs";

const id        = process.argv[2];
const dryRun    = process.argv.includes("--dry-run");
const overwrite = process.argv.includes("--overwrite");
const keep      = process.argv.includes("--keep");

if (!id || id.startsWith("--")) {
  console.error("Usage: node seed-reading-drill.mjs <id> [--dry-run] [--overwrite] [--keep]");
  process.exit(1);
}

const draft = readDraft(id);
if (!draft) {
  console.error(`✗ No draft at .tmp/reading-drills/${id}.json — run cambridge:gen-reading first.`);
  process.exit(1);
}
const doc = draft.doc;

// Basic guard — run validate script first for full checks
if (!doc.data?.group || !doc.data?.passage) {
  console.error("✗ Missing data.group or data.passage — run validate-reading-drill.mjs first.");
  process.exit(1);
}

// One shape check the full validator also makes, repeated here because this is
// the boundary that matters: 52 drills reached the corpus with their options
// stored as a map ({"A":"…"}) rather than the list the renderer reads, and every
// one of them was published by someone who had not run validate first. A guard
// that lives only in the optional step is a guard for the runs that did not
// need it. `.length` is exactly what the renderer asks of options, so a map
// draws no choices at all and the question cannot be answered.
const badOptions = (doc.data.group.items ?? []).filter(
  (it) => it.options !== undefined && !Array.isArray(it.options),
);
if (badOptions.length) {
  console.error(
    `✗ ${badOptions.length} item(s) store options as ${typeof badOptions[0].options}, not a list: ` +
      `Q${badOptions.map((it) => it.number).join(", Q")}.\n` +
      `  Expected [{"label":"A","text":"…"}, …]. Published like this the drill renders no ` +
      `choices and cannot be answered. Run cambridge:validate-reading for the full report.`,
  );
  process.exit(1);
}

doc.id = doc.id ?? id;

if (dryRun) {
  const existed = await neonDrillExists(doc.id);
  console.log(`[dry-run] would ${existed ? "OVERWRITE" : "create"} drills/${doc.id}:`);
  console.log(JSON.stringify(doc, null, 2).slice(0, 800) + "\n  ...");
  process.exit(0);
}

// Clobber guard — never silently replace an already-published drill: the row
// may carry admin image uploads and rebalanced keys the draft knows nothing of.
const { written, existed } = await upsertNeonDrill(doc, { overwrite });
if (!written) {
  console.error(`✗ drills/${doc.id} is already published.`);
  console.error(`  Pass --overwrite to replace it, or choose a fresh id/topic for a new drill.`);
  process.exit(1);
}

console.log(`✓ ${existed ? "Replaced" : "Published"} → drills/${doc.id}`);
console.log(`  type: ${doc.question_type}  difficulty: ${doc.difficulty}  topic: ${doc.topic}`);
console.log(`  passage: "${doc.data.passage.title}" (${doc.data.passage.paragraphs.length} paragraphs)`);
console.log(`  questions: ${doc.data.group.range[0]}–${doc.data.group.range[1]}`);

if (!keep) {
  deleteDraft(id);
  console.log(`  draft removed — the row is now the only copy`);
}

try {
  await rebuildDrillCounts();
  console.log("✓ refreshed drills_meta/daily counts");
} catch (err) {
  console.warn("⚠ drills_meta rebuild failed (hub badges may be stale until npm run drills:rebuild-counts):", err?.message ?? err);
}
await bustContentCache();

// The route matches DRILL_TYPES[].slug, which is hyphenated — printing the
// raw question_type gave a URL that silently falls through to not-found.
const slug = doc.question_type.replace(/_/g, "-");
console.log(`\nDrill URL: /drills/${slug}?skill=reading&id=${doc.id}`);
