/**
 * Validate a reading drill JSON file before seeding to Firestore.
 *
 *   node scripts/cambridge/validate-reading-drill.mjs <id>
 *   node scripts/cambridge/validate-reading-drill.mjs rd-coral-reefs-tfng
 */

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  FLOW_CHART_LAYOUTS,
  TABLE_LAYOUTS,
  NOTE_LAYOUTS,
  SUMMARY_LAYOUTS,
  classifyGroupLayout,
  layoutVarietyVerdict,
  loadPeerLayoutCounts,
} from "../lib/context-layout.mjs";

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
      // Diagram/map labelling is the one type where a blank prompt is correct:
      // the gap belongs *on* the drawing, referenced by its number, and the
      // question-number badge beside the answer box is the label. A written
      // prompt here is a definition of the answer ("transparent, curved outer
      // part at the front of the eye"), which turns the task into a vocabulary
      // quiz that needs neither the diagram nor the passage. Only excused once
      // a drawing actually exists to carry the numbers.
      const labelsOnImage =
        (group.type === "diagram_labeling" || group.type === "map_labeling") && !!group.imageUrl;
      if (!item.prompt && !labelsOnImage) err(`items[${i}].prompt missing`);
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
    // Word-bank variants are answered with a letter from group.choices, so a
    // word limit does not apply to them.
    const isWordBank = Array.isArray(group.choices) && group.choices.length > 0;
    if (!group.wordLimit && !isWordBank) warn(`wordLimit recommended for type "${group.type}"`);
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

  // UI layout variety — flow charts / tables / notes / summaries must rotate shapes
  if (
    group.type === "flow_chart_completion" ||
    group.type === "table_completion" ||
    group.type === "note_completion" ||
    group.type === "summary_completion"
  ) {
    const classified = classifyGroupLayout(group);
    if (classified) {
      if (group.type === "flow_chart_completion") {
        const ctx = String(group.context || "");
        if (!ctx.trim()) err("flow_chart_completion: missing group.context");
        else if (!/↓|▼|⬇|→|->|⇒|\|/.test(ctx)) {
          err("flow_chart_completion: context needs step separators (↓ vertical, → horizontal, or | branches)");
        }
      }
      if (group.type === "table_completion" && group.context && !String(group.context).includes("|")) {
        err("table_completion: context must use pipe `|` column separators");
      }
      if (group.type === "summary_completion" && classified.layout === "single-block") {
        // Hard fail for new reading summaries — walls of text are the monotony bug
        let fresh = process.env.LAYOUT_VARIETY_STRICT === "1";
        if (!fresh) {
          try {
            fresh = Date.now() - statSync(path).mtimeMs < 48 * 60 * 60 * 1000;
          } catch {
            fresh = true;
          }
        }
        const msg =
          "summary_completion layout is a single-block wall of text — add 3–4 section subheadings (sectioned-prose) like real IELTS";
        if (fresh) err(msg);
        else warn(msg);
      }

      const allowed =
        classified.kind === "flow_chart"
          ? [...FLOW_CHART_LAYOUTS]
          : classified.kind === "table"
            ? [...TABLE_LAYOUTS]
            : classified.kind === "summary"
              ? [...SUMMARY_LAYOUTS]
              : [...NOTE_LAYOUTS];

      const peers = loadPeerLayoutCounts({
        dir: join(process.cwd(), "src/data/reading-drills"),
        selfPath: path,
        kind: classified.kind,
        extractGroups: (j) => j.data?.group || j.group || null,
        readFileSync,
        readdirSync,
        join,
        resolve,
      });

      // Fresh files (< 48h) and LAYOUT_VARIETY_STRICT=1 get a hard ERROR on
      // overused layouts so new generation cannot pile onto vertical-linear.
      // Older inventory only warns, so re-validation still passes.
      let isNew = process.env.LAYOUT_VARIETY_STRICT === "1";
      if (!isNew) {
        try {
          const ageMs = Date.now() - statSync(path).mtimeMs;
          isNew = ageMs < 48 * 60 * 60 * 1000;
        } catch {
          isNew = true;
        }
      }

      const verdict = layoutVarietyVerdict(classified.kind, classified.layout, peers, allowed, {
        isNew,
      });

      const inv = Object.entries(peers)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k}:${v}`)
        .join(" · ");
      console.log(`  layout: ${classified.layout}${inv ? `  (peers — ${inv})` : ""}`);

      if (verdict?.level === "error") err(verdict.message);
      else if (verdict?.level === "warn") warn(verdict.message);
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

// ── Answerability ──────────────────────────────────────────────────────────
// Shape checks above prove the drill renders. These prove it can be *solved*:
// a completion key that never appears in the passage, or one longer than the
// word limit the instructions state, is unanswerable no matter what the
// student writes.

const COMPLETION_TYPES = [
  "sentence_completion","summary_completion","note_completion","table_completion",
  "flow_chart_completion","short_answer","diagram_labeling",
];

const normText = (s) =>
  String(s ?? "")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-").replace(/ /g, " ")
    .replace(/\s+/g, " ").trim().toLowerCase();

const passageBody = normText((passage?.paragraphs ?? []).map((p) => p.text ?? "").join(" "));

/** Max words allowed, and whether a bare number rides free on top. */
function parseWordLimit(wl) {
  const t = String(wl ?? "").toUpperCase();
  if (!t) return null;
  const words = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4 };
  const allowsNumber = /(AND\/OR|AND|OR)\s+A\s+NUMBER/.test(t);
  const m = t.match(/NO MORE THAN (ONE|TWO|THREE|FOUR|\d+)\s+WORDS?/);
  if (m) return { max: words[m[1]] ?? parseInt(m[1], 10), allowsNumber };
  if (/ONE WORD ONLY|\bONE WORD\b/.test(t)) return { max: 1, allowsNumber };
  return null;
}

/** Split alternates: arrays, "a / b", "a OR b". */
const answerVariants = (a) =>
  (Array.isArray(a) ? a : [a]).flatMap((v) => String(v).split(/\s*\/\s*|\s+OR\s+/i));

if (group && passageBody && answers && typeof answers === "object") {
  const limit = parseWordLimit(group.wordLimit);

  for (const [num, raw] of Object.entries(answers)) {
    const variants = answerVariants(raw);

    if (COMPLETION_TYPES.includes(group.type)) {
      if (!variants.some((v) => normText(v) && passageBody.includes(normText(v)))) {
        err(`answers[${num}]=${JSON.stringify(raw)} does not occur in the passage — completion answers must be lifted verbatim`);
      }
      if (limit) {
        const count = (v) => {
          let toks = normText(v).split(" ").filter(Boolean);
          if (limit.allowsNumber) toks = toks.filter((t) => !/^[\d.,%-]+$/.test(t));
          return toks.length;
        };
        if (variants.every((v) => count(v) > limit.max)) {
          err(`answers[${num}]=${JSON.stringify(raw)} exceeds wordLimit "${group.wordLimit}" — a student obeying the instructions cannot produce it`);
        }
      }
    }

    if (TYPES_NEEDING_CHOICES.includes(group.type)) {
      const labels = new Set((group.choices ?? []).map((c) => String(c.label).toUpperCase()));
      if (labels.size && variants.every((v) => !labels.has(String(v).trim().toUpperCase())))
        err(`answers[${num}]=${JSON.stringify(raw)} is not one of group.choices`);
    }

    if (group.type === "multiple_choice") {
      const item = (group.items ?? []).find((it) => String(it.number) === String(num));
      const opts = new Set((item?.options ?? []).map((o) => String(o.label ?? o).toUpperCase()));
      if (opts.size && variants.every((v) => !opts.has(String(v).trim().toUpperCase())))
        err(`answers[${num}]=${JSON.stringify(raw)} is not one of the options for Q${num}`);
    }
  }

  // Evidence drives the "Show evidence" highlight, which is a plain substring
  // match. Mirror drill-runner's ellipsis split so authored "A… B" quotes pass.
  for (const item of group.items ?? []) {
    const evs = Array.isArray(item.evidence) ? item.evidence : item.evidence ? [item.evidence] : [];
    for (const ev of evs) {
      const parts = String(ev).split(/\s*(?:\.\.\.|…)\s*/);
      const terms = parts.length === 1
        ? [String(ev).trim()]
        : parts.map((x) => x.trim().replace(/^[.,;:—-]+|[.,;:]+$/g, "").trim()).filter((x) => x.length >= 8);
      if (terms.length && !terms.some((t) => passageBody.includes(normText(t))))
        warn(`items Q${item.number} evidence is not findable in the passage — "Show evidence" will highlight nothing`);
    }
  }

  // Matching headings must over-supply, or the last one falls out by elimination.
  if (group.type === "matching_headings") {
    const nc = (group.choices ?? []).length, ni = (group.items ?? []).length;
    if (nc && ni && nc <= ni)
      err(`matching_headings offers ${nc} headings for ${ni} paragraphs — supply at least one distractor`);
  }

  // TFNG/YNNG lose their point without a spread of verdicts.
  if (group.type === "true_false_not_given" || group.type === "yes_no_not_given") {
    const vals = Object.values(answers).map((v) => String(v).toUpperCase());
    if (vals.length >= 4 && new Set(vals).size === 1) err(`all ${vals.length} answers are "${vals[0]}"`);
    else if (vals.length >= 5 && !vals.includes("NOT GIVEN"))
      warn(`${vals.length} items and no NOT GIVEN — the NOT GIVEN judgement is the whole point of the type`);
  }
}

// Another drill already using this exact passage makes the second one a freebie.
{
  const dir = join(process.cwd(), "src/data/reading-drills");
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".json") || f === `${id}.json`) continue;
    try {
      const other = JSON.parse(readFileSync(join(dir, f), "utf8"));
      const body = normText((other.data?.passage?.paragraphs ?? []).map((p) => p.text ?? "").join(" "));
      if (body && body === passageBody) warn(`passage is identical to ${f.replace(/\.json$/, "")}`);
    } catch { /* that file has its own validation run */ }
  }
}

console.log(`\n${id}.json — ${errors} error(s), ${warnings} warning(s)`);
if (errors > 0) { console.log("Fix ERRORs before seeding."); process.exit(1); }
console.log("OK — ready to seed.");
