#!/usr/bin/env node
/**
 * Drill validator — gates answer correctness before seeding.
 *
 * Mirrors the app's grader (src/app/tests/(exam)/reading/reading-questions.tsx:
 * `normalize` + `isAnswerCorrect`) so a drill that passes here is actually
 * answerable in the app. Catches the failure modes the AGENT.md word-count and
 * spelling checks cannot: answers that aren't valid options, completion answers
 * that don't occur in the passage, range/items/answers misalignment, etc.
 *
 * Usage:
 *   node scripts/drills/validate.mjs <file.json> [more.json ...]
 *   node scripts/drills/validate.mjs            # validates the whole library
 *
 * Exit code 0 = all valid, 1 = at least one failure (so it can gate CI/seed).
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const LIB = path.join(ROOT, "src/data/drills/library");

// ── grader-identical normalisation ──────────────────────────────────────────
const norm = (v) => String(v).trim().toLowerCase().replace(/\s+/g, " ");

// Types whose answers are copied verbatim FROM the passage.
const FROM_PASSAGE = new Set([
  "sentence_completion",
  "summary_completion",
  "note_completion",
  "table_completion",
  "flow_chart_completion",
  "short_answer",
  "diagram_labeling",
]);

const TFNG = new Set(["true", "false", "not given"]);
const YNNG = new Set(["yes", "no", "not given"]);

// British-spelling leak patterns. Curated -ize/-yze stems avoid false positives
// like "size", "maize", "prize" while still catching real americanisms.
const AMERICAN = [
  /\b(special|util|recogn|revolution|neutral|character|decarbon|emphas|commercial|organ|categor|colon|maxim|minim|optim|modern|stabil|civil|fertil)iz(e|ed|es|ing|ation|ations|er|ers)\b/gi,
  /\b(anal|paral|catal)yz(e|ed|es|ing)\b/gi,
  /\b(color|behavior|honor|favor|labor(?!atory)|neighbor)\w*\b/gi,
  /\b(center|theater|meter|liter|fiber)\b/gi,
  /\bcatalog\w*\b|\bdialog\w*\b/gi,
];

function validate(file) {
  const errs = [];
  const warns = [];
  let d;
  try {
    d = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return { errs: [`invalid JSON: ${e.message}`], warns: [] };
  }

  const type = d.question_type;
  const data = d.data || {};
  const g = data.group || {};
  const answers = data.answers || {};
  const passage = data.passage;

  // ── top-level ──
  if (!type) errs.push("missing question_type");
  if (type && g.type && g.type !== type) errs.push(`group.type "${g.type}" != question_type "${type}"`);
  if (!["easy", "medium", "hard"].includes(d.difficulty)) errs.push(`difficulty must be easy|medium|hard (got "${d.difficulty}")`);
  if (!d.source) errs.push("missing source");
  if (!passage || !Array.isArray(passage.paragraphs) || !passage.paragraphs.length) {
    errs.push("missing passage.paragraphs");
  }

  // ── passage word count (≤ 260, AGENT.md hard cap) + British spelling ──
  const passageText = passage?.paragraphs?.map((p) => p.text).join(" ") ?? "";
  const words = passageText.split(/\s+/).filter(Boolean).length;
  if (words > 260) errs.push(`passage is ${words} words (cap 260)`);
  if (words && words < 140) warns.push(`passage is only ${words} words (thin)`);
  const fullText = passageText + " " + JSON.stringify(g);
  const leaks = [...new Set(AMERICAN.flatMap((p) => [...fullText.matchAll(p)].map((m) => m[0])))];
  if (leaks.length) warns.push(`possible American spelling: ${leaks.join(", ")}`);

  // ── range / items / answers alignment ──
  const range = g.range;
  const items = g.items || [];
  if (!Array.isArray(range) || range.length !== 2) {
    errs.push("group.range must be [start,end]");
  }
  const aKeys = Object.keys(answers);
  if (!aKeys.length) errs.push("no answers");

  // multiple_choice_multi mirrors one answer-array across the whole range.
  const isMulti = type === "multiple_choice_multi";

  if (Array.isArray(range) && range.length === 2) {
    const [start, end] = range;
    const expected = [];
    for (let n = start; n <= end; n += 1) expected.push(n);

    if (!isMulti) {
      // every item number in range must have a non-empty answer
      for (const n of expected) {
        if (!(String(n) in answers)) errs.push(`answer ${n} missing`);
      }
      if (items.length && items.length !== expected.length) {
        warns.push(`items(${items.length}) != range size(${expected.length})`);
      }
    }
  }

  // ── empty-answer guard ──
  for (const [k, v] of Object.entries(answers)) {
    const empty = v === "" || v == null || (Array.isArray(v) && v.filter((x) => String(x).trim()).length === 0);
    if (empty) errs.push(`answer ${k} is empty`);
  }

  // ── per-type answer-validity ──
  const choiceLabels = new Set((g.choices || []).map((c) => norm(c.label)));
  const paraLabels = new Set((passage?.paragraphs || []).map((p) => norm(p.label)));
  const normPassage = norm(passageText);

  const labelMustBeIn = (set, what) => {
    for (const [k, v] of Object.entries(answers)) {
      const vals = Array.isArray(v) ? v : [v];
      for (const one of vals) {
        if (!set.has(norm(one))) errs.push(`answer ${k} ("${one}") is not a valid ${what}`);
      }
    }
  };

  switch (type) {
    case "true_false_not_given":
      for (const [k, v] of Object.entries(answers)) if (!TFNG.has(norm(v))) errs.push(`answer ${k} ("${v}") must be TRUE/FALSE/NOT GIVEN`);
      break;
    case "yes_no_not_given":
      for (const [k, v] of Object.entries(answers)) if (!YNNG.has(norm(v))) errs.push(`answer ${k} ("${v}") must be YES/NO/NOT GIVEN`);
      break;
    case "matching_headings":
    case "matching_sentence_endings":
    case "matching_features":
      labelMustBeIn(choiceLabels, "choice label");
      break;
    case "matching_information":
      labelMustBeIn(paraLabels, "paragraph label");
      break;
    case "multiple_choice":
      for (const it of items) {
        const opts = new Set(Object.keys(it.options || {}).map(norm));
        const a = answers[it.number];
        if (a == null) continue;
        if (!opts.has(norm(a))) errs.push(`answer ${it.number} ("${a}") not in this item's options ${[...opts].join("/").toUpperCase()}`);
      }
      break;
    case "multiple_choice_multi": {
      const opts = new Set((g.choices || []).map((c) => norm(c.label)));
      for (const [k, v] of Object.entries(answers)) {
        const arr = Array.isArray(v) ? v : [v];
        if (arr.length < 2) errs.push(`answer ${k} must list ≥2 letters for multi-select`);
        for (const one of arr) if (!opts.has(norm(one))) errs.push(`answer ${k} ("${one}") not in choices`);
      }
      break;
    }
    default:
      // completion + short_answer + diagram_labeling: answer (or one accepted
      // alternative) must occur verbatim in the passage.
      if (FROM_PASSAGE.has(type)) {
        for (const [k, v] of Object.entries(answers)) {
          const vals = Array.isArray(v) ? v : [v];
          const found = vals.some((one) => normPassage.includes(norm(one)));
          if (!found) errs.push(`answer ${k} ("${vals.join('" / "')}") does not appear in the passage`);
        }
      }
  }

  // diagram image, if present, must be a verifiable Wikimedia file URL.
  if (g.imageUrl != null) {
    if (!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/.+\.(png|jpe?g|svg|gif)$/i.test(g.imageUrl)) {
      errs.push(`group.imageUrl is not a direct upload.wikimedia.org commons file URL: ${g.imageUrl}`);
    }
  }

  return { errs, warns };
}

// ── collect files ──
let files = process.argv.slice(2);
if (!files.length) {
  files = fs
    .readdirSync(LIB)
    .flatMap((dir) => {
      const full = path.join(LIB, dir);
      if (!fs.statSync(full).isDirectory()) return [];
      return fs.readdirSync(full).filter((f) => f.endsWith(".json")).map((f) => path.join(full, f));
    });
}

let failed = 0;
let warned = 0;
for (const file of files) {
  const { errs, warns } = validate(file);
  const rel = path.relative(ROOT, file);
  if (errs.length) {
    failed += 1;
    console.log(`✗ ${rel}`);
    for (const e of errs) console.log(`    ERROR: ${e}`);
    for (const w of warns) console.log(`    warn:  ${w}`);
  } else if (warns.length) {
    warned += 1;
    if (process.env.VERBOSE) {
      console.log(`~ ${rel}`);
      for (const w of warns) console.log(`    warn:  ${w}`);
    }
  }
}

console.log(
  `\n${files.length} drills checked · ${files.length - failed} valid · ${failed} FAILED · ${warned} with warnings (set VERBOSE=1 to list)`,
);
process.exit(failed ? 1 : 0);
