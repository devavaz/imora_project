/**
 * Put the "right answer is the longest option" rate back at chance.
 *
 *   node scripts/drills/balance-mc-lengths.mjs            # dry run (default)
 *   node scripts/drills/balance-mc-lengths.mjs --write
 *   node scripts/drills/balance-mc-lengths.mjs --write --skip=<drill-id>,<drill-id>
 *
 * repair-mc-distractors fixed a key that was the uniquely longest option 41%
 * of the time — and, applied to every such question, left it longest 0% of the
 * time. That is the same trick turned round: a candidate who crosses out the
 * longest option first guesses one in three instead of one in four. With four
 * options the key should be the longest about a quarter of the time.
 *
 * So this picks just enough questions to reach 25% — those where the key is
 * closest to being longest already, at most one per drill so no single drill
 * leans — and asks agy to shorten only the wrong options that outrun the key,
 * keeping their meaning. The key never changes. A rewrite is kept only if the
 * key is then the uniquely longest option, no absolute word crept in, and a
 * blind re-solve that never sees the key still picks it.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";
import { askJson, pool } from "../lib/agy-json.mjs";

const write = process.argv.includes("--write");
// Drills a human reviewer rejected after reading the dry run.
const skip = new Set(
  (process.argv.find((a) => a.startsWith("--skip="))?.slice(7) ?? "").split(",").filter(Boolean),
);
const TARGET = 0.25;

const optionsOf = (o) =>
  Array.isArray(o) ? o : o && typeof o === "object" ? Object.entries(o).map(([label, text]) => ({ label, text })) : [];
const ABSOLUTE = /\b(only|always|never|solely|exclusively|entirely|completely|all of|none of|every)\b/i;
const passageText = (doc) =>
  (doc.data?.passage?.paragraphs ?? []).map((p) => (p.label ? `${p.label}. ` : "") + (p.text ?? "")).join("\n\n");
const len = (s) => String(s).length;

const rows = await neonReadingDrillDocs();
const all = [];
for (const r of rows) {
  if (r.group.type !== "multiple_choice") continue;
  for (const it of r.group.items ?? []) {
    const opts = optionsOf(it.options);
    const key = r.answers[String(it.number)];
    const keyed = opts.find((o) => o.label === key);
    if (!keyed || opts.length < 3) continue;
    const longer = opts.filter((o) => o !== keyed && len(o.text) >= len(keyed.text));
    all.push({ r, item: it, opts, key, keyed, longer });
  }
}
const already = all.filter((q) => q.longer.length === 0).length;
const need = Math.round(all.length * TARGET) - already;
console.log(`key is the longest in ${already}/${all.length}; need ${Math.max(0, need)} more for ${TARGET * 100}%`);
if (need <= 0) process.exit(0);

// Fewest, smallest cuts first; one question per drill.
const seen = new Set();
const targets = all
  .filter((q) => q.longer.length > 0)
  .sort(
    (a, b) =>
      a.longer.length - b.longer.length ||
      Math.max(...a.longer.map((o) => len(o.text))) - len(a.keyed.text) -
        (Math.max(...b.longer.map((o) => len(o.text))) - len(b.keyed.text)),
  )
  .filter((q) => (seen.has(q.r.id) ? false : seen.add(q.r.id)))
  // A few spare, because some will fail their gates.
  .slice(0, Math.ceil(need * 1.3));

const shortenPrompt = (q) => `Shorten some wrong options of an IELTS reading multiple-choice question.
Rewrite ONLY options ${q.longer.map((o) => o.label).join(", ")} so that each is SHORTER than ${len(q.keyed.text)} characters.
Keep each one's meaning, keep it plausible and still WRONG according to the passage, and keep the grammar parallel with the other options.
Do not use: only, always, never, solely, exclusively, entirely, completely, every, all of, none of.

PASSAGE:
${passageText(q.r.doc)}

QUESTION: ${q.item.prompt ?? ""}
${q.opts.map((o) => `${o.label}. ${o.text}${o === q.keyed ? "   (correct — do not change)" : ""}`).join("\n")}

Reply with JSON only: {"options":{${q.longer.map((o) => `"${o.label}":"…"`).join(",")}}}`;

const solvePrompt = (q, opts) => `Answer this IELTS reading question using ONLY the passage. Choose exactly one letter.

PASSAGE:
${passageText(q.r.doc)}

QUESTION: ${q.item.prompt ?? ""}
${opts.map((o) => `${o.label}. ${o.text}`).join("\n")}

Reply with JSON only: {"answer":["X"]}`;

const results = await pool(
  targets,
  6,
  async (q) => {
    const reply = await askJson("mc-shorten", shortenPrompt(q), {
      validate: (x) => (q.longer.every((o) => typeof x?.options?.[o.label] === "string") ? null : "missing option"),
    });
    const opts = q.opts.map((o) => (reply.options[o.label] ? { ...o, text: reply.options[o.label].trim() } : o));
    const keyed = opts.find((o) => o.label === q.key);
    if (!opts.every((o) => o === keyed || len(o.text) < len(keyed.text))) return { q, opts, problem: "key still not longest" };
    const abs = opts.find((o) => o !== keyed && ABSOLUTE.test(o.text));
    if (abs) return { q, opts, problem: `absolute in ${abs.label}` };
    const solved = await askJson("mc-solve", solvePrompt(q, opts), {
      validate: (x) => (Array.isArray(x?.answer) ? null : "no answer array"),
    });
    const got = String(solved.answer[0] ?? "").trim().toUpperCase();
    if (got !== q.key) return { q, opts, problem: `blind solve picked ${got}, key ${q.key}` };
    return { q, opts };
  },
  { label: "shortened" },
);

const good = [];
for (const res of results) {
  if (res.error) {
    console.log(`  ✗ ${res.error}`);
    continue;
  }
  const { q, opts, problem } = res;
  if (skip.has(q.r.id)) {
    console.log(`  – ${q.r.id} Q${q.item.number}: skipped by reviewer`);
    continue;
  }
  if (problem) {
    console.log(`  ✗ ${q.r.id} Q${q.item.number}: ${problem}`);
    continue;
  }
  if (good.length >= need) break;
  good.push(res);
  console.log(`  ✓ ${q.r.id} Q${q.item.number}: ${q.item.prompt ?? ""}`);
  for (const o of opts) {
    const before = q.opts.find((x) => x.label === o.label).text;
    console.log(`     ${o.label === q.key ? "*" : " "}${o.label} ${o.text}${before !== o.text ? `   (was: ${before})` : ""}`);
  }
}
console.log(`\n${good.length} of ${need} needed · key longest would be ${already + good.length}/${all.length}`);

if (!write) {
  console.log("dry run — pass --write to apply");
  process.exit(0);
}
for (const { q, opts } of good) {
  const group = structuredClone(q.r.group);
  group.items.find((x) => x.number === q.item.number).options = opts;
  await writeNeonDrill(q.r.rowId, group, q.r.answers);
}
console.log(`wrote ${good.length} drill(s)`);
