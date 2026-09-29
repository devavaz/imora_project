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
 *
 * Added 2026-09-25, after the evidence backfill turned up 42 keys this missed:
 *
 *  - **The prose is the limit when the field is empty.** 132 groups printed
 *    the rule only in their instructions, so this script (and the validator)
 *    never saw it. They are read from the prose and given `wordLimit`.
 *  - **An over-long alternate is dropped.** `repair-long-keys` kept the long
 *    form beside the short one ("heat" / "heat from the sun") so no answer
 *    that used to score would stop scoring. But the exam marks the long form
 *    wrong, and a drill that accepts it rewards the habit that loses the
 *    mark. Where a fitting form exists, the over-long ones go.
 *  - Official names no cap of THREE fits are shortened by hand, in `HAND`.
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

// Official names longer than any cap: the shortest span of the passage that
// still names the part. Keyed by drill id, then question number.
const HAND = {
  "drill-20260614-spacesuit-anatomy": { 2: "Life Support Subsystem", 3: "Control Module" },
};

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

/**
 * Split alternates the same way the validator does: arrays, "a / b", "a OR b",
 * and the optional brackets `expandKey` reads — "(the) harbour", "waterfall(s)".
 */
const answerVariants = (a) =>
  (Array.isArray(a) ? a : [a])
    .flatMap((v) => String(v).split(/\s*\/\s*|\s+OR\s+/i))
    .flatMap((v) => (/[()]/.test(v) ? [v.replace(/\s*\([^)]*\)\s*/g, " ").trim(), v.replace(/[()]/g, "")] : [v]));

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
const trimmed = [];

for (const d of docs) {
  if (!COMPLETION_TYPES.includes(d.group?.type)) continue;
  const limit = parseWordLimit(d.group.wordLimit || d.group.instructions);
  if (!limit) continue;

  // Hand keys, then over-long alternates beside a fitting one, then the field.
  const answers = structuredClone(d.answers ?? {});
  const notes = [];
  for (const [n, key] of Object.entries(HAND[d.id] ?? {})) {
    if (JSON.stringify(answers[n]) === JSON.stringify(key)) continue;
    notes.push(`q${n}: ${JSON.stringify(answers[n])} → ${JSON.stringify(key)}`);
    answers[n] = key;
  }
  for (const [n, raw] of Object.entries(answers)) {
    if (!Array.isArray(raw)) continue;
    const fit = raw.filter((v) => answerVariants(v).some((x) => countWords(x, limit.allowsNumber) <= limit.max));
    if (fit.length && fit.length < raw.length) {
      notes.push(`q${n}: drop ${JSON.stringify(raw.filter((v) => !fit.includes(v)))}`);
      answers[n] = fit;
    }
  }
  const group = { ...d.group };
  // The renderers print wordLimit on its own line unless the prose already
  // says it, so the field copies the prose's own words.
  if (!group.wordLimit) {
    const said = String(group.instructions).match(
      /NO MORE THAN (?:ONE|TWO|THREE|FOUR) WORDS?(?:\s+(?:AND\/OR|AND|OR)\s+A\s+NUMBER)?|ONE WORD(?: ONLY)?(?:\s+(?:AND\/OR|AND|OR)\s+A\s+NUMBER)?/i,
    );
    if (said) {
      group.wordLimit = said[0].toUpperCase();
      notes.push(`wordLimit ← ${JSON.stringify(group.wordLimit)}`);
    }
  }
  if (notes.length) trimmed.push({ d, group, answers, notes });
  d.group = group;
  d.answers = answers;

  if (allFit(d.answers, limit)) continue;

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

if (trimmed.length) {
  console.log(`${trimmed.length} group(s) given a wordLimit field, a hand key, or shorn of an over-long alternate:\n`);
  for (const t of trimmed) {
    console.log(`  ${t.d.id}  [${t.group.type}]\n     ${t.notes.join("\n     ")}`);
    // A group also being widened below is written there, with these changes in.
    if (write && !fixed.some((f) => f.d === t.d)) await writeNeonDrill(t.d.rowId ?? t.d.id, t.group, t.answers);
  }
  console.log("");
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
