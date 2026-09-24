/**
 * Put reading-drill questions in passage order, using their evidence.
 *
 *   node scripts/drills/reorder-by-evidence.mjs            # dry run (default)
 *   node scripts/drills/reorder-by-evidence.mjs --write
 *
 * "The questions are in the same order as the information in the text"
 * (ielts.org) for multiple choice, TFNG, YNGN and sentence endings. It is what
 * lets a candidate read forward once; a drill that breaks it trains a
 * re-scanning habit the exam never rewards. Until every item carried
 * evidence nobody could see the breaks — backfill-evidence.mjs exposed 74.
 *
 * The fix moves nothing but numbers: each item (prompt, options, evidence) and
 * its key travel together to the slot its evidence sentence earns. A NOT GIVEN
 * item sits at the sentence it comes closest to, which is where a candidate
 * reading forward would meet the topic. Items with no locatable evidence, or
 * sharing a sentence, keep their relative order.
 *
 * Skipped: multi-select (every number holds the same key set) and any group
 * whose instructions or context name a question number.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";

const write = process.argv.includes("--write");

const TYPES = new Set([
  "multiple_choice", "true_false_not_given", "yes_no_not_given", "matching_sentence_endings",
]);
const norm = (s) =>
  String(s ?? "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const rows = await neonReadingDrillDocs();
const writes = [];
for (const r of rows) {
  const g = r.group;
  if (!TYPES.has(g.type)) continue;
  if (/\b(question|q)\s*\d/i.test(`${g.instructions ?? ""} ${g.context ?? ""}`)) continue;
  const body = norm((r.doc.data?.passage?.paragraphs ?? []).map((p) => p.text).join(" "));
  const items = [...(g.items ?? [])].sort((a, b) => a.number - b.number);
  if (items.length < 2) continue;

  // Position of each item's first evidence quote; items without one inherit
  // the position of the item before them, so they stay where they were.
  let last = -1;
  const placed = items.map((it, i) => {
    const ev = [it.evidence].flat()[0];
    const at = ev ? body.indexOf(norm(ev)) : -1;
    if (at >= 0) last = at;
    return { it, key: r.answers[String(it.number)], at: at >= 0 ? at : last, i };
  });
  const sorted = [...placed].sort((a, b) => a.at - b.at || a.i - b.i);
  if (sorted.every((p, i) => p.i === i)) continue;

  const numbers = items.map((it) => it.number);
  const answers = { ...r.answers };
  const moved = sorted.map((p, i) => {
    answers[String(numbers[i])] = p.key;
    return { ...p.it, number: numbers[i] };
  });
  const group = { ...g, items: moved };
  const keys = numbers.map((n) => answers[String(n)]);
  const was = numbers.map((n) => r.answers[String(n)]);
  console.log(`  ${r.id} [${g.type}]`);
  console.log(`    order  ${sorted.map((p) => `Q${p.it.number}`).join(" ")}  →  Q${numbers.join(" Q")}`);
  console.log(`    keys   ${was.join(" · ")}  →  ${keys.join(" · ")}`);
  writes.push({ r, group, answers });
}
console.log(`\n${writes.length} drill(s) reordered`);

if (!write) {
  console.log("dry run — pass --write to apply");
  process.exit(0);
}
for (const { r, group, answers } of writes) await writeNeonDrill(r.rowId, group, answers);
console.log(`wrote ${writes.length} drill(s)`);
