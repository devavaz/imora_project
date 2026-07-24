/**
 * Validate a reading drill JSON file before seeding to Firestore.
 *
 *   node scripts/cambridge/validate-reading-drill.mjs <id>
 *   node scripts/cambridge/validate-reading-drill.mjs rd-coral-reefs-tfng
 */

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const id = process.argv[2];
if (!id) { console.error("Usage: node validate-reading-drill.mjs <id>"); process.exit(1); }

const path = join(process.cwd(), "src/data/reading-drills", `${id}.json`);
if (!existsSync(path)) { console.error(`✗ File not found: ${path}`); process.exit(1); }

const raw = JSON.parse(readFileSync(path, "utf8"));

const VALID_TYPES = [
  "true_false_not_given","yes_no_not_given","matching_headings","matching_information",
  "matching_features","multiple_choice","multiple_choice_multi","sentence_completion",
  "summary_completion","note_completion","table_completion","short_answer",
  "matching_sentence_endings","flow_chart_completion","diagram_labeling",
];
const TYPES_NEEDING_CHOICES = [
  "matching_headings","matching_information","matching_features","matching_sentence_endings",
];
// Types where the answer is a label (A/B/C, i/ii/iii, TRUE/FALSE…) rather than
// verbatim passage text. Items should carry an `evidence` field so the renderer
// can highlight the justifying sentence instead of searching for the answer letter.
const TYPES_NEEDING_EVIDENCE = [
  "true_false_not_given","yes_no_not_given","matching_headings","matching_information",
  "matching_features","multiple_choice","multiple_choice_multi","matching_sentence_endings",
];

let errors = 0;
let warnings = 0;

function err(msg)  { console.log(`  ERROR: ${msg}`); errors++; }
function warn(msg) { console.log(`  WARN:  ${msg}`); warnings++; }

// Top-level fields
if (!raw.id)             err("missing id");
if (raw.id !== id)       warn(`id field "${raw.id}" ≠ filename "${id}"`);
if (!raw.question_type)  err("missing question_type");
if (!VALID_TYPES.includes(raw.question_type)) err(`unknown question_type "${raw.question_type}"`);
if (!raw.difficulty)     warn("missing difficulty (should be easy|medium|hard)");
if (!["easy","medium","hard",undefined].includes(raw.difficulty)) err(`invalid difficulty "${raw.difficulty}"`);
if (!raw.topic)          warn("missing topic");
if (!raw.source)         warn("missing source");

// data.passage
const passage = raw.data?.passage;
if (!passage)            err("missing data.passage");
else {
  if (!passage.title)    err("missing data.passage.title");
  if (!Array.isArray(passage.paragraphs) || passage.paragraphs.length < 3)
    err(`data.passage.paragraphs must be array of ≥3 items (got ${passage.paragraphs?.length ?? 0})`);
  else {
    const labeled = passage.paragraphs.filter(p => p.label);
    if (labeled.length !== passage.paragraphs.length)
      warn("some paragraphs are missing labels (A, B, C …)");
    passage.paragraphs.forEach((p, i) => {
      if (!p.text || p.text.length < 40)
        warn(`paragraph ${i} text is very short (${p.text?.length ?? 0} chars)`);
    });
    const wordCount = passage.paragraphs.reduce((s, p) => s + (p.text ?? "").split(" ").length, 0);
    if (wordCount < 150) warn(`passage only ~${wordCount} words — drill passages should be 200–350 words`);
    if (wordCount > 450) warn(`passage is ${wordCount} words — drill passages should be 200–350 words, trim it`);
  }
}

// data.group
const group = raw.data?.group;
if (!group)              err("missing data.group (must be singular object, not array)");
else {
  if (!Array.isArray(group.range) || group.range.length !== 2)
    err("group.range must be [start, end]");
  if (!group.type)       err("missing group.type");
  if (!group.instructions) warn("missing group.instructions");
  if (!Array.isArray(group.items) || group.items.length === 0)
    err("group.items is empty or missing");
  else {
    const [start, end] = group.range ?? [1, 0];
    const expectedCount = end - start + 1;
    if (group.items.length !== expectedCount)
      err(`group.range [${start},${end}] implies ${expectedCount} items but found ${group.items.length} — range[1] must equal the last item number`);
    const maxItemNum = Math.max(...(group.items ?? []).map(it => it.number ?? 0));
    if (maxItemNum > 0 && end !== maxItemNum)
      err(`group.range[1]=${end} but highest item number is ${maxItemNum} — they must match`);
    group.items.forEach((item, i) => {
      if (typeof item.number !== "number") err(`items[${i}].number missing`);
      if (!item.prompt) err(`items[${i}].prompt missing`);
      // Evidence not required for NOT GIVEN / NOT GIVEN answers (nothing to highlight).
      const answer = raw.data?.answers?.[String(item.number)];
      const isNotGiven = typeof answer === "string" && answer.includes("NOT GIVEN");
      if (TYPES_NEEDING_EVIDENCE.includes(group.type) && !item.evidence && !isNotGiven) {
        warn(`items[${i}] (Q${item.number}) missing evidence — add a verbatim passage excerpt that justifies the answer`);
      }
      if (group.type === "multiple_choice_multi" && item.evidence && !Array.isArray(item.evidence)) {
        warn(`items[${i}] (Q${item.number}) evidence should be an array for multiple_choice_multi — one entry per correct answer`);
      }
    });
  }
  if (TYPES_NEEDING_CHOICES.includes(group.type)) {
    if (!Array.isArray(group.choices) || group.choices.length === 0)
      err(`group.choices required for type "${group.type}"`);
    else {
      group.choices.forEach((c, i) => {
        if (!c.label) err(`choices[${i}].label missing`);
        if (!c.text)  err(`choices[${i}].text missing`);
      });
    }
  }
  if (group.type === "multiple_choice") {
    (group.items ?? []).forEach((item, i) => {
      if (!Array.isArray(item.options) || item.options.length < 3)
        err(`items[${i}].options needs A/B/C for multiple_choice`);
    });
  }
  if (["sentence_completion","summary_completion","note_completion","short_answer","table_completion","flow_chart_completion"].includes(group.type)) {
    if (!group.wordLimit) warn(`wordLimit recommended for type "${group.type}"`);
  }
  // For context-based types, verify the highest numbered blank in context matches range[1]
  if (group.context) {
    const ctxBlanks = [...group.context.matchAll(/(\d+)_{3,}/g)].map(m => parseInt(m[1], 10));
    if (ctxBlanks.length > 0) {
      const maxCtxBlank = Math.max(...ctxBlanks);
      const [, end] = group.range ?? [1, 0];
      if (maxCtxBlank !== end)
        err(`group.range[1]=${end} but highest blank in context is ${maxCtxBlank} — they must match`);
    }
  }
}

// data.answers
const answers = raw.data?.answers;
if (!answers || typeof answers !== "object")
  err("missing data.answers");
else {
  const [start, end] = group?.range ?? [1, 0];
  for (let n = start; n <= end; n++) {
    if (!(String(n) in answers)) err(`answers missing key ${n}`);
  }
  const tfngValues = ["TRUE","FALSE","NOT GIVEN"];
  const yngnValues = ["YES","NO","NOT GIVEN"];
  if (group?.type === "true_false_not_given") {
    Object.entries(answers).forEach(([k, v]) => {
      if (!tfngValues.includes(v)) err(`answers[${k}]="${v}" — must be TRUE/FALSE/NOT GIVEN`);
    });
  }
  if (group?.type === "yes_no_not_given") {
    Object.entries(answers).forEach(([k, v]) => {
      if (!yngnValues.includes(v)) err(`answers[${k}]="${v}" — must be YES/NO/NOT GIVEN`);
    });
  }
}

console.log(`\n${id}.json — ${errors} error(s), ${warnings} warning(s)`);
if (errors > 0) { console.log("Fix ERRORs before seeding."); process.exit(1); }
console.log("OK — ready to seed.");
