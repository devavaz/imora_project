#!/usr/bin/env node
/**
 * Attach near-miss evidence to NOT GIVEN items.
 *
 *   node scripts/drills/apply-not-given-evidence.mjs <patch.json> [--dry-run]
 *
 * A NOT GIVEN answer has no sentence that proves it — that is the definition —
 * so the corpus left `evidence` off, and clicking "why?" on 39 questions did
 * nothing at all. What a teacher points at instead is the *near miss*: the line
 * the statement comes closest to, which still never states it. The runner
 * highlights it under its own label so it is never mistaken for proof.
 *
 * The patch is `{ "<drill id>": { "<question>": "verbatim excerpt" } }`. Every
 * excerpt must occur in that drill's passage — the highlight is a substring
 * match, so one that does not is a quote the reader will never see light up.
 * Nothing is written unless all of them check out.
 *
 * Writes the live Neon rows — the only copy of a reading drill — and only the
 * `items` array of each, so an admin's image upload on the same row survives.
 */
import { readFileSync } from "node:fs";
import { neonReadingDrill, patchNeonDrill } from "../lib/drill-corpus.mjs";
import { bustContentCache } from "../lib/bust-content-cache.mjs";

const [patchPath] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const dryRun = process.argv.includes("--dry-run");
if (!patchPath) {
  console.error("Usage: apply-not-given-evidence.mjs <patch.json> [--dry-run]");
  process.exit(1);
}

const patch = JSON.parse(readFileSync(patchPath, "utf8"));
const norm = (s) =>
  String(s ?? "")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
    .replace(/\s+/g, " ").trim().toLowerCase();

const writes = [];
const problems = [];

for (const [id, byQuestion] of Object.entries(patch)) {
  const row = await neonReadingDrill(id);
  if (!row) { problems.push(`${id}: no such drill`); continue; }
  const doc = row.doc;
  const group = doc.data?.group;
  const answers = doc.data?.answers ?? {};
  const body = norm((doc.data?.passage?.paragraphs ?? []).map((p) => p.text ?? "").join(" "));

  for (const [q, excerpt] of Object.entries(byQuestion)) {
    const item = (group?.items ?? []).find((it) => String(it.number) === String(q));
    if (!item) { problems.push(`${id} Q${q}: no such item`); continue; }
    if (item.evidence) { problems.push(`${id} Q${q}: already has evidence`); continue; }
    if (!String(answers[q] ?? "").includes("NOT GIVEN")) {
      problems.push(`${id} Q${q}: answer is "${answers[q]}" — this script is only for NOT GIVEN`);
      continue;
    }
    if (!body.includes(norm(excerpt))) {
      problems.push(`${id} Q${q}: excerpt is not in the passage verbatim`);
      continue;
    }
    item.evidence = excerpt;
  }
  writes.push({ rowId: row.rowId, items: group.items, id });
}

if (problems.length) {
  console.error("Refusing to write:");
  for (const p of problems) console.error(`  ✗ ${p}`);
  process.exit(1);
}

const count = Object.values(patch).reduce((a, b) => a + Object.keys(b).length, 0);
if (dryRun) {
  console.log(`[dry-run] ${count} near-miss excerpt(s) across ${writes.length} drill(s) all check out.`);
  process.exit(0);
}
for (const w of writes) {
  await patchNeonDrill(w.rowId, [["{data,group,items}", w.items]]);
}
await bustContentCache();
console.log(`✓ ${count} near-miss excerpt(s) written across ${writes.length} drill(s).`);
