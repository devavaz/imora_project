/**
 * Rewrite the wrong options of multiple-choice questions whose right answer is
 * given away by its length.
 *
 *   node scripts/drills/repair-mc-distractors.mjs            # dry run (default)
 *   node scripts/drills/repair-mc-distractors.mjs --write
 *
 * In the reading corpus the keyed option of a four-option question was the
 * uniquely longest one 41% of the time (125 of 305), where a flat pool gives
 * 25%. "Pick the longest" is a trick candidates are taught, and here it paid.
 * Multi-select had the same lean more mildly: both keys were the two longest of
 * five in 17 of 83 groups, against 10% by chance. The cause is the usual one —
 * an author writes the right answer carefully, with its qualification, and
 * dashes off the wrong ones — so the wrong ones are also often implausible.
 *
 * So only the wrong options are rewritten; the keyed option's text and letter
 * never move. A rewrite is written only if it passes all of:
 *
 *  - the key is no longer the (uniquely) longest — for multi-select, the two
 *    keys are no longer the two longest;
 *  - no wrong option leans on an absolute ("only", "always", "never" …), the
 *    other trick rebalance and the generator prompt already fight;
 *  - a blind re-solve — a separate call that sees the passage and the new
 *    options but not the key — picks the key. If it does not, the new wrong
 *    options have made the question ambiguous, and the old ones stay.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";
import { askJson, pool } from "../lib/agy-json.mjs";

const write = process.argv.includes("--write");

const optionsOf = (o) =>
  Array.isArray(o) ? o : o && typeof o === "object" ? Object.entries(o).map(([label, text]) => ({ label, text })) : [];
const ABSOLUTE = /\b(only|always|never|solely|exclusively|entirely|completely|all of|none of|every)\b/i;
const passageText = (doc) =>
  (doc.data?.passage?.paragraphs ?? []).map((p) => (p.label ? `${p.label}. ` : "") + (p.text ?? "")).join("\n\n");
const len = (s) => String(s).length;

// ── find the targets ─────────────────────────────────────────────────────────
const rows = await neonReadingDrillDocs();
const targets = [];
for (const r of rows) {
  const g = r.group;
  if (g.type === "multiple_choice") {
    for (const it of g.items ?? []) {
      const opts = optionsOf(it.options);
      const key = r.answers[String(it.number)];
      const keyed = opts.find((o) => o.label === key);
      if (!keyed || opts.length < 3) continue;
      const others = opts.filter((o) => o !== keyed);
      if (others.every((o) => len(o.text) < len(keyed.text))) {
        targets.push({ r, kind: "single", item: it, opts, keys: [key] });
      }
    }
  } else if (g.type === "multiple_choice_multi") {
    const first = g.items?.[0];
    const opts = optionsOf(g.choices?.length ? g.choices : first?.options);
    const keys = r.answers[String(first?.number)];
    if (!Array.isArray(keys) || opts.length < 5) continue;
    const top2 = [...opts].sort((a, b) => len(b.text) - len(a.text)).slice(0, 2).map((o) => o.label);
    if (keys.every((k) => top2.includes(k))) targets.push({ r, kind: "multi", item: first, opts, keys });
  }
}
console.log(`${targets.length} question(s) whose key is given away by length`);

// ── ask for new wrong options, then re-solve blind ───────────────────────────
function rewritePrompt(t) {
  const wrong = t.opts.filter((o) => !t.keys.includes(o.label));
  const right = t.opts.filter((o) => t.keys.includes(o.label));
  const longest = Math.max(...right.map((o) => len(o.text)));
  return `You are improving an IELTS Academic Reading multiple-choice question.
The correct option${right.length > 1 ? "s are" : " is"} longer than the wrong ones, so a test-wise student can guess it without reading. Rewrite ONLY the wrong options.

Each new wrong option must:
- be clearly WRONG according to the passage (contradicted by it, or mixing up details from different parts of it);
- be PLAUSIBLE: use the passage's own subject matter and vocabulary, so a careless reader could pick it;
- be about as long as the correct option (${longest} characters); at least one must be LONGER than it;
- match the grammar and style of the question and the correct option;
- NOT use absolute words: only, always, never, solely, exclusively, entirely, completely, every, all of, none of.

Keep the same letters. Do not change the correct option${right.length > 1 ? "s" : ""}.

PASSAGE:
${passageText(t.r.doc)}

QUESTION: ${t.item.prompt ?? t.r.group.instructions ?? ""}
CORRECT: ${right.map((o) => `${o.label}. ${o.text}`).join(" | ")}
WRONG (rewrite these): ${wrong.map((o) => `${o.label}. ${o.text}`).join(" | ")}

Reply with JSON only: {"options":{${wrong.map((o) => `"${o.label}":"…"`).join(",")}}}`;
}

function solvePrompt(t, opts) {
  const n = t.keys.length;
  return `Answer this IELTS reading question using ONLY the passage.
${n > 1 ? `Choose exactly ${n} letters.` : "Choose exactly one letter."}

PASSAGE:
${passageText(t.r.doc)}

QUESTION: ${t.item.prompt ?? t.r.group.instructions ?? ""}
${opts.map((o) => `${o.label}. ${o.text}`).join("\n")}

Reply with JSON only: {"answer":[${n > 1 ? '"X","Y"' : '"X"'}]}`;
}

function gate(t, opts) {
  const right = opts.filter((o) => t.keys.includes(o.label));
  const wrong = opts.filter((o) => !t.keys.includes(o.label));
  if (t.kind === "single") {
    if (!wrong.some((o) => len(o.text) >= len(right[0].text))) return "key still the longest";
  } else {
    const top2 = [...opts].sort((a, b) => len(b.text) - len(a.text)).slice(0, 2).map((o) => o.label);
    if (t.keys.every((k) => top2.includes(k))) return "keys still the two longest";
  }
  const abs = wrong.find((o) => ABSOLUTE.test(o.text));
  if (abs) return `absolute in ${abs.label}: "${abs.text}"`;
  if (new Set(opts.map((o) => o.text.trim().toLowerCase())).size !== opts.length) return "duplicate option";
  return null;
}

const results = await pool(
  targets,
  6,
  async (t) => {
    const wrongLabels = t.opts.filter((o) => !t.keys.includes(o.label)).map((o) => o.label);
    const reply = await askJson("mc-distractors", rewritePrompt(t), {
      validate: (x) =>
        wrongLabels.every((l) => typeof x?.options?.[l] === "string" && x.options[l].trim())
          ? null
          : "missing an option",
    });
    const opts = t.opts.map((o) =>
      t.keys.includes(o.label) ? o : { ...o, text: reply.options[o.label].trim() },
    );
    const problem = gate(t, opts);
    if (problem) return { t, opts, problem };
    const solved = await askJson("mc-solve", solvePrompt(t, opts), {
      validate: (x) => (Array.isArray(x?.answer) ? null : "no answer array"),
    });
    const got = solved.answer.map((a) => String(a).trim().toUpperCase()).sort();
    if (got.join() !== [...t.keys].sort().join()) {
      return { t, opts, problem: `blind solve picked ${got.join("+")}, key ${t.keys.join("+")}` };
    }
    return { t, opts };
  },
  { label: "rewritten" },
);

// ── report, then write ───────────────────────────────────────────────────────
const good = [];
for (const res of results) {
  if (res.error) {
    console.log(`  ✗ ${res.error}`);
    continue;
  }
  const { t, opts, problem } = res;
  const tag = `${t.r.id} Q${t.item.number}`;
  if (problem) {
    console.log(`  ✗ ${tag}: ${problem}`);
    continue;
  }
  good.push(res);
  console.log(`  ✓ ${tag}: ${t.item.prompt ?? ""}`);
  for (const o of opts) {
    const before = t.opts.find((x) => x.label === o.label).text;
    const mark = t.keys.includes(o.label) ? "*" : " ";
    console.log(`     ${mark}${o.label} ${o.text}${before !== o.text ? `   (was: ${before})` : ""}`);
  }
}
console.log(`\n${good.length} of ${targets.length} pass every gate`);

if (!write) {
  console.log("dry run — pass --write to apply");
  process.exit(0);
}

// Several questions can live in one drill; fold them into one write per row.
const byRow = new Map();
for (const { t, opts } of good) {
  const entry = byRow.get(t.r.rowId) ?? { r: t.r, group: structuredClone(t.r.group) };
  if (t.kind === "single") {
    const it = entry.group.items.find((x) => x.number === t.item.number);
    it.options = opts;
  } else {
    entry.group.choices = opts;
    for (const it of entry.group.items) it.options = opts;
  }
  byRow.set(t.r.rowId, entry);
}
for (const { r, group } of byRow.values()) await writeNeonDrill(r.rowId, group, r.answers);
console.log(`wrote ${byRow.size} drill(s)`);
