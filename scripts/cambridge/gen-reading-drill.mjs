/**
 * Wikipedia → IELTS reading drill generator (single generator for the project).
 *
 * Fetches an open-source passage, asks the Antigravity CLI (`agy -p`) to author
 * ONE question group against the official IELTS conventions encoded in
 * buildPrompt(), writes the result to src/data/reading-drills/<id>.json, and
 * gates publication on scripts/cambridge/validate-reading-drill.mjs — the same
 * audit the existing corpus is held to. Nothing is seeded unless it passes.
 *
 * The per-type rules in buildPrompt() are the single source of truth for what a
 * correct drill looks like. They come from the IELTS Academic Reading format
 * notes and published sample-paper rubrics, not from invention; see the
 * IELTS conventions block for the two that generators most often break
 * (question order, and when an option letter may be reused).
 *
 *   node scripts/cambridge/gen-reading-drill.mjs
 *   node scripts/cambridge/gen-reading-drill.mjs --topic="coral reefs"
 *   node scripts/cambridge/gen-reading-drill.mjs --type=matching_headings
 *   node scripts/cambridge/gen-reading-drill.mjs --difficulty=medium --count=3
 *   node scripts/cambridge/gen-reading-drill.mjs --dry-run
 *   node scripts/cambridge/gen-reading-drill.mjs --seed      # publish after a clean pass
 */

import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { db } from "../lib/fb.mjs";
import { rebuildDrillCounts } from "../lib/rebuild-drill-counts.mjs";
import { loadPeerLayoutCounts } from "../lib/context-layout.mjs";

// ── CLI args ────────────────────────────────────────────────────────────────
const arg  = (k, d) => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const flag = k => process.argv.includes(`--${k}`);

const topicArg     = arg("topic", "");
const typeArg      = arg("type", "");
const difficulty   = arg("difficulty", "easy");
const count        = parseInt(arg("count", "1"), 10);
const dryRun       = flag("dry-run");
const doSeed       = flag("seed");
const debug        = flag("debug");

// ── Type + topic banks ──────────────────────────────────────────────────────
const READING_TYPES = [
  "true_false_not_given",
  "yes_no_not_given",
  "matching_headings",
  "matching_information",
  "matching_features",
  "matching_sentence_endings",
  "multiple_choice",
  "multiple_choice_multi",
  "sentence_completion",
  "summary_completion",
  "note_completion",
  "table_completion",
  "flow_chart_completion",
  "diagram_labeling",
  "short_answer",
];

// Topics that yield clean, academic Wikipedia prose
const TOPIC_BANK = [
  "coral reef ecology", "bird migration", "ancient Roman aqueducts",
  "urban heat island", "bioluminescence deep sea", "gut microbiome",
  "sleep deprivation effects", "mangrove forest ecosystem",
  "honey bee communication", "ocean acidification", "medieval castle",
  "language acquisition children", "dark matter astronomy",
  "plastic pollution ocean", "amazon rainforest biodiversity",
  "ice age megafauna", "sustainable architecture green building",
  "human memory cognitive science", "volcanic eruption geology",
  "mars exploration history", "mycelium fungal network",
  "solar energy photovoltaic", "cognitive bias psychology",
  "ancient egypt pharaoh", "antarctic ice sheet", "urban farming vertical",
  "whale song communication", "rainwater harvesting", "cave painting paleolithic",
  "tea history culture",
];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// ── Wikipedia fetch ─────────────────────────────────────────────────────────
async function searchWikipedia(query) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=3&origin=*`;
  const res = await fetch(url, { headers: { "User-Agent": "get9-drill-gen/1.0" } });
  const json = await res.json();
  return (json.query?.search ?? []).map(r => r.title);
}

async function fetchWikipediaText(title) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=true&exsectionformat=plain&titles=${encodeURIComponent(title)}&format=json&origin=*`;
  const res = await fetch(url, { headers: { "User-Agent": "get9-drill-gen/1.0" } });
  const json = await res.json();
  const pages = json.query?.pages ?? {};
  const page  = Object.values(pages)[0];
  if (!page || page.missing !== undefined) return null;
  return { title: page.title, text: page.extract ?? "" };
}

// ── Text cleaning ───────────────────────────────────────────────────────────
function cleanPassage(rawText) {
  return rawText
    .replace(/==+\s*[^=]+\s*==+/g, "§BREAK§")  // section headers → break marker
    .replace(/\[[\d]+\]/g, "")                  // citation refs [1]
    .replace(/\([^)]{0,6}\)/g, "")              // short parentheticals like (2019)
    .replace(/[ \t]+/g, " ")
    .split(/\n+/)
    .map(l => l.trim())
    .filter(Boolean);
}

/**
 * Extract a DRILL-length passage, not a full exam passage.
 *
 * A drill is one question group, and validate-reading-drill.mjs expects
 * 200–350 words (corpus median is 234). The generator previously took up to
 * 960 words, so every drill it produced tripped the length check. Paragraphs
 * are also capped individually and trimmed at a sentence boundary, so one long
 * Wikipedia paragraph cannot eat the whole budget.
 */
const TARGET_WORDS = 330;
const MAX_PARA_WORDS = 95;
const MAX_PARAS = 6;
const MIN_PARAS = 4;

function trimToSentence(text, maxWords) {
  const words = text.split(" ");
  if (words.length <= maxWords) return text;
  const cut = words.slice(0, maxWords).join(" ");
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return stop > 40 ? cut.slice(0, stop + 1) : cut.replace(/[,;:]?\s*\S*$/, "") + ".";
}

function extractParagraphs(lines) {
  const paras = [];
  let wordCount = 0;

  const consider = (line, minLen) => {
    if (paras.length >= MAX_PARAS || wordCount >= TARGET_WORDS) return;
    if (line === "§BREAK§" || line.length < minLen) return;
    if (/^\d|^[A-Z][a-z]{0,3}\./.test(line) && line.split(" ").length < 8) return;
    const text = trimToSentence(line, MAX_PARA_WORDS);
    const words = text.split(" ").length;
    if (words < 25) return;
    if (wordCount + words > TARGET_WORDS + 40) return;
    paras.push(text);
    wordCount += words;
  };

  for (const line of lines) consider(line, 90);
  // Short article? relax the length filter rather than return too few paragraphs.
  if (paras.length < MIN_PARAS) for (const line of lines) if (!paras.some(p => line.startsWith(p.slice(0, 40)))) consider(line, 50);

  return paras.map((text, i) => ({ label: String.fromCharCode(65 + i), text }));
}

// ── agy call ────────────────────────────────────────────────────────────────
function agy(prompt) {
  return execFileSync("agy", ["-p", prompt], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    timeout: 5 * 60 * 1000,
  });
}

function parseJson(raw) {
  const t = raw.trim().replace(/^```(json)?/i, "").replace(/```$/i, "").trim();
  const s = t.indexOf("["), o = t.indexOf("{");
  const start = s === -1 ? o : o === -1 ? s : Math.min(s, o);
  if (start === -1) throw new Error("No JSON object found in agy response");
  return JSON.parse(t.slice(start));
}

// ── IELTS conventions ───────────────────────────────────────────────────────
/**
 * Rules below are taken from the official IELTS Academic Reading format notes
 * and the published sample paper rubrics (ielts.org), not from invention. The
 * two that matter most and are most often got wrong by a generator:
 *
 *   • ORDER — most types run in passage order. Matching headings, matching
 *     information and every summary/note/table/flow-chart/diagram completion
 *     explicitly do NOT.
 *   • REUSE — matching information and matching features may reuse a letter,
 *     but only if the rubric says so; matching headings and sentence endings
 *     never reuse one.
 */
const IN_PASSAGE_ORDER = new Set([
  "multiple_choice", "multiple_choice_multi", "true_false_not_given",
  "yes_no_not_given", "sentence_completion", "short_answer",
  "matching_sentence_endings",
]);

const LABEL_ANSWER_TYPES = new Set([
  "true_false_not_given", "yes_no_not_given", "matching_headings",
  "matching_information", "matching_features", "matching_sentence_endings",
  "multiple_choice", "multiple_choice_multi",
]);

const CONTEXT_LAYOUTS = {
  summary_completion:   ["sectioned-prose", "multi-para", "word-bank"],
  note_completion:      ["sectioned-form", "outline-notes", "mixed-fill", "two-block"],
  table_completion:     ["options-3col", "schedule", "comparison-2col", "feature-matrix", "timeline", "scattered-blanks"],
  flow_chart_completion:["vertical-linear", "vertical-staged", "horizontal", "branched", "sectioned", "word-bank"],
};

const ID_PREFIX = {
  true_false_not_given: "tfng", yes_no_not_given: "yngn", matching_headings: "mh",
  matching_information: "mi", matching_features: "mf", matching_sentence_endings: "mse",
  multiple_choice: "mc", multiple_choice_multi: "mcm", sentence_completion: "sc",
  summary_completion: "sumc", note_completion: "nc", table_completion: "tc",
  flow_chart_completion: "fc", short_answer: "sa", diagram_labeling: "dl",
};

/** Which shapes are currently thin in the reading corpus, so new drills rotate. */
function underusedLayouts(qType) {
  const kindByType = {
    summary_completion: "summary", note_completion: "note",
    table_completion: "table", flow_chart_completion: "flow_chart",
  };
  const kind = kindByType[qType];
  if (!kind) return null;
  try {
    const counts = loadPeerLayoutCounts({
      dir: join(process.cwd(), "src/data/reading-drills"),
      selfPath: join(process.cwd(), "src/data/reading-drills", "__new__.json"),
      kind,
      extractGroups: (j) => j.data?.group || j.group || null,
      readFileSync, readdirSync, join, resolve,
    });
    const allowed = CONTEXT_LAYOUTS[qType] || [];
    const min = Math.min(...allowed.map((l) => counts[l] || 0));
    const thin = allowed.filter((l) => (counts[l] || 0) === min);
    const inv = allowed.map((l) => `${l}:${counts[l] || 0}`).join(" · ");
    return { thin, inv };
  } catch {
    return null;
  }
}

// ── Prompt builder ──────────────────────────────────────────────────────────
function buildPrompt(qType, difficulty, paragraphs, passageTitle) {
  const labels = paragraphs.map((p) => p.label).join("–");
  const nPara = paragraphs.length;
  const paraBlock = paragraphs.map((p) => `${p.label}. ${p.text}`).join("\n\n");
  const diffNote = {
    easy:   "plain statements, answers near the surface of the text",
    medium: "paraphrased statements, answers require rereading a sentence",
    hard:   "heavily paraphrased, distractors close to the correct answer",
  }[difficulty] || "plain statements";

  const ordered = IN_PASSAGE_ORDER.has(qType);
  const lay = underusedLayouts(qType);

  const typeGuides = {
    true_false_not_given: `
TYPE: true_false_not_given — statements about FACTS stated in the passage.
- 6–8 statements. Answer each exactly "TRUE", "FALSE" or "NOT GIVEN".
- FALSE means the passage CONTRADICTS the statement.
- NOT GIVEN means the passage neither confirms nor denies it. If the passage
  gives a different figure, cause or date, that is FALSE, not NOT GIVEN.
- The set MUST contain at least one of each verdict. Never all the same.
- instructions: "Do the following statements agree with the information given in the reading passage? Write TRUE if the statement agrees with the information, FALSE if the statement contradicts the information, NOT GIVEN if there is no information on this."
- Shape: { "range":[1,6], "type":"true_false_not_given", "instructions":"…",
  "items":[{ "number":1, "prompt":"statement", "evidence":"verbatim sentence" }] }
- answers: { "1":"TRUE", "2":"FALSE", "3":"NOT GIVEN" }`,

    yes_no_not_given: `
TYPE: yes_no_not_given — statements about the WRITER'S VIEWS or CLAIMS.
- ONLY valid when the passage argues a case or reports opinions. If this
  passage is purely factual, return {"skip":"passage is factual, not
  argumentative"} instead of questions.
- 6–8 statements. Answer exactly "YES", "NO" or "NOT GIVEN".
- If the passage sets out both sides and does NOT settle the point, the answer
  is NOT GIVEN — never NO.
- instructions: "Do the following statements agree with the views of the writer in the reading passage? Write YES if the statement agrees with the views of the writer, NO if the statement contradicts the views of the writer, NOT GIVEN if it is impossible to say what the writer thinks about this."
- Shape as true_false_not_given, with type "yes_no_not_given".`,

    matching_headings: `
TYPE: matching_headings
- Headings use lower-case Roman numerals: i, ii, iii, iv …
- Supply AT LEAST TWO MORE headings than paragraphs being matched. Spare
  headings are distractors and must fit NO paragraph.
- No heading may be used more than once.
- Each heading must capture the paragraph's MAIN idea, not one detail in it. A
  heading that matches only a single sentence is a distractor, not an answer.
- Answers are NOT in passage order — vary them.
- Match ${Math.min(nPara, 6)} paragraphs; supply ${Math.min(nPara, 6) + 2}+ headings.
- instructions: "The reading passage has ${nPara} paragraphs, ${labels}. Choose the correct heading for each paragraph from the list of headings below. Write the correct number, i–x, in boxes 1–${Math.min(nPara, 6)} on your answer sheet."
- items prompt = "Paragraph A", "Paragraph B" …; each item carries "evidence"
  = a verbatim sentence FROM THAT PARAGRAPH.
- answers: { "1":"v", "2":"ii" }`,

    matching_information: `
TYPE: matching_information — "Which paragraph contains the following information?"
- 5–7 statements, each describing information located in one paragraph.
- group.choices = paragraph labels: { "label":"A", "text":"Paragraph A" } …
- A paragraph MAY be used more than once. If any letter repeats, the
  instructions MUST end with "NB You may use any letter more than once."
- Answers are NOT in passage order.
- Each item carries "evidence" = a verbatim sentence from the keyed paragraph.
- instructions: "The reading passage has ${nPara} paragraphs, ${labels}. Which paragraph contains the following information? Write the correct letter, ${labels}, in boxes 1–6 on your answer sheet."`,

    matching_features: `
TYPE: matching_features
- group.choices = 4–6 named entities from the passage (people, species, places, periods).
- 5–7 statements, each uniquely attributable to one entity.
- Supply MORE options than needed; options may be reused. If any letter
  repeats, the instructions MUST end with "NB You may use any letter more than once."
- Never write a statement that fits two entities equally well.
- Each item carries "evidence" = a verbatim sentence naming that entity.
- instructions: "Match each statement with the correct <entity type>, A–F, below. Write the correct letter, A–F, in boxes 1–6 on your answer sheet."`,

    matching_sentence_endings: `
TYPE: matching_sentence_endings
- 5–7 sentence beginnings as items; beginnings FOLLOW passage order.
- Supply AT LEAST TWO MORE endings than beginnings. No ending is used twice.
- Every ending must be grammatically possible after every beginning, so the
  task cannot be solved by grammar alone — only meaning decides.
- Distractor endings must contain no invented facts, and must not be a true
  statement about a different beginning.
- Each item carries "evidence" = the verbatim sentence that justifies the match.
- instructions: "Complete each sentence with the correct ending, A–G, below. Write the correct letter, A–G, in boxes 1–6 on your answer sheet."`,

    multiple_choice: `
TYPE: multiple_choice
- 4–5 questions, each with its own options on item.options (NOT group.choices).
- Use A, B, C or A, B, C, D. Exactly one correct.
- Distractors must be plausible and drawn from the passage's own subject matter.
  NEVER build a distractor around "only", "exclusively", "always" or "never" —
  an absolute word gives the answer away by elimination.
- Answers follow passage order. Vary the correct letter across questions.
- Each item carries "evidence" = the verbatim sentence proving the key.
- instructions: "Choose the correct letter, A, B, C or D."`,

    multiple_choice_multi: `
TYPE: multiple_choice_multi
- 1–3 questions. Each offers five options A–E with EXACTLY TWO correct.
- The answer is an ARRAY of two letters keyed under the item's number.
- Vary which pair is correct — never make "B and C" the answer every time.
- "evidence" is an ARRAY: one verbatim sentence per correct option.
- instructions: "Choose TWO letters, A–E."
- answers: { "1": ["A","C"] }`,

    sentence_completion: `
TYPE: sentence_completion
- 5–7 sentences, blank written INSIDE the item prompt as "_____".
- The answer must be copied VERBATIM from the passage and obey the word limit.
- Do not paraphrase the passage in a way that makes the key unextractable.
- Answers follow passage order.
- instructions: "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer."
- wordLimit: "NO MORE THAN TWO WORDS"`,

    summary_completion: `
TYPE: summary_completion
- An 80–120 word summary in group.context with blanks written N_____ .
- Answers verbatim from the passage, within the word limit. NOT in passage order.
- instructions: "Complete the summary below. Choose NO MORE THAN TWO WORDS from the passage for each answer."
- For the word-bank variant instead supply group.choices A–G (more words than
  blanks) and use: "Complete the summary using the list of words, A–G, below."
- Never write the summary as one unbroken wall of text.
- Shape: { "range":[1,N], "type":"<type>", "instructions":"…", "wordLimit":"…",
  "context":"… 1_____ … 2_____ …",
  "items":[{ "number":1, "prompt":"short clue for blank 1" }, …] }
- answers: { "1":"verbatim words", "2":"verbatim words" }`,

    note_completion: `
TYPE: note_completion
- group.context holds the notes with blanks written N_____ .
- Answers verbatim from the passage, within the word limit. NOT in passage order.
- instructions: "Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer."
- Shape: { "range":[1,N], "type":"<type>", "instructions":"…", "wordLimit":"…",
  "context":"… 1_____ … 2_____ …",
  "items":[{ "number":1, "prompt":"short clue for blank 1" }, …] }
- answers: { "1":"verbatim words", "2":"verbatim words" }`,

    table_completion: `
TYPE: table_completion
- group.context is a pipe table; the first row is the header. Blanks are N_____ .
- Answers verbatim from the passage, within the word limit. NOT in passage order.
- instructions: "Complete the table below. Choose NO MORE THAN TWO WORDS from the passage for each answer."
- Shape: { "range":[1,N], "type":"<type>", "instructions":"…", "wordLimit":"…",
  "context":"… 1_____ … 2_____ …",
  "items":[{ "number":1, "prompt":"short clue for blank 1" }, …] }
- answers: { "1":"verbatim words", "2":"verbatim words" }`,

    flow_chart_completion: `
TYPE: flow_chart_completion
- group.context is a process chart. Separate steps with ↓ (vertical), → (horizontal)
  or | (parallel branches). Blanks are N_____ .
- Answers verbatim from the passage, within the word limit. NOT in passage order.
- instructions: "Complete the flow-chart below. Choose NO MORE THAN TWO WORDS from the passage for each answer."
- Shape: { "range":[1,N], "type":"<type>", "instructions":"…", "wordLimit":"…",
  "context":"… 1_____ … 2_____ …",
  "items":[{ "number":1, "prompt":"short clue for blank 1" }, …] }
- answers: { "1":"verbatim words", "2":"verbatim words" }`,

    diagram_labeling: `
TYPE: diagram_labeling
- group.context MUST contain an actual ASCII figure — boxes, arrows, a
  cross-section — with the numbered blanks N_____ placed ON the figure at the
  part they label. A bullet list of clues is NOT a diagram and is rejected.
- Answers verbatim from the passage, within the word limit.
- Only label parts the figure can physically point at. A concept that cannot be
  drawn (for example "the factor determining X") is not a diagram label.
- instructions: "Label the diagram below. Choose NO MORE THAN TWO WORDS from the passage for each answer."
- Shape: { "range":[1,N], "type":"<type>", "instructions":"…", "wordLimit":"…",
  "context":"… 1_____ … 2_____ …",
  "items":[{ "number":1, "prompt":"short clue for blank 1" }, …] }
- answers: { "1":"verbatim words", "2":"verbatim words" }`,

    short_answer: `
TYPE: short_answer
- 5–7 questions answered with words copied VERBATIM from the passage.
- The key must obey the word limit. If no correct answer fits the limit,
  rewrite the QUESTION until one does — never exceed the limit.
- "Name one …" style questions must list EVERY valid answer as an array, because
  the passage offers several and each is correct.
- Answers follow passage order.
- instructions: "Answer the questions below. Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage for each answer."
- wordLimit: "NO MORE THAN THREE WORDS AND/OR A NUMBER"`,
  };

  const layoutHint = lay
    ? `\nLAYOUT — the reading corpus currently holds ${lay.inv}. Author this one as: ${lay.thin.join(" or ")}. Do not copy the dominant shape.\n`
    : "";

  return `You are an expert IELTS item-writer. Study the passage below, then author ONE reading drill.

PASSAGE TITLE: "${passageTitle}"
DIFFICULTY: ${difficulty} (${diffNote})

${typeGuides[qType] || typeGuides["true_false_not_given"]}
${layoutHint}
UNIVERSAL IELTS RULES — these are not stylistic preferences, a drill that
breaks one is unusable:
1. Every answer must be provable from the passage ALONE. Never rely on outside
   knowledge and never invent a fact, figure or name the passage does not give.
2. Completion answers (sentence, summary, note, table, flow-chart, diagram,
   short answer) must appear VERBATIM in the passage. A paraphrased key cannot
   be produced by a candidate and is a broken question.
3. The word limit is binding on the ANSWER, not just the instruction. Count the
   words in your key. "AND/OR A NUMBER" permits one numeric token on top of the
   word budget; without that phrase, digits count as words.
4. ${ordered
      ? "Questions follow the order of information in the passage: the answer to Q1 appears before the answer to Q2, and so on."
      : "Questions need NOT follow passage order for this type — spread the answers around the passage rather than walking it top to bottom."}
5. ${LABEL_ANSWER_TYPES.has(qType)
      ? 'Every item needs an "evidence" field: ONE verbatim sentence copied from the passage that justifies the key. Omit evidence only on NOT GIVEN items. Do not abridge with "…".'
      : "No evidence field is needed for this type — the answer itself is the passage text."}
6. British spelling throughout.
7. BLANK FORMAT — every blank in group.context must be written as the digits
   immediately followed by at least five underscores, with nothing between:
   1_____   2_____   3_____
   NOT "1. _____", NOT "1 ______", NOT "(1) _____". The renderer only
   recognises the exact form, so any other spacing produces a drill with no
   answer boxes at all.
8. CONTEXT TYPES need BOTH: the filled-in group.context AND a group.items array
   with one entry per blank — { "number": 1, "prompt": "short clue" } — even
   though the blanks live in the context. A missing items array is rejected.
9. Distractors must be wrong, not merely unattractive. A candidate who reads
   carefully should be able to rule each one out from the passage.

Output ONLY valid raw JSON (no markdown fences, no explanation):
{ "group": { … }, "answers": { "1": "…", "2": "…" } }

- Every number in group.range must appear exactly once in answers.
- range[1] must equal the highest item number AND the highest blank in context.
- Do NOT add "passage", "title" or "paragraphs" fields — only "group" and "answers".

PASSAGE (${nPara} paragraphs):

${paraBlock}`;
}

// ── Structural pre-check (the full audit runs in validate-reading-drill.mjs) ──
function precheck(group, answers) {
  if (!group?.range || !Array.isArray(group.range) || group.range.length !== 2)
    throw new Error("group.range must be [start, end]");
  if (!group.type) throw new Error("group.type missing");
  if (!Array.isArray(group.items) || group.items.length === 0)
    throw new Error("group.items is empty");

  const maxItemNum = Math.max(...group.items.map((it) => it.number ?? 0));
  if (maxItemNum > 0 && group.range[1] !== maxItemNum) {
    console.log(`  ⚠ range[1] was ${group.range[1]} but max item is ${maxItemNum} — auto-correcting`);
    group.range[1] = maxItemNum;
  }
  if (group.context) {
    const ctxBlanks = [...group.context.matchAll(/(\d+)_{3,}/g)].map((m) => parseInt(m[1], 10));
    if (ctxBlanks.length > 0) {
      const maxCtx = Math.max(...ctxBlanks);
      if (group.range[1] !== maxCtx) {
        console.log(`  ⚠ range[1] was ${group.range[1]} but max context blank is ${maxCtx} — auto-correcting`);
        group.range[1] = maxCtx;
      }
    }
  }
  const [start, end] = group.range;
  for (let n = start; n <= end; n++) {
    if (!(String(n) in answers)) throw new Error(`answers missing key ${n}`);
  }
  if (["matching_headings", "matching_information", "matching_features", "matching_sentence_endings"].includes(group.type)) {
    if (!Array.isArray(group.choices) || group.choices.length === 0)
      throw new Error(`group.choices required for ${group.type}`);
  }
}

// ── Write JSON, then gate on the real validator ─────────────────────────────
/**
 * The drill lands in src/data/reading-drills as the source of truth and is then
 * put through validate-reading-drill.mjs — the same audit the corpus is held
 * to. Nothing is seeded until that passes, so a generated drill can no longer
 * reach users without meeting the standard.
 */
function writeDrill(id, doc) {
  const dir = join(process.cwd(), "src/data/reading-drills");
  const file = join(dir, `${id}.json`);
  writeFileSync(file, JSON.stringify(doc, null, 2), "utf8");
  return file;
}

function runValidator(id) {
  try {
    const out = execFileSync("node", ["scripts/cambridge/validate-reading-drill.mjs", id], {
      encoding: "utf8", maxBuffer: 4 * 1024 * 1024,
    });
    return { ok: true, out };
  } catch (e) {
    return { ok: false, out: `${e.stdout ?? ""}${e.stderr ?? ""}` };
  }
}

// ── Main ────────────────────────────────────────────────────────────────────
let generated = 0;
let attempts  = 0;
const MAX_ATTEMPTS = count * 4;

while (generated < count && attempts < MAX_ATTEMPTS) {
  attempts++;
  const topic   = topicArg || pick(TOPIC_BANK);
  const qType   = typeArg  || pick(READING_TYPES);

  console.log(`\n[${generated + 1}/${count}] topic="${topic}" type=${qType} difficulty=${difficulty}`);

  try {
    // 1) Search Wikipedia
    console.log("  ↓ searching Wikipedia …");
    const titles = await searchWikipedia(topic);
    if (!titles.length) { console.log("  ✗ no Wikipedia results, skipping"); continue; }
    const wikiTitle = titles[0];
    console.log(`  ↓ fetching "${wikiTitle}" …`);

    // 2) Fetch + clean
    const wiki = await fetchWikipediaText(wikiTitle);
    if (!wiki?.text || wiki.text.length < 400) { console.log("  ✗ article too short, skipping"); continue; }

    const lines = cleanPassage(wiki.text);
    const paragraphs = extractParagraphs(lines);
    if (paragraphs.length < MIN_PARAS) { console.log(`  ✗ only ${paragraphs.length} paragraphs extracted, skipping`); continue; }

    const wordCount = paragraphs.reduce((s, p) => s + p.text.split(" ").length, 0);
    console.log(`  ✓ ${paragraphs.length} paragraphs, ~${wordCount} words`);

    // 3) Generate with agy
    console.log("  ◔ generating questions with agy …");
    const prompt = buildPrompt(qType, difficulty, paragraphs, wiki.title);
    const raw    = agy(prompt);
    if (debug) console.log("  ── raw reply ──\n" + raw.slice(0, 1200) + "\n  ───────────────");
    const result = parseJson(raw);

    const { group, answers } = result;

    // The model is allowed to decline a type that does not suit the passage —
    // a factual text cannot carry yes/no/not given questions.
    if (result.skip) { console.log(`  ✗ model declined: ${result.skip}`); continue; }

    // 4) Structural pre-check (cheap, catches a malformed reply early)
    precheck(group, answers);
    const qCount = group.range[1] - group.range[0] + 1;
    console.log(`  ✓ ${qCount} questions (${group.type})`);

    // 5) Assemble, using the corpus id convention (rd-<type>-<slug>)
    const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32);
    const id = `rd-${ID_PREFIX[qType] || qType.slice(0, 4)}-${slug}`;
    const doc = {
      id,
      question_type: qType,
      difficulty,
      topic,
      source: `wikipedia/${wikiTitle.replace(/ /g, "_")}`,
      data: { passage: { title: wiki.title, paragraphs }, group, answers },
    };

    if (dryRun) {
      console.log(`  [dry-run] would write src/data/reading-drills/${id}.json`);
      generated++;
      continue;
    }

    // 6) Write the JSON source of truth, then gate on the full validator
    const file = writeDrill(id, doc);
    console.log(`  ✓ wrote ${file.replace(process.cwd() + "/", "")}`);

    const verdict = runValidator(id);
    if (!verdict.ok) {
      console.log("  ✗ validation FAILED — drill kept on disk for repair, not seeded:");
      console.log(verdict.out.split("\n").filter((l) => /ERROR|error\(s\)/.test(l)).map((l) => `      ${l.trim()}`).join("\n"));
      continue;
    }
    console.log("  ✓ validation clean");

    // 7) Seed only on an explicit --seed, and only after a clean pass
    if (doSeed) {
      await db.collection("drills").doc(id).set(doc);
      console.log(`  ✓ seeded → drills/${id}`);
    } else {
      console.log("  · not seeded (pass --seed to publish)");
    }

    generated++;
  } catch (e) {
    console.log(`  ✗ ${e.message?.split("\n")[0]}`);
  }
}

console.log(`\nDone. Generated ${generated}/${count} drill(s).`);
if (generated < count) console.log(`(${attempts} attempts — some topics/types failed or were skipped)`);

if (generated > 0 && !dryRun && doSeed) {
  try {
    await rebuildDrillCounts();
    console.log("✓ refreshed drills_meta/daily counts");
  } catch (err) {
    console.warn("⚠ drills_meta rebuild failed:", err?.message ?? err);
  }
}
