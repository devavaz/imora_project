/**
 * Fact-check the reading passages that were written rather than taken from a
 * source, and correct the ones that state something false.
 *
 *   node scripts/drills/factcheck-passages.mjs                 # ask + report (dry run)
 *   node scripts/drills/factcheck-passages.mjs --limit=20      # a slice, while iterating
 *   node scripts/drills/factcheck-passages.mjs --write         # apply accepted corrections
 *
 * 754 passages were authored by a model with a source string attached that,
 * for 624 of them, named nothing real (see repair-sources.mjs). Nobody had
 * checked their claims against anything. This asks agy to flag only claims it
 * is confident are wrong — not simplifications, which a 250-word drill passage
 * is full of by design — each as an exact quote plus the smallest correction.
 *
 * A flag is only as good as the model behind it, so nothing here is applied on
 * the model's say-so. Every flag lands in `.tmp/factcheck/report.json`; a
 * person reads them and records a verdict per flag in
 * `scripts/drills/factcheck-decisions.json`:
 *
 *   { "<drill id>": { "<quote>": "accept" | "reject" | "<replacement text>" } }
 *
 * `--write` applies only accepted ones, and only where the quote does not touch
 * anything a question depends on — an item's evidence or a completion key. A
 * correction there changes what the question marks, so it is reported for a
 * hand edit instead of being made silently.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { neonReadingDrillDocs, patchNeonDrill } from "../lib/drill-corpus.mjs";
import { askJson, pool } from "../lib/agy-json.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const REPORT = join(ROOT, ".tmp/factcheck/report.json");
const DECISIONS = join(ROOT, "scripts/drills/factcheck-decisions.json");

const write = process.argv.includes("--write");
const limit = Number(process.argv.find((a) => a.startsWith("--limit="))?.split("=")[1]) || Infinity;

const isWritten = (doc) =>
  doc.source === "original" || String(doc.source ?? "").startsWith("ai-gen:");

const paragraphsOf = (doc) => doc.data?.passage?.paragraphs ?? [];
const passageText = (doc) => paragraphsOf(doc).map((p) => p.text ?? "").join("\n\n");

function prompt(doc) {
  return `You are fact-checking a short reading passage used in an English exam-practice app.
Students will learn from it, so a false statement is a real harm — but so is "correcting" something that was right.

Flag ONLY statements you are confident are factually WRONG according to well-established knowledge:
wrong numbers, dates, names, causes, mechanisms, or attributions.

Do NOT flag:
- simplifications or generalisations that are broadly true;
- opinions, predictions or claims the passage attributes to someone ("critics argue…");
- style, wording, or anything you are unsure about.

Most passages have nothing to flag; return an empty list for those.

For each flag give:
- "quote": the shortest span, copied EXACTLY from the passage, that contains the error;
- "problem": one sentence on what is wrong;
- "correction": a replacement for "quote" that fixes the error and keeps the rest of the sentence reading naturally.

Reply with JSON only: {"issues":[{"quote":"…","problem":"…","correction":"…"}]}

TITLE: ${doc.data?.passage?.title ?? doc.topic ?? ""}

PASSAGE:
${passageText(doc)}`;
}

const rows = (await neonReadingDrillDocs()).filter((r) => isWritten(r.doc)).slice(0, limit);

// ── ask (cached, so re-running only asks what is new) ────────────────────────
const replies = await pool(
  rows,
  6,
  (r) =>
    askJson("factcheck", prompt(r.doc), {
      validate: (x) => (Array.isArray(x?.issues) ? null : "no issues array"),
    }),
  { label: "fact-checked" },
);

const report = [];
rows.forEach((r, i) => {
  const reply = replies[i];
  if (reply?.error) {
    report.push({ id: r.id, error: reply.error });
    return;
  }
  const text = passageText(r.doc);
  for (const issue of reply.issues) {
    // A quote that is not in the passage cannot be corrected in place.
    const found = issue.quote && text.includes(issue.quote);
    report.push({ id: r.id, ...issue, found });
  }
});

mkdirSync(dirname(REPORT), { recursive: true });
writeFileSync(REPORT, JSON.stringify(report, null, 2));

const flagged = report.filter((x) => x.quote);
const failed = report.filter((x) => x.error);
console.log(
  `${rows.length} passages · ${flagged.length} flags on ${new Set(flagged.map((x) => x.id)).size} drills` +
    ` · ${flagged.filter((x) => !x.found).length} quotes not found · ${failed.length} failed`,
);
console.log(`report → ${REPORT}`);

if (!write) process.exit(0);

// ── apply the verdicts a person recorded ─────────────────────────────────────
if (!existsSync(DECISIONS)) {
  console.log(`no ${DECISIONS} — nothing to apply`);
  process.exit(0);
}
const decisions = JSON.parse(readFileSync(DECISIONS, "utf8"));
const byId = new Map(rows.map((r) => [r.id, r]));

/** Everything a question leans on: evidence quotes and completion keys. */
function protectedSpans(r) {
  const spans = [];
  for (const it of r.group.items ?? []) {
    for (const ev of [it.evidence].flat()) if (ev) spans.push(String(ev));
  }
  for (const v of Object.values(r.answers ?? {})) {
    for (const a of [v].flat()) {
      const s = String(a);
      // Label answers (A, iv, TRUE) are not passage text.
      if (s.length > 3 && !/^(TRUE|FALSE|NOT GIVEN|YES|NO)$/i.test(s)) spans.push(s);
    }
  }
  return spans;
}

const overlaps = (quote, spans) =>
  spans.some((s) => s.includes(quote) || quote.includes(s) || (s.length > 20 && quote.includes(s.slice(0, 20))));

let applied = 0;
const handEdit = [];
for (const [id, verdicts] of Object.entries(decisions)) {
  const r = byId.get(id);
  if (!r) continue;
  const paras = structuredClone(paragraphsOf(r.doc));
  const spans = protectedSpans(r);
  let changed = false;
  for (const [quote, verdict] of Object.entries(verdicts)) {
    if (verdict === "reject") continue;
    const flag = report.find((x) => x.id === id && x.quote === quote);
    const replacement = verdict === "accept" ? flag?.correction : verdict;
    if (!replacement) continue;
    if (overlaps(quote, spans)) {
      handEdit.push({ id, quote, replacement });
      continue;
    }
    const p = paras.find((x) => x.text?.includes(quote));
    if (!p) continue;
    p.text = p.text.replace(quote, replacement);
    changed = true;
    applied++;
  }
  if (changed) await patchNeonDrill(r.rowId, [["{data,passage,paragraphs}", paras]]);
}

console.log(`applied ${applied} correction(s)`);
if (handEdit.length) {
  console.log(`\n${handEdit.length} touch a question — edit by hand:`);
  for (const h of handEdit) console.log(`  ${h.id}\n    "${h.quote}" → "${h.replacement}"`);
}
