/**
 * Wikipedia → IELTS reading drill generator (single generator for the project).
 *
 * Fetches an open-source passage, asks the Antigravity CLI (`agy -p`) to author
 * ONE question group against the official IELTS conventions encoded in
 * buildPrompt(), writes the result as a draft to .tmp/reading-drills/<id>.json,
 * and gates publication on scripts/cambridge/validate-reading-drill.mjs — the
 * same audit the live corpus is held to. Nothing is published unless it
 * passes; publishing writes the Neon `drills` row (the only copy the product
 * reads) and removes the draft.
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
import { writeFileSync } from "node:fs";
import { rebuildDrillCounts } from "../lib/rebuild-drill-counts.mjs";
import { countPeerLayouts } from "../lib/context-layout.mjs";
import {
  deleteDraft,
  draftPath,
  ensureDraftsDir,
  neonReadingDrills,
  upsertNeonDrill,
} from "../lib/drill-corpus.mjs";
import { bustContentCache } from "../lib/bust-content-cache.mjs";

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

/**
 * Yes/No/Not Given needs an argument, and Wikipedia does not have opinions.
 *
 * The type asks whether a statement matches *the writer's claims*, so it needs
 * a passage that makes claims. Fed the ordinary bank, the model kept declining
 * — "passage is factual, not argumentative" — and it was right: neutral point
 * of view is Wikipedia policy. That is the whole reason the library has six
 * YNGN drills and twenty TFNG ones, and it reads as neglect when it is a source
 * mismatch. Controversies are the corner of Wikipedia that does carry attributed
 * argument ("proponents contend…", "critics counter…"), which is exactly the
 * register the type is testing.
 */
const ARGUMENT_TOPIC_BANK = [
  "nuclear power debate", "genetically modified food controversy",
  "four-day working week", "universal basic income debate",
  "animal testing ethics", "gig economy criticism",
  "space tourism criticism", "ecotourism criticism",
  "homework debate education", "standardised testing criticism",
  "urban congestion charging debate", "wind farm opposition",
  "screen time children debate", "zoo conservation debate",
  "open plan office criticism", "self-driving car ethics",
  "fast fashion criticism", "carbon offsetting criticism",
  "remote work debate", "museum repatriation debate",
];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

/** The bank a type should be drawn from when no --topic was given. */
function topicBankFor(qType) {
  return qType === "yes_no_not_given" ? ARGUMENT_TOPIC_BANK : TOPIC_BANK;
}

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
    .replace(/\s*\([^()]*\bsee (?:above|below)\)/gi, "") // "(see above)" points at a page the reader never sees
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
  // agy sometimes follows the object with a sentence or a second fence; read
  // to the bracket that closes the first one and ignore the rest.
  let depth = 0, inString = false, escaped = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      if (--depth === 0) return JSON.parse(t.slice(start, i + 1));
    }
  }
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

/**
 * The live reading corpus — the rows the product serves — so the layout
 * rotation below is measured against what learners actually see rather than
 * against whatever drafts happen to be on this machine.
 */
const LIVE_GROUPS = await neonReadingDrills()
  .then((rows) => rows.map((r) => r.group))
  .catch((e) => {
    console.warn(`⚠ could not read the live corpus (${e.message}); layout rotation is blind`);
    return [];
  });

/** Which shapes are currently thin in the reading corpus, so new drills rotate. */
function underusedLayouts(qType) {
  const kindByType = {
    summary_completion: "summary", note_completion: "note",
    table_completion: "table", flow_chart_completion: "flow_chart",
  };
  const kind = kindByType[qType];
  if (!kind) return null;
  try {
    const counts = countPeerLayouts(LIVE_GROUPS, kind);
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
- About one statement in four is NOT GIVEN (26-27% in the Cambridge books), and
  each is a NEAR MISS: about something the passage discusses, adding a
  comparison, cause, motive, time or quantity the passage never settles. A
  statement on a subject the passage never raises is ruled out without reading.
- instructions: "Do the following statements agree with the information given in the reading passage? Write TRUE if the statement agrees with the information, FALSE if the statement contradicts the information, NOT GIVEN if there is no information on this."
- Shape: { "range":[1,6], "type":"true_false_not_given", "instructions":"…",
  "items":[{ "number":1, "prompt":"the claim to judge", "evidence":"verbatim sentence" }] }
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
- group.choices = named entities from the passage (people, species, places, periods).
- 5–7 statements, each uniquely attributable to one entity.
- TWO legitimate shapes, and real Cambridge uses both — pick one deliberately:
  (a) OVER-SUPPLIED: more options than statements, each option used at most
      once, some options unused. 168 real groups.
  (b) REUSE: FEWER options than statements (three entities, six statements),
      so letters necessarily repeat. 107 real groups. This is not a mistake.
- If a letter repeats AND the pool is not smaller than the statement count,
  nothing in the task tells the candidate reuse is allowed, so the instructions
  MUST end with "NB You may use any letter more than once." Under shape (b) the
  arithmetic already says it and the note is optional.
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
- FOUR options, A–D, exactly one correct. Academic Reading MC is A–D in 91% of
  real Cambridge papers (545 of 598 questions); three options is the LISTENING
  convention, not this one. Use A–C only if the passage genuinely supports no
  fourth plausible reading.
- Distractors must be plausible and drawn from the passage's own subject matter.
- LENGTH must not give the key away: at least one wrong option is as long as the
  correct one, or longer. 41% of this corpus's keys were the uniquely longest
  option (chance is 25%), because the right answer gets its careful
  qualification and the wrong ones get dashed off; validate-reading-drill now
  fails a draft where that holds for most questions.
  NEVER build a distractor around "only", "exclusively", "solely", "always",
  "never", "all of" or "none of" — an absolute word is ruled out by a candidate
  who has learned that trick rather than by one who read the passage. Real
  Cambridge puts an absolute in 1.9% of options; a generated batch measured
  5.3%, so assume you are over-reaching for them and cut every one you can.
- Answers follow passage order. Vary the correct letter across questions.
- Each item carries "evidence" = the verbatim sentence proving the key.
- options is a LIST of objects, never a map keyed by letter:
    "options":[{"label":"A","text":"…"},{"label":"B","text":"…"},
               {"label":"C","text":"…"},{"label":"D","text":"…"}]
  A map — {"A":"…","B":"…"} — is the shape this spec used to invite by naming
  the field and not the shape, and 209 questions across 52 drills shipped that
  way. The renderer asks options for its .length, which a map does not have, so
  every one of them drew no choices at all and could not be answered. Write the
  list.
- instructions: "Choose the correct letter, A, B, C or D."`,

    multiple_choice_multi: `
TYPE: multiple_choice_multi
- This is ONE question worth two marks, NOT two questions. It occupies TWO
  consecutive question numbers, and both numbers carry the SAME answer array.
  242 of the 245 multi-select groups in real Cambridge papers are shaped this way.
- ONE option pool of five, A–E, shared by the whole group. Put it on
  group.choices AND on every item's options — identical in both. Never give
  item 2 a different option list from item 1: the renderer shows the first
  item's options and mirrors one answer across the range, so a second pool
  would draw no options at all and its key could never be entered. Nine drills
  shipped that way and 21 questions were unanswerable on screen.
- EXACTLY TWO of the five are correct.
- The two correct options must not be the two longest.
- Vary which pair is correct — never make "B and C" the answer every time.
- "evidence" is an ARRAY: one verbatim sentence per correct option.
- instructions: "Choose TWO letters, A–E."
- Shape: { "range":[1,2], "type":"multiple_choice_multi", "instructions":"Choose TWO letters, A–E.",
  "choices":[{"label":"A","text":"…"}, … five of them],
  "items":[{ "number":1, "prompt":"the question", "options":[…the same five…], "evidence":["…","…"] },
           { "number":2, "prompt":"the same question", "options":[…the same five…], "evidence":["…","…"] }] }
- answers: { "1": ["A","C"], "2": ["A","C"] }   ← the same array under both numbers
- If you have more than one multi-select question to ask, author a SEPARATE
  drill for each. One drill is one question group.`,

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
      ? "ORDER — questions follow the order of information in the passage: the answer to Q1 appears " +
        "before the answer to Q2, and so on. This is what lets a candidate read forward once instead of " +
        "re-scanning for every item. Official: \"the questions are in the same order as the information in the text\"."
      : "ORDER — the answers to this type do NOT run in passage order. Scramble them: the candidate should " +
        "have to locate each one rather than walk the text top to bottom. Official: \"the answers may not come " +
        "in the same order as in the text; however, they will usually come from one part of the text\" " +
        "(ielts.org). The second half of that is already satisfied here and needs no extra effort from you: a " +
        "real Academic Reading passage runs ~5,200 characters and a real completion task draws from a 1,583-" +
        "character span at the median, which is the whole length of this drill passage. Do not contort the task " +
        "to squeeze into two paragraphs of an already-short passage — just make sure consecutive answers are " +
        "not simply consecutive sentences."}
5. ${LABEL_ANSWER_TYPES.has(qType)
      ? 'Every item object uses exactly the keys "number", "prompt" and "evidence" — ' +
        'never rename "prompt". ' +
        '"evidence" is ONE verbatim sentence copied from the passage. ' +
        'For TRUE/FALSE/YES/NO it is the sentence that proves the key. ' +
        'For NOT GIVEN there is nothing to prove, so quote the NEAR MISS instead: ' +
        'the sentence the item comes closest to, which still never asserts it — ' +
        'the passage names the topic, the claim is absent. That is what the reader ' +
        'is shown when they ask why, and without it they are shown nothing at all. ' +
        'Do not abridge with "…".'
      : "No evidence field is needed for this type — the answer itself is the passage text."}
6. British spelling throughout.
6a. CONTRACTIONS ARE NEVER TESTED. "Contracted words such as 'they're' will not
   be tested" (ielts.org) — a candidate cannot know whether to write the long or
   short form, so no key may contain one. Possessives are a different thing and
   ARE tested: "children's books" and "a month's rent" are real Cambridge keys.
6b. A hyphenated word counts as ONE word against the limit ("check-in" is one),
   and so does a number written in digits when the limit says "AND/OR A NUMBER".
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
 * The drill lands in `.tmp/reading-drills/` as a draft and is then put
 * through validate-reading-drill.mjs — the same audit the live corpus is held
 * to. Nothing is published until that passes, so a generated drill can no
 * longer reach users without meeting the standard. A draft is scratch: the
 * published row in Neon is the only copy that counts.
 */
function writeDrill(id, doc) {
  ensureDraftsDir();
  const file = draftPath(id);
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
  const qType   = typeArg  || pick(READING_TYPES);
  const topic   = topicArg || pick(topicBankFor(qType));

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
      console.log(`  [dry-run] would write .tmp/reading-drills/${id}.json`);
      generated++;
      continue;
    }

    // 6) Write the draft, then gate on the full validator
    const file = writeDrill(id, doc);
    console.log(`  ✓ wrote ${file.replace(process.cwd() + "/", "")}`);

    const verdict = runValidator(id);
    if (!verdict.ok) {
      console.log("  ✗ validation FAILED — draft kept for repair, not published:");
      console.log(verdict.out.split("\n").filter((l) => /ERROR|error\(s\)/.test(l)).map((l) => `      ${l.trim()}`).join("\n"));
      continue;
    }
    console.log("  ✓ validation clean");

    // 7) Publish only on an explicit --seed, and only after a clean pass. A
    //    fresh id that collides with a live row is a topic already covered —
    //    the guard is the same one seed-reading-drill applies.
    if (doSeed) {
      const { written } = await upsertNeonDrill(doc, { overwrite: false });
      if (written) {
        deleteDraft(id);
        console.log(`  ✓ published → drills/${id}`);
      } else {
        console.log(`  ✗ drills/${id} is already published — draft kept; seed-reading-drill --overwrite to replace`);
      }
    } else {
      console.log("  · draft only (pass --seed to publish, or cambridge:seed-reading later)");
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
  await bustContentCache();
}
