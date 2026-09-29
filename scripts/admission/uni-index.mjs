// Fold the researched records into the one file the app reads.
//
//   node scripts/admission/uni-index.mjs [--dry-run]
//
// In   content/admission/universities/<id>.json   (one per university, written by uni:research)
// Out  content/admission/universities/index.json  (the list the loader imports)
//
// Same shape as the podcast and TTS corpora: per-item files for git review and
// resumable generation, one generated index for the screen that needs every
// item at once. The universities list *is* that screen — it filters and sorts
// across the whole corpus in the browser — so there is no per-item read here,
// and a row plus its citations is small enough (~600 bytes) that the whole
// index stays a single-figure number of KB for a corpus this size.
//
// A file that fails `validateRecord` is left out and named. The index is only
// ever a subset of what validates, so a bad record breaks a script rather than
// a page — and `uni:validate` is the step that fails loudly.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseArgs, readJson, writeJson } from "../lib/opencode.mjs";
import { splitRecordId, toIndexRow, validateRecord } from "./uni-schema.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const DIR = path.join(ROOT, "content/admission/universities");
const INDEX = path.join(DIR, "index.json");
const TARGETS = path.join(HERE, "uni-targets.json");

const args = parseArgs(process.argv.slice(2));
fs.mkdirSync(DIR, { recursive: true });

const domains = new Map(
  (readJson(TARGETS, { targets: [] }).targets || []).map((t) => [t.id, t.domain]),
);

const files = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith(".json") && f !== "index.json")
  .sort();

const rows = [];
const rejected = [];

for (const file of files) {
  const id = file.replace(/\.json$/, "");
  /* The record id carries its level (`tum-ma`); the target list is keyed by
     the university (`tum`), so the domain is looked up on the stem. */
  const stem = splitRecordId(id)?.target ?? id;
  try {
    const record = validateRecord(readJson(path.join(DIR, file)), {
      domain: domains.get(stem),
    });
    if (record.id !== id) throw new Error(`id "${record.id}" does not match the filename`);
    rows.push(toIndexRow(record));
  } catch (err) {
    rejected.push(`${file}: ${err.message}`);
  }
}

/* Sorted by band then name so the file's diff is stable — the list re-sorts
   in the browser anyway, and a corpus whose diff reorders on every run is a
   corpus nobody reviews. */
rows.sort(
  (a, b) =>
    (a.band ?? 99) - (b.band ?? 99) || a.name.localeCompare(b.name) || a.level.localeCompare(b.level),
);

for (const line of rejected) console.warn(`✗ ${line}`);

if (args.dryRun) {
  console.log(`dry run — ${rows.length} record(s) would ship, ${rejected.length} rejected`);
} else {
  writeJson(INDEX, rows);
  console.log(
    `wrote ${path.relative(ROOT, INDEX)} — ${rows.length} universities, ${rejected.length} rejected`,
  );
}

if (rejected.length > 0) process.exitCode = 1;
