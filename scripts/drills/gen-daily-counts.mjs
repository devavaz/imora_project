#!/usr/bin/env node
// Precompute Daily-drill type counts + level matrix from the local library so
// the app never has to read the whole `drills` collection just to count types.
// Output: src/data/drills/daily-counts.json (committed; imported at runtime).
//
// Run after adding/removing drills (the `drills:seed` npm script chains it):
//   node scripts/drills/gen-daily-counts.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const LIB = join(__dirname, "../../src/data/drills/library");
const OUT = join(__dirname, "../../src/data/drills/daily-counts.json");

const counts = {};
const matrix = {};

let typeDirs = [];
try {
  typeDirs = readdirSync(LIB, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
} catch (err) {
  console.error(`✗ Cannot read library at ${LIB}:`, err.message);
  process.exit(1);
}

let total = 0;
for (const type of typeDirs) {
  const dir = join(LIB, type);
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  for (const f of files) {
    let drill;
    try {
      drill = JSON.parse(readFileSync(join(dir, f), "utf8"));
    } catch {
      console.warn(`⚠️  skipped unparseable ${type}/${f}`);
      continue;
    }
    const qt = drill.question_type ?? type;
    const diff = drill.difficulty;
    counts[qt] = (counts[qt] ?? 0) + 1;
    matrix[qt] ??= { easy: 0, medium: 0, hard: 0 };
    if (diff === "easy" || diff === "medium" || diff === "hard") matrix[qt][diff] += 1;
    total += 1;
  }
}

writeFileSync(OUT, JSON.stringify({ counts, matrix }, null, 2) + "\n");
console.log(`✓ wrote ${OUT}`);
console.log(`  ${total} drills across ${Object.keys(counts).length} types`);
