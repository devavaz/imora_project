/**
 * Put a reading drill's questions back into passage order.
 *
 *   node scripts/drills/repair-question-order.mjs            # dry run
 *   node scripts/drills/repair-question-order.mjs --write
 *   node scripts/drills/repair-question-order.mjs --include-weak --write
 *
 * "The questions are in the same order as the information in the text"
 * (ielts.org) for multiple choice, TFNG, YNGN, sentence completion, short
 * answer and matching sentence endings. It is what lets a candidate read
 * forward once instead of re-scanning the passage for every item.
 *
 * The repair is a permutation, not a rewrite: items are sorted by where in the
 * passage they are answered, then renumbered 1..N with their answers carried
 * along. No stem, key, option or evidence sentence is altered, so a drill that
 * was correct except for its order comes out correct.
 *
 * By default only drills anchored on `evidence` are touched — a full verbatim
 * sentence locates an item exactly. `--include-weak` also reorders drills
 * anchored on the answer key alone, which is the anchor that misfires 6.6% of
 * the time on real Cambridge papers; review those by hand.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";

const write = process.argv.includes("--write");
const includeWeak = process.argv.includes("--include-weak");

const IN_PASSAGE_ORDER = new Set([
  "multiple_choice", "true_false_not_given", "yes_no_not_given",
  "sentence_completion", "short_answer", "matching_sentence_endings",
]);

const normText = (s) =>
  String(s ?? "")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-").replace(/ /g, " ")
    .replace(/\s+/g, " ").trim().toLowerCase();

const occurrences = (hay, needle) => {
  const out = [];
  if (!needle) return out;
  let i = hay.indexOf(needle);
  while (i >= 0) { out.push(i); i = hay.indexOf(needle, i + 1); }
  return out;
};

/** Is there an ascending reading of these anchors at all? */
const solvable = (seq) => {
  let prev = -1;
  for (const q of seq) {
    if (!q.occ.length) continue;
    // Non-decreasing: two questions may share one evidence sentence.
    const next = q.occ.find((p) => p >= prev);
    if (next === undefined) return false;
    prev = next;
  }
  return true;
};

const docs = await neonReadingDrillDocs();
let fixed = 0, weak = 0, unfixable = [];

for (const d of docs) {
  const g = d.group;
  if (!g || !IN_PASSAGE_ORDER.has(g.type)) continue;
  const passage = normText((d.doc?.data?.passage?.paragraphs ?? []).map((p) => p.text ?? "").join(" "));
  if (!passage) continue;

  const items = (g.items ?? []).slice().sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  if (items.length < 4) continue;

  const seq = items.map((it, i) => {
    const ev = Array.isArray(it.evidence) ? it.evidence[0] : it.evidence;
    const key = d.answers?.[String(it.number)];
    const anchor = ev || (Array.isArray(key) ? key[0] : key);
    return { it, i, exact: Boolean(ev), occ: occurrences(passage, normText(anchor)) };
  });

  const anchored = seq.filter((q) => q.occ.length);
  if (anchored.length < 4 || solvable(seq)) continue;

  const allExact = anchored.every((q) => q.exact);
  if (!allExact && !includeWeak) { weak++; continue; }

  // Sort by first occurrence; unanchored items keep their original slot value
  // so they do not all pile up at the front.
  const sorted = seq
    .map((q) => ({ ...q, at: q.occ.length ? q.occ[0] : (q.i / seq.length) * passage.length }))
    .sort((a, b) => a.at - b.at);

  const start = g.range?.[0] ?? 1;
  const group = {
    ...g,
    range: [start, start + sorted.length - 1],
    items: sorted.map((q, k) => ({ ...q.it, number: start + k })),
  };
  const answers = {};
  sorted.forEach((q, k) => { answers[String(start + k)] = d.answers?.[String(q.it.number)]; });

  // Refuse to write a permutation that is still not readable in order — that
  // means the anchors themselves disagree, and a human has to look.
  const after = sorted.map((q) => ({ occ: q.occ }));
  if (!solvable(after)) { unfixable.push(`${d.id} (${g.type}) — anchors cannot be put in any ascending order`); continue; }

  const moved = sorted.map((q) => q.it.number).join(" → ");
  console.log(`${d.id} (${g.type})${allExact ? "" : "  [weak anchor]"}\n  old order ${items.map((i) => i.number).join(" ")}  →  new ${moved}`);
  if (write) await writeNeonDrill(d.rowId ?? d.id, group, answers);
  fixed++;
}

if (unfixable.length) {
  console.log(`\nNeeds a human — reordering alone does not fix these:`);
  unfixable.forEach((x) => console.log("  " + x));
}
if (weak && !includeWeak) console.log(`\n${weak} more are out of order on a key-only anchor. Re-run with --include-weak to reorder those too.`);
console.log(write ? `\nReordered ${fixed} drill(s).` : `\nDRY RUN — ${fixed} drill(s) would be reordered. Re-run with --write.`);
