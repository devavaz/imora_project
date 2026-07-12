#!/usr/bin/env node
/**
 * TTS listening-script validator — gates a Section-1 script before `tts:synth`.
 *
 * Mirrors the app's grader (reading-questions.tsx `normalize`: trim + lowercase +
 * collapse whitespace — NO number-word normalization) so a script that passes
 * here is actually answerable in the app, AND enforces the IELTS-authenticity
 * rules in scripts/tts/AGENT.md that the author can't eyeball reliably:
 *   - 10 questions, range/items/answers aligned, no empty answers
 *   - completion/short-answer answers SPOKEN verbatim in the transcript
 *     (text answers are hard-failed; numeric answers like times/prices are
 *      resolved through a small word→digit pass and only warned if unconfirmed)
 *   - answers revealed in ascending spoken order (the hard IELTS rule)
 *   - answers obey the stated word limit
 *   - voices resolve; turns reference declared speakers; transcript long enough
 *
 * Usage:
 *   node scripts/tts/validate.mjs <id|file.json> [more ...]
 *   node scripts/tts/validate.mjs            # validates every script in the dir
 *
 * Exit 0 = all valid, 1 = at least one ERROR (so it can gate tts:synth).
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const DIR = path.join(ROOT, "src/data/tts/scripts");

// ── grader-identical normalisation ──────────────────────────────────────────
const norm = (v) => String(v).trim().toLowerCase().replace(/\s+/g, " ");

// Answers copied verbatim FROM the spoken transcript.
const FROM_TRANSCRIPT = new Set([
  "note_completion", "sentence_completion", "summary_completion",
  "table_completion", "flow_chart_completion", "form_completion", // form_completion → note_completion at synth
  "short_answer", "map_labeling", "diagram_labeling",
]);
// App QuestionType set (+ legacy aliases form_completion / matching that synth remaps).
const ALLOWED_TYPES = new Set([
  ...FROM_TRANSCRIPT,
  "multiple_choice", "multiple_choice_multi",
  "matching", "matching_information", "matching_features",
]);

// ── voice resolution (kept in sync with synth.mjs) ──────────────────────────
const GEMINI_VOICES = new Set(
  ["Zephyr","Puck","Charon","Kore","Fenrir","Leda","Orus","Aoede","Callirrhoe",
   "Autonoe","Enceladus","Iapetus","Umbriel","Algieba","Despina","Erinome",
   "Algenib","Rasalgethi","Laomedeia","Achernar","Alnilam","Schedar","Gacrux",
   "Pulcherrima","Achird","Zubenelgenubi","Vindemiatrix","Sadachbia",
   "Sadaltager","Sulafat"].map((v) => v.toLowerCase()),
);
const LEGACY_MAP = { daniel:1, george:1, eric:1, brian:1, lily:1, sarah:1, alice:1, matilda:1 };
// Kokoro-ONNX British/American voice prefixes (synth-free.py --provider=kokoro)
const KOKORO_PREFIX = /^(af|am|bf|bm)_/i;
const voiceResolves = (name) => {
  const n = String(name).trim().toLowerCase();
  return GEMINI_VOICES.has(n) || n in LEGACY_MAP || KOKORO_PREFIX.test(n);
};

// ── number-word → digit helpers (for numeric answer confirmation) ───────────
const ONES = { zero:0, oh:0, o:0, nought:0, one:1, two:2, three:3, four:4, five:5,
  six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13,
  fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19 };
const TENS = { twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };

// Build the set of numbers SPOKEN in the transcript, as canonical digit strings.
function spokenNumbers(transcript) {
  const out = new Set();
  const lc = transcript.toLowerCase();

  // 1) plain digit runs already written in the transcript
  for (const m of lc.matchAll(/\d[\d.:]*/g)) out.add(m[0].replace(/[^\d]/g, ""));

  // 2) clock times spoken in words → HMM canonical (e.g. "six thirty" → 630)
  const hour = "(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
  const toMin = (w) => ({ thirty:"30", fifteen:"15", "forty-five":"45", "forty five":"45", "o'clock":"00", oclock:"00" }[w] ?? null);
  for (const m of lc.matchAll(new RegExp(`${hour}\\s+(thirty|fifteen|forty-five|forty five|o'clock|oclock)`, "g"))) {
    const h = ONES[m[1]], mm = toMin(m[2]); if (h && mm) out.add(`${h}${mm}`);
  }
  for (const m of lc.matchAll(new RegExp(`half past ${hour}`, "g"))) out.add(`${ONES[m[1]]}30`);
  for (const m of lc.matchAll(new RegExp(`quarter past ${hour}`, "g"))) out.add(`${ONES[m[1]]}15`);
  for (const m of lc.matchAll(new RegExp(`quarter to ${hour}`, "g"))) { const h = ONES[m[1]] - 1; out.add(`${h <= 0 ? 12 : h}45`); }

  // 3) cardinal number words → integer (handles tens-units, hundreds, "and")
  const toks = lc.replace(/[^a-z\s-]/g, " ").split(/[\s-]+/).filter(Boolean);
  let cur = 0, run = 0, active = false;
  const flush = () => { if (active) { out.add(String(cur + run)); cur = 0; run = 0; active = false; } };
  for (const t of toks) {
    if (t in ONES) { run += ONES[t]; active = true; }
    else if (t in TENS) { run += TENS[t]; active = true; }
    else if (t === "hundred") { run = (run || 1) * 100; cur += run; run = 0; active = true; }
    else if (t === "thousand") { cur = (cur + run || 1) * 1000; run = 0; active = true; }
    else if (t === "and" && active) { /* keep accumulating */ }
    else flush();
  }
  flush();
  return out;
}

// Canonical digit form of an answer ("6.30"→"630", "20%"→"20", "£180"→"180").
const digitsOf = (s) => String(s).replace(/[^\d]/g, "");
const hasDigit = (s) => /\d/.test(String(s));

// Word-limit parser → max words allowed (number tokens count as words too).
function wordLimitMax(wl) {
  if (!wl) return null;
  const s = wl.toLowerCase();
  if (/\bone word\b/.test(s)) return 1;
  if (/\btwo words\b/.test(s)) return 2;
  if (/\bthree words\b/.test(s)) return 3;
  const m = s.match(/no more than (\w+) words?/);
  const map = { one:1, two:2, three:3, four:4 };
  return m ? map[m[1]] ?? null : null;
}
const wordCount = (s) => String(s).trim().split(/\s+/).filter(Boolean).length;

function validate(file) {
  const errs = [], warns = [];
  let s;
  try { s = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { return { errs: [`invalid JSON: ${e.message}`], warns: [] }; }

  // ── top-level shape ──
  if (!s.title) errs.push("missing title");
  if (typeof s.section !== "number") warns.push("missing/!number section");
  if (!["easy", "medium", "hard"].includes(s.difficulty)) warns.push(`difficulty should be easy|medium|hard (got "${s.difficulty}")`);
  if (!s.context) warns.push("missing context (one-line scenario)");

  // ── voices + turns ──
  const voices = s.voices || {};
  if (!Object.keys(voices).length) errs.push("no voices declared");
  for (const [sp, name] of Object.entries(voices)) {
    if (!voiceResolves(name)) errs.push(`voice "${name}" (speaker ${sp}) is not a Gemini voice or known legacy alias`);
  }
  const turns = s.turns || [];
  if (!turns.length) errs.push("no turns");
  for (let i = 0; i < turns.length; i++) {
    if (!turns[i].speaker || !(turns[i].speaker in voices)) errs.push(`turn ${i} speaker "${turns[i].speaker}" not in voices`);
    if (!String(turns[i].text || "").trim()) errs.push(`turn ${i} has empty text`);
  }
  const transcript = turns.map((t) => t.text || "").join(" ");
  // Answers are heard in the dialogue, never in the Narrator's "questions 1 to 10"
  // boilerplate — exclude Narrator turns so that intro text can't false-match
  // (e.g. answer "ten" colliding with "questions one to ten") or skew ordering.
  const answerText = turns.filter((t) => t.speaker !== "Narrator").map((t) => t.text || "").join(" ");
  const words = transcript.split(/\s+/).filter(Boolean).length;
  if (words && words < 450) warns.push(`transcript is ${words} words — thin (target 500–650 for a full Section)`);
  if (words > 800) warns.push(`transcript is ${words} words — long`);
  if (turns.length && turns.length < 20) warns.push(`only ${turns.length} turns — thin (target ~28–36)`);

  // ── drill / group ──
  const drill = s.drill || {};
  const g = drill.group || {};
  const answers = drill.answers || {};
  const type = g.type;
  if (!type) errs.push("missing drill.group.type");
  else if (!ALLOWED_TYPES.has(type)) errs.push(`group.type "${type}" not a listening type`);

  const range = g.range;
  const items = g.items || [];
  if (!Array.isArray(range) || range.length !== 2) errs.push("group.range must be [start,end]");
  const isMulti = type === "multiple_choice_multi";

  let expected = [];
  if (Array.isArray(range) && range.length === 2) {
    for (let n = range[0]; n <= range[1]; n++) expected.push(n);
    if (expected.length < 10) warns.push(`only ${expected.length} questions — a full IELTS Section has 10`);
    if (!isMulti) {
      for (const n of expected) if (!(String(n) in answers)) errs.push(`answer ${n} missing`);
      for (const k of Object.keys(answers)) if (!expected.includes(Number(k))) errs.push(`answer ${k} is outside range`);
      if (items.length && items.length !== expected.length) errs.push(`items(${items.length}) != range size(${expected.length})`);
    }
  }
  if (!Object.keys(answers).length) errs.push("no answers");
  for (const [k, v] of Object.entries(answers)) {
    const empty = v === "" || v == null || (Array.isArray(v) && v.filter((x) => String(x).trim()).length === 0);
    if (empty) errs.push(`answer ${k} is empty`);
  }

  // ── per-type answer validity ──
  if (type === "multiple_choice") {
    for (const it of items) {
      const labels = new Set((it.options || []).map((o) => norm(o.label)));
      const a = answers[it.number];
      if (a != null && !labels.has(norm(a))) errs.push(`answer ${it.number} ("${a}") not in item options ${[...labels].join("/").toUpperCase()}`);
    }
  } else if (isMulti) {
    const labels = new Set((g.choices || []).map((c) => norm(c.label)));
    for (const [k, v] of Object.entries(answers)) {
      const arr = Array.isArray(v) ? v : [v];
      if (arr.length < 2) errs.push(`answer ${k} must list ≥2 letters for multi-select`);
      for (const one of arr) if (!labels.has(norm(one))) errs.push(`answer ${k} ("${one}") not in group.choices`);
    }
  } else if (FROM_TRANSCRIPT.has(type)) {
    const tNorm = norm(answerText);
    const tDigits = answerText.replace(/[^\d]/g, "");
    const spoken = spokenNumbers(answerText);
    for (const [k, v] of Object.entries(answers)) {
      const vals = Array.isArray(v) ? v : [v];
      // text confirmation: at least one variant spoken verbatim
      const textHit = vals.some((one) => tNorm.includes(norm(one)));
      if (!textHit) {
        // numeric fallback: a digit-bearing variant whose number is spoken
        const numerics = vals.filter(hasDigit).map(digitsOf).filter(Boolean);
        const numHit = numerics.some((d) => spoken.has(d) || (d && tDigits.includes(d)));
        if (numerics.length && numHit) {
          warns.push(`answer ${k} ("${vals.join('" / "')}") not verbatim but the number is spoken — confirm it's the right value`);
        } else {
          errs.push(`answer ${k} ("${vals.join('" / "')}") is never spoken in the transcript`);
        }
      }
      // word-limit: at least one variant must be writable within the limit
      const max = wordLimitMax(g.wordLimit);
      if (max != null && !vals.some((one) => wordCount(one) <= max)) {
        errs.push(`answer ${k} ("${vals.join('" / "')}") exceeds the word limit (${g.wordLimit})`);
      }
    }

    // ── answers revealed in ascending spoken order (hard IELTS rule) ──
    let prevPos = -1, ordered = true;
    for (const n of expected) {
      const v = answers[String(n)]; if (v == null) continue;
      const vals = Array.isArray(v) ? v : [v];
      const positions = vals.map((one) => tNorm.indexOf(norm(one))).filter((p) => p >= 0);
      if (!positions.length) continue; // numeric-only; skip ordering
      const pos = Math.min(...positions);
      if (pos < prevPos) ordered = false;
      prevPos = Math.max(prevPos, pos);
    }
    if (!ordered) warns.push("answers may not be revealed in ascending order (check spoken sequence)");
  }

  // ── traps heuristic (Section-1 authenticity) ──
  const trapSignals = [
    /\b(sorry|actually|no,|i mean|let me correct|rather|on second thought)\b/i, // self-correction
    /\b([A-Z]-){2,}[A-Z]\b/,                                                     // spelled-out word
    /\bnot\b.+\b(it'?s|but)\b/i,                                                 // rejected distractor
  ];
  if (FROM_TRANSCRIPT.has(type) || type === "multiple_choice") {
    const trapCount = trapSignals.filter((re) => re.test(transcript)).length;
    if (trapCount === 0) warns.push("no listening traps detected (self-correction / spelled-out / rejected option) — IELTS Section 1 has 4–6");
  }

  return { errs, warns };
}

// ── collect files ──
let args = process.argv.slice(2);
let files;
if (args.length) {
  files = args.map((a) => a.endsWith(".json") ? path.resolve(a) : path.join(DIR, `${a}.json`));
} else {
  files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => path.join(DIR, f));
}

let failed = 0, warned = 0;
for (const file of files) {
  const { errs, warns } = validate(file);
  const rel = path.relative(ROOT, file);
  if (errs.length) {
    failed++;
    console.log(`✗ ${rel}`);
    for (const e of errs) console.log(`    ERROR: ${e}`);
    for (const w of warns) console.log(`    warn:  ${w}`);
  } else if (warns.length) {
    warned++;
    console.log(`~ ${rel}`);
    for (const w of warns) console.log(`    warn:  ${w}`);
  } else {
    console.log(`✓ ${rel}`);
  }
}
console.log(`\n${files.length} scripts checked · ${files.length - failed} valid · ${failed} FAILED · ${warned} with warnings`);
process.exit(failed ? 1 : 0);
