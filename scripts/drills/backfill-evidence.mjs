/**
 * Author the missing `evidence` on reading drills, so "why?" in review
 * highlights the line that decides each answer.
 *
 *   node scripts/drills/backfill-evidence.mjs            # dry run (default)
 *   node scripts/drills/backfill-evidence.mjs --show     # dry run, print every quote
 *   node scripts/drills/backfill-evidence.mjs --write
 *
 * 451 drills of the label-answer types (TFNG, YNGN, matching, multiple choice)
 * shipped without evidence. docs/drills.md records why this cannot be done by
 * searching the passage for the prompt's words — a paraphrased prompt shares
 * least vocabulary with the very sentence it points at — and concludes that
 * evidence is an authoring output. This is that authoring, done with the
 * passage, the question and the key in hand, one drill per call.
 *
 * A quote is kept only if:
 *  - it is verbatim in the passage (the highlight is a substring match);
 *  - for the types keyed to a paragraph — matching information, matching
 *    headings — it lies inside the paragraph the key names;
 *  - for multi-select, there is one quote per correct option.
 * An item whose quote fails keeps no evidence rather than a wrong one: a wrong
 * highlight teaches that the passage says something it does not.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";
import { askJson, pool } from "../lib/agy-json.mjs";

const write = process.argv.includes("--write");
const show = process.argv.includes("--show");

const TYPES = new Set([
  "true_false_not_given", "yes_no_not_given", "matching_headings", "matching_information",
  "matching_features", "multiple_choice", "multiple_choice_multi", "matching_sentence_endings",
]);
const norm = (s) =>
  String(s ?? "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
const optionsOf = (o) =>
  Array.isArray(o) ? o : o && typeof o === "object" ? Object.entries(o).map(([label, text]) => ({ label, text })) : [];
const paragraphs = (doc) => doc.data?.passage?.paragraphs ?? [];

const hasEvidence = (it) => (Array.isArray(it.evidence) ? it.evidence.length > 0 : !!it.evidence);

function describe(r) {
  const g = r.group;
  const lines = [];
  if (g.instructions) lines.push(`INSTRUCTIONS: ${g.instructions}`);
  const choices = optionsOf(g.choices);
  if (choices.length) lines.push("OPTIONS:\n" + choices.map((c) => `  ${c.label}. ${c.text}`).join("\n"));
  for (const it of g.items ?? []) {
    if (hasEvidence(it)) continue;
    lines.push(`Q${it.number}. ${it.prompt ?? ""}   → ANSWER: ${JSON.stringify(r.answers[String(it.number)])}`);
    const opts = optionsOf(it.options);
    if (opts.length && g.type !== "multiple_choice_multi") {
      lines.push(opts.map((o) => `     ${o.label}. ${o.text}`).join("\n"));
    }
  }
  return lines.join("\n");
}

const prompt = (r) => `For each question below, quote the sentence from the passage that decides its answer.

Rules:
- Copy the sentence EXACTLY as it appears in the passage — same words, same punctuation. Do not shorten or paraphrase it.
- Quote the sentence that proves the given ANSWER (the answer is correct; do not question it).
- For NOT GIVEN, quote the sentence the statement comes closest to.
- For a paragraph-matching question, the sentence must come from the paragraph the answer names.
- For a "choose TWO" question, give an ARRAY with one sentence per correct option, in the order of the answer letters.

PASSAGE:
${paragraphs(r.doc).map((p) => (p.label ? `[${p.label}] ` : "") + p.text).join("\n\n")}

${describe(r)}

Reply with JSON only: {"evidence":{"<question number>":"sentence" | ["sentence","sentence"]}}`;

function check(r, it, ev) {
  const g = r.group;
  const quotes = [ev].flat().filter(Boolean);
  if (!quotes.length) return "no quote";
  const body = norm(paragraphs(r.doc).map((p) => p.text).join(" "));
  const missing = quotes.find((q) => !body.includes(norm(q)));
  if (missing) return `not verbatim: "${String(missing).slice(0, 60)}"`;
  if (g.type === "multiple_choice_multi") {
    const keys = r.answers[String(it.number)];
    if (!Array.isArray(ev) || ev.length !== (Array.isArray(keys) ? keys.length : 0)) return "want one quote per key";
  }
  // Paragraph-keyed types: the quote must sit in the named paragraph.
  let label = null;
  if (g.type === "matching_information") label = String(r.answers[String(it.number)]).toUpperCase();
  if (g.type === "matching_headings") label = /paragraph\s+([A-Z])\b/i.exec(it.prompt ?? "")?.[1]?.toUpperCase();
  if (label) {
    const p = paragraphs(r.doc).find((x) => String(x.label).toUpperCase() === label);
    if (p && !quotes.every((q) => norm(p.text).includes(norm(q)))) return `not in paragraph ${label}`;
  }
  return null;
}

const rows = (await neonReadingDrillDocs()).filter(
  (r) => TYPES.has(r.group.type) && (r.group.items ?? []).some((it) => !hasEvidence(it)),
);
console.log(`${rows.length} drill(s) with items missing evidence`);

const replies = await pool(
  rows,
  6,
  (r) =>
    askJson("evidence", prompt(r), {
      validate: (x) => (x?.evidence && typeof x.evidence === "object" ? null : "no evidence map"),
    }),
  { label: "quoted", partial: true },
);

let filled = 0;
let refused = 0;
const writes = [];
rows.forEach((r, i) => {
  const reply = replies[i];
  if (reply.error) return console.log(`  ✗ ${r.id}: ${reply.error}`);
  const group = structuredClone(r.group);
  let changed = false;
  for (const it of group.items ?? []) {
    if (hasEvidence(it)) continue;
    // The model keys its reply "3" or "Q3" about equally; take either.
    const ev = reply.evidence[String(it.number)] ?? reply.evidence[`Q${it.number}`];
    const problem = check(r, it, ev);
    if (problem) {
      refused++;
      console.log(`  ✗ ${r.id} Q${it.number}: ${problem}`);
      continue;
    }
    // Store the passage's own spelling of the quote, so the highlight's
    // substring match cannot miss on a curly quote or a dash.
    // norm() swaps characters one for one once whitespace is collapsed, so an
    // index into norm(flat) is an index into flat.
    const flat = paragraphs(r.doc).map((p) => p.text).join(" ").replace(/\s+/g, " ").trim();
    const exact = (q) => {
      const at = norm(flat).indexOf(norm(q));
      return at >= 0 ? flat.slice(at, at + norm(q).length) : q;
    };
    it.evidence = Array.isArray(ev) ? ev.map(exact) : exact(ev);
    if (show) {
      console.log(`\n  ${r.id} Q${it.number} [${group.type}] ${it.prompt ?? ""}`);
      console.log(`    key: ${JSON.stringify(r.answers[String(it.number)])}`);
      for (const q of [it.evidence].flat()) console.log(`    ↳ ${q}`);
    }
    filled++;
    changed = true;
  }
  if (changed) writes.push({ r, group });
});
console.log(`\n${filled} item(s) given evidence · ${refused} refused by the checks · ${writes.length} drill(s) touched`);

if (!write) {
  console.log("dry run — pass --write to apply");
  process.exit(0);
}
for (const { r, group } of writes) await writeNeonDrill(r.rowId, group, r.answers);
console.log(`wrote ${writes.length} drill(s)`);
