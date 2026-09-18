/**
 * Repair completion groups whose answer key cannot be written under the word
 * limit the instructions state.
 *
 *   node scripts/drills/repair-word-limits.mjs            # dry run (default)
 *   node scripts/drills/repair-word-limits.mjs --write
 *
 * "Choose NO MORE THAN TWO WORDS" and a key of "volatile organic compounds"
 * is not a hard question, it is an impossible one: a candidate who obeys the
 * instruction cannot produce the answer, and one who ignores it is marked
 * right — so the instruction is teaching the wrong habit either way.
 *
 * The key is the part that must not move. Every key here was lifted verbatim
 * from the passage (`validate-reading-drill` proves that separately), and the
 * three-word ones are indivisible: "regulatory T cells", "line of sight",
 * "Park Cool Island". Shortening them would make the answer wrong. So the
 * *instruction* is what is wrong, and the instruction is what this widens.
 *
 * Two repairs, in order of how little they change:
 *
 *  1. **Add the number clause.** A key like "2 and 5" is one word and two
 *     numerals; real Cambridge writes that limit "…TWO WORDS AND/OR A NUMBER",
 *     and under it the key already fits. Preferred, because the word cap does
 *     not move.
 *  2. **Widen the cap by one**, to at most THREE — the ceiling Cambridge
 *     itself uses for Academic Reading completion.
 *
 * A group no cap of THREE can rescue is left alone and listed at the end: its
 * key is genuinely too long and needs rewriting against the passage, which is
 * an authoring decision, not a mechanical one.
 *
 * `group.instructions` carries the limit in prose ("Choose NO MORE THAN TWO
 * WORDS from the passage…") and `group.wordLimit` carries it as data. The
 * prose is the copy the candidate actually reads, so both move together or
 * the screen contradicts itself.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";

const write = process.argv.includes("--write");

const COMPLETION_TYPES = [
  "sentence_completion", "summary_completion", "note_completion", "table_completion",
  "flow_chart_completion", "short_answer", "diagram_labeling",
];

const WORDS = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4 };
const NUMERAL = { 1: "ONE", 2: "TWO", 3: "THREE", 4: "FOUR" };
/** Cambridge's own ceiling for Academic Reading completion. */
const MAX_CAP = 3;

const normText = (s) =>
  String(s ?? "")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-").replace(/ /g, " ")
    .replace(/\s+/g, " ").trim().toLowerCase();

/** Max words allowed, and whether a bare number rides free on top. */
function parseWordLimit(wl) {
  const t = String(wl ?? "").toUpperCase();
  if (!t) return null;
  const allowsNumber = /(AND\/OR|AND|OR)\s+A\s+NUMBER/.test(t);
  const m = t.match(/NO MORE THAN (ONE|TWO|THREE|FOUR|\d+)\s+WORDS?/);
  if (m) return { max: WORDS[m[1]] ?? parseInt(m[1], 10), allowsNumber };
  if (/ONE WORD ONLY|\bONE WORD\b/.test(t)) return { max: 1, allowsNumber };
  return null;
}

/** Split alternates the same way the validator does: arrays, "a / b", "a OR b". */
const answerVariants = (a) =>
  (Array.isArray(a) ? a : [a]).flatMap((v) => String(v).split(/\s*\/\s*|\s+OR\s+/i));

/** Words in one variant, discounting bare numerals when the limit allows them. */
function countWords(v, allowsNumber) {
  let toks = normText(v).split(" ").filter(Boolean);
  if (allowsNumber) toks = toks.filter((t) => !/^[\d.,%-]+$/.test(t));
  return toks.length;
}

/** Does every key in this group fit under `{max, allowsNumber}`? */
const allFit = (answers, limit) =>
  Object.values(answers ?? {}).every((raw) =>
    answerVariants(raw).some((v) => countWords(v, limit.allowsNumber) <= limit.max),
  );

/** Rewrite the limit in both the data field and the prose the candidate reads. */
function applyLimit(group, limit) {
  const capWord = NUMERAL[limit.max];
  const suffix = limit.allowsNumber ? " AND/OR A NUMBER" : "";
  const phrase = `NO MORE THAN ${capWord} WORDS${suffix}`;
  // Case-insensitive so "No more than two words" in authored prose is caught,
  // and the trailing clause is consumed when present so it is never doubled.
  const re = /NO MORE THAN (?:ONE|TWO|THREE|FOUR|\d+) WORDS?(?:\s+(?:AND\/OR|AND|OR)\s+A\s+NUMBER)?/gi;
  return {
    ...group,
    wordLimit: phrase,
    instructions: String(group.instructions ?? "").replace(re, phrase),
  };
}

const docs = await neonReadingDrillDocs();
const fixed = [];
const stuck = [];

for (const d of docs) {
  const group = d.group;
  if (!COMPLETION_TYPES.includes(group?.type)) continue;
  const limit = parseWordLimit(group.wordLimit);
  if (!limit || allFit(d.answers, limit)) continue;

  // 1. the number clause, if it is not already there
  const candidates = [];
  if (!limit.allowsNumber) candidates.push({ max: limit.max, allowsNumber: true });
  // 2. then one wider cap at a time, up to Cambridge's ceiling
  for (let cap = limit.max + 1; cap <= MAX_CAP; cap += 1) {
    candidates.push({ max: cap, allowsNumber: limit.allowsNumber });
    if (!limit.allowsNumber) candidates.push({ max: cap, allowsNumber: true });
  }

  const win = candidates.find((c) => allFit(d.answers, c));
  const over = Object.entries(d.answers ?? {})
    .filter(([, raw]) => !answerVariants(raw).some((v) => countWords(v, limit.allowsNumber) <= limit.max))
    .map(([n, raw]) => `q${n}=${JSON.stringify(raw)}`);

  if (!win) { stuck.push({ id: d.id, type: group.type, wl: group.wordLimit, over }); continue; }
  fixed.push({ d, group, from: group.wordLimit, to: applyLimit(group, win).wordLimit, over });
}

if (fixed.length) {
  console.log(`${fixed.length} group(s) whose instruction can be widened to fit its key:\n`);
  for (const f of fixed) {
    console.log(`  ${f.d.id}  [${f.group.type}]`);
    console.log(`     ${JSON.stringify(f.from)}  →  ${JSON.stringify(f.to)}`);
    console.log(`     because ${f.over.join(", ")}`);
    if (write) await writeNeonDrill(f.d.rowId ?? f.d.id, applyLimit(f.group, parseWordLimit(f.to)), f.d.answers ?? {});
  }
}

if (stuck.length) {
  console.log(`\n${stuck.length} group(s) no cap of ${NUMERAL[MAX_CAP]} can rescue — the key itself must be rewritten:\n`);
  for (const s of stuck) console.log(`  ${s.id}  [${s.type}]  ${JSON.stringify(s.wl)}\n     ${s.over.join("\n     ")}`);
}

console.log(
  write
    ? `\nWidened ${fixed.length} group(s). ${stuck.length} still need an authored key.`
    : `\nDRY RUN — nothing written. ${fixed.length} group(s) would be widened, ${stuck.length} need an authored key.\nRe-run with --write to apply.`,
);
