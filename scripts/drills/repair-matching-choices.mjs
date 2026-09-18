/**
 * Give matching_information groups the option pool they are supposed to carry.
 *
 *   node scripts/drills/repair-matching-choices.mjs            # dry run
 *   node scripts/drills/repair-matching-choices.mjs --write
 *
 * A matching_information answer is a paragraph letter, and the authoring
 * contract says the group states that pool itself —
 * `group.choices = [{ "label": "A", "text": "Paragraph A" }, …]`. 51 live
 * drills omit it and lean on the renderer's fallback, which reads the letters
 * off the passage. On screen that is fine, and it is why nothing noticed.
 *
 * What it is not fine for is anything that reads the row instead of the
 * screen. `poolFor` returns null for a group with no pool, so `validate-keys`
 * *skipped all 51* — they were absent from the answer-key balance census, not
 * flat in it. That is the same blindness that hid a 44%-B skew in multiple
 * choice: a census cannot report on what it cannot parse, and its silence
 * reads as a pass.
 *
 * The pool is derived from the passage's own labels, never invented, and the
 * drill is left alone unless every one of its keys is already one of them.
 * Display does not move: `matching-view` prefers the passage labels whenever
 * the passage has them, which is exactly the case being repaired here.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";

const write = process.argv.includes("--write");

const labelsOf = (doc) => [
  ...new Set(
    (doc?.data?.passage?.paragraphs ?? [])
      .map((p) => String(p.label ?? "").trim().toUpperCase())
      .filter((l) => /^[A-Z]$/.test(l)),
  ),
].sort();

const docs = await neonReadingDrillDocs();
const targets = docs.filter(
  (d) => d.group?.type === "matching_information" && !(d.group.choices ?? []).length,
);

let fixed = 0;
const skipped = [];

for (const d of targets) {
  const labels = labelsOf(d.doc);
  const keys = Object.values(d.answers ?? {})
    .flatMap((v) => (Array.isArray(v) ? v : [v]))
    .map((v) => String(v).trim().toUpperCase());

  if (labels.length < 2) { skipped.push(`${d.id}: passage carries no paragraph labels`); continue; }
  const stray = [...new Set(keys.filter((k) => !labels.includes(k)))];
  if (stray.length) { skipped.push(`${d.id}: key ${stray.join(",")} is not a paragraph of ${labels.join("")}`); continue; }

  const choices = labels.map((label) => ({ label, text: `Paragraph ${label}` }));
  console.log(`  ${d.id.padEnd(52)} ${labels.join("")}  (${keys.length} keys)`);
  if (write) await writeNeonDrill(d.rowId ?? d.id, { ...d.group, choices }, d.answers ?? {});
  fixed += 1;
}

if (skipped.length) {
  console.log(`\n${skipped.length} left alone — the passage cannot back a pool:`);
  for (const s of skipped) console.log(`  · ${s}`);
}

console.log(
  write
    ? `\nGave ${fixed} group(s) their pool. They now appear in the key-balance census — re-run:\n  npm run drills:validate-keys`
    : `\nDRY RUN — nothing written. ${fixed} group(s) would get a pool, ${skipped.length} left alone.\nRe-run with --write to apply.`,
);
