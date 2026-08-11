/**
 * Wikipedia → IELTS reading drill generator (Gemini CLI).
 *
 * Fetches a Wikipedia article, trims to IELTS passage length, uses the `gemini` CLI
 * to author ONE question group, then seeds the drill to Firestore `drills`.
 *
 *   node scripts/cambridge/gen-reading-drill-gemini.mjs
 *   node scripts/cambridge/gen-reading-drill-gemini.mjs --topic="coral reefs"
 *   node scripts/cambridge/gen-reading-drill-gemini.mjs --type=matching_headings
 *   node scripts/cambridge/gen-reading-drill-gemini.mjs --difficulty=medium --count=3
 *   node scripts/cambridge/gen-reading-drill-gemini.mjs --dry-run
 */

import { execFileSync } from "node:child_process";
import { db } from "../lib/fb.mjs";
import { rebuildDrillCounts } from "../lib/rebuild-drill-counts.mjs";

// ── CLI args ────────────────────────────────────────────────────────────────
const arg  = (k, d) => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const flag = k => process.argv.includes(`--${k}`);

const topicArg     = arg("topic", "");
const typeArg      = arg("type", "");
const difficulty   = arg("difficulty", "easy");
const count        = parseInt(arg("count", "1"), 10);
const dryRun       = flag("dry-run");

// ── Type + topic banks ──────────────────────────────────────────────────────
const READING_TYPES = [
  "true_false_not_given",
  "yes_no_not_given",
  "matching_headings",
  "matching_information",
  "matching_features",
  "multiple_choice",
  "sentence_completion",
  "summary_completion",
  "short_answer",
  "matching_sentence_endings",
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

// Extract 8–12 meaty paragraphs (~700–950 words), skipping intro boilerplate
function extractParagraphs(lines) {
  const paras = [];
  let wordCount = 0;

  for (const line of lines) {
    if (line === "§BREAK§") { continue; }
    // Skip very short lines (navigation, lists, single sentences)
    if (line.length < 90) continue;
    // Skip lines that look like table rows or coords
    if (/^\d|^[A-Z][a-z]{0,3}\./.test(line) && line.split(" ").length < 8) continue;

    const words = line.split(" ").length;
    if (wordCount + words > 960) break;
    paras.push(line);
    wordCount += words;
    if (paras.length >= 12) break;
  }

  // Need at least 6 paragraphs; if we're short, relax the length filter
  if (paras.length < 6) {
    for (const line of lines) {
      if (line === "§BREAK§" || paras.includes(line)) continue;
      if (line.length < 50) continue;
      paras.push(line);
      if (paras.length >= 8) break;
    }
  }

  return paras.slice(0, 12).map((text, i) => ({ label: String.fromCharCode(65 + i), text }));
}

// ── gemini call ──────────────────────────────────────────────────────────────
function gemini(prompt) {
  return execFileSync("gemini", ["-y", "--skip-trust", "-p", prompt], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    timeout: 5 * 60 * 1000,
  });
}

function parseJson(raw) {
  const t = raw.trim().replace(/^```(json)?/i, "").replace(/```$/i, "").trim();
  const s = t.indexOf("["), o = t.indexOf("{");
  const start = s === -1 ? o : o === -1 ? s : Math.min(s, o);
  if (start === -1) throw new Error("No JSON object found in Gemini response");
  return JSON.parse(t.slice(start));
}

// ── Prompt builder ──────────────────────────────────────────────────────────
function buildPrompt(qType, difficulty, paragraphs, passageTitle) {
  const paraBlock = paragraphs.map(p => `Paragraph ${p.label}: ${p.text}`).join("\n\n");
  const labels = paragraphs.map(p => p.label).join(", ");
  const diffNote = difficulty === "easy"
    ? "Make it straightforward — answers are clearly stated in the passage, not buried."
    : difficulty === "hard"
    ? "Make it challenging — answers require inference or close reading."
    : "Moderate difficulty — some answers are paraphrased, not verbatim.";

  const typeGuides = {
    true_false_not_given: `
TYPE: true_false_not_given
- Write 6–8 statements about the passage content.
- Each answer is exactly "TRUE", "FALSE", or "NOT GIVEN".
- NOT GIVEN = the passage neither confirms nor denies the statement.
- Include at least 2 of each answer type across the set.
- JSON shape:
  "group": {
    "range": [1, 6],
    "type": "true_false_not_given",
    "instructions": "Do the following statements agree with the information given in the reading passage? Write TRUE if the statement agrees with the information, FALSE if the statement contradicts the information, NOT GIVEN if there is no information on this.",
    "items": [ { "number": 1, "prompt": "statement about the passage" } ]
  },
  "answers": { "1": "TRUE", "2": "FALSE", "3": "NOT GIVEN" }`,

    yes_no_not_given: `
TYPE: yes_no_not_given
- Write 6–8 statements about opinions or claims in the passage.
- Each answer is exactly "YES", "NO", or "NOT GIVEN".
- JSON shape: same as true_false_not_given but type = "yes_no_not_given" and answers are YES/NO/NOT GIVEN.`,

    matching_headings: `
TYPE: matching_headings
- Write 8–10 short paragraph headings (Roman numerals i–x).
- Each heading is 4–8 words summarising ONE paragraph's main idea.
- Assign headings to ${Math.min(paragraphs.length, 7)} paragraphs (leave 2–3 as distractors not used).
- items prompt = "Paragraph A", "Paragraph B" etc.
- Answers are Roman numerals: "1": "iii".
- JSON shape:
  "group": {
    "range": [1, ${Math.min(paragraphs.length, 7)}],
    "type": "matching_headings",
    "instructions": "The reading passage has ${paragraphs.length} paragraphs labelled ${labels}. Choose the correct heading for paragraphs [X]–[Y] from the list of headings below.",
    "choices": [ { "label": "i", "text": "Heading text" }, ... ],
    "items": [ { "number": 1, "prompt": "Paragraph A" }, ... ]
  },
  "answers": { "1": "v", "2": "ii" }`,

    matching_information: `
TYPE: matching_information
- Write 5–7 statements that each describe information found in a specific paragraph.
- group.choices = paragraph labels as Choice objects: { "label": "A", "text": "Paragraph A" }.
- items are the statements to be matched.
- Answers are paragraph labels: "1": "C".
- Some paragraphs may be used more than once; some may not be used.
- JSON shape:
  "group": {
    "range": [1, 6],
    "type": "matching_information",
    "instructions": "The reading passage has ${paragraphs.length} paragraphs labelled ${labels}. Which paragraph contains the following information?",
    "choices": [ { "label": "A", "text": "Paragraph A" }, ... ],
    "items": [ { "number": 1, "prompt": "specific detail from the passage" }, ... ]
  },
  "answers": { "1": "B", "2": "E" }`,

    matching_features: `
TYPE: matching_features
- Write a list of 4–6 named entities/categories as group.choices (e.g. scientists, time periods, places, species).
- Write 5–7 items matching descriptions to those entities.
- Each choice may be used more than once; some may not be used.
- JSON shape:
  "group": {
    "range": [1, 6],
    "type": "matching_features",
    "instructions": "Match each statement with the correct [entity type] listed below.",
    "choices": [ { "label": "A", "text": "entity name" }, ... ],
    "items": [ { "number": 1, "prompt": "description that matches one entity" }, ... ]
  },
  "answers": { "1": "C", "2": "A" }`,

    multiple_choice: `
TYPE: multiple_choice
- Write 4–5 questions, each with options A, B, C (and optionally D).
- Each item has its own options on item.options — NOT on group.choices.
- Correct answer is one letter: "A", "B", "C", or "D".
- JSON shape:
  "group": {
    "range": [1, 4],
    "type": "multiple_choice",
    "instructions": "Choose the correct letter, A, B or C.",
    "items": [
      { "number": 1, "prompt": "question", "options": [ { "label": "A", "text": "..." }, { "label": "B", "text": "..." }, { "label": "C", "text": "..." } ] }
    ]
  },
  "answers": { "1": "B", "2": "A" }`,

    sentence_completion: `
TYPE: sentence_completion
- Write 5–7 sentences where a blank completes a fact from the passage.
- The blank goes INSIDE the item prompt as "_____".
- Apply a word limit; answers must be verbatim words from the passage.
- JSON shape:
  "group": {
    "range": [1, 6],
    "type": "sentence_completion",
    "instructions": "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
    "wordLimit": "NO MORE THAN TWO WORDS",
    "items": [ { "number": 1, "prompt": "The main cause of X is _____." }, ... ]
  },
  "answers": { "1": "exact words", "2": "exact words" }`,

    summary_completion: `
TYPE: summary_completion
- Write a 80–120 word summary of part of the passage with 5–7 numbered blanks.
- Blanks appear in the context field as N_____ (e.g. "1_____", "2_____").
- Answers are verbatim words from the passage, following the word limit.
- JSON shape:
  "group": {
    "range": [1, 6],
    "type": "summary_completion",
    "instructions": "Complete the summary below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
    "wordLimit": "NO MORE THAN TWO WORDS",
    "context": "Summary paragraph with 1_____ and 2_____ blanks inline...",
    "items": [ { "number": 1, "prompt": "blank 1 in context" }, ... ]
  },
  "answers": { "1": "exact word", "2": "exact words" }`,

    short_answer: `
TYPE: short_answer
- Write 5–7 questions answered with words taken verbatim from the passage.
- Apply a strict word limit.
- JSON shape:
  "group": {
    "range": [1, 6],
    "type": "short_answer",
    "instructions": "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
    "wordLimit": "NO MORE THAN THREE WORDS",
    "items": [ { "number": 1, "prompt": "question?" }, ... ]
  },
  "answers": { "1": "exact words from passage" }`,

    matching_sentence_endings: `
TYPE: matching_sentence_endings
- Write 5–7 sentence-beginning halves as items.
- Write 7–9 sentence-ending options in group.choices (2 are distractors).
- Answers are Choice labels (A, B, C...) matching each beginning.
- JSON shape:
  "group": {
    "range": [1, 6],
    "type": "matching_sentence_endings",
    "instructions": "Complete each sentence with the correct ending from the box below.",
    "choices": [ { "label": "A", "text": "...ending..." }, ... ],
    "items": [ { "number": 1, "prompt": "sentence beginning..." }, ... ]
  },
  "answers": { "1": "D", "2": "A" }`,
  };

  return `You are an expert IELTS item-writer. Study the passage below, then author ONE reading drill.

PASSAGE TITLE: "${passageTitle}"
DIFFICULTY: ${difficulty} (${diffNote})

${typeGuides[qType] || typeGuides["true_false_not_given"]}

Output ONLY valid raw JSON (no markdown fences, no explanation) with this exact top-level shape:
{
  "group": { ... },
  "answers": { "1": "...", "2": "..." }
}

Rules:
- Every number in group.range must appear exactly once in answers.
- Answers must be correct based solely on the passage text.
- British spelling throughout.
- Do NOT add "passage", "title", or "paragraphs" fields — only "group" and "answers".

PASSAGE (${paragraphs.length} paragraphs):

${paraBlock}`;
}

// ── Validate output ─────────────────────────────────────────────────────────
function validate(group, answers) {
  if (!group?.range || !Array.isArray(group.range) || group.range.length !== 2)
    throw new Error("group.range must be [start, end]");
  if (!group.type) throw new Error("group.type missing");
  if (!Array.isArray(group.items) || group.items.length === 0)
    throw new Error("group.items is empty");

  // Auto-fix: range[1] must equal the actual last item number.
  const maxItemNum = Math.max(...group.items.map(it => it.number ?? 0));
  if (maxItemNum > 0 && group.range[1] !== maxItemNum) {
    console.log(`  ⚠ range[1] was ${group.range[1]} but max item is ${maxItemNum} — auto-correcting`);
    group.range[1] = maxItemNum;
  }
  // Auto-fix: range[1] must match highest blank in context (table/summary/note etc.)
  if (group.context) {
    const ctxBlanks = [...group.context.matchAll(/(\d+)_{3,}/g)].map(m => parseInt(m[1], 10));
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
  // Types that require choices
  if (["matching_headings","matching_information","matching_features","matching_sentence_endings"].includes(group.type)) {
    if (!Array.isArray(group.choices) || group.choices.length === 0)
      throw new Error(`group.choices required for ${group.type}`);
  }
}

// ── Seed to Firestore ───────────────────────────────────────────────────────
async function seed(id, qType, topic, source, difficulty, passage, group, answers) {
  const doc = {
    id,
    question_type: qType,
    difficulty,
    topic,
    source,
    data: { passage, group, answers },
  };
  if (dryRun) {
    console.log("  [dry-run] would write to Firestore:");
    console.log(JSON.stringify(doc, null, 2).slice(0, 600) + "\n  ...");
    return;
  }
  await db.collection("drills").doc(id).set(doc);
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
    if (paragraphs.length < 5) { console.log(`  ✗ only ${paragraphs.length} paragraphs extracted, skipping`); continue; }

    const wordCount = paragraphs.reduce((s, p) => s + p.text.split(" ").length, 0);
    console.log(`  ✓ ${paragraphs.length} paragraphs, ~${wordCount} words`);

    // 3) Generate with gemini
    console.log("  ◔ generating questions with gemini …");
    const prompt = buildPrompt(qType, difficulty, paragraphs, wiki.title);
    const raw    = gemini(prompt);
    const result = parseJson(raw);

    const { group, answers } = result;

    // 4) Validate
    validate(group, answers);
    const qCount = group.range[1] - group.range[0] + 1;
    console.log(`  ✓ ${qCount} questions (${group.type})`);

    // 5) Build passage object
    const passage = {
      title: wiki.title,
      paragraphs,
    };

    // 6) Stable timestamp-prefixed id
    const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32);
    const id   = `${Date.now()}-${qType.slice(0, 8)}-${slug}`;
    const source = `wikipedia/${wikiTitle.replace(/ /g, "_")}`;

    // 7) Seed
    await seed(id, qType, topic, source, difficulty, passage, group, answers);
    console.log(`  ${dryRun ? "[dry]" : "✓"} seeded → drills/${id}`);

    generated++;
  } catch (e) {
    console.log(`  ✗ ${e.message?.split("\n")[0]}`);
  }
}

console.log(`\nDone. Generated ${generated}/${count} drill(s).`);
if (generated < count) console.log(`(${attempts} attempts — some topics/types failed or were skipped)`);

if (generated > 0 && !dryRun) {
  try {
    await rebuildDrillCounts();
    console.log("✓ refreshed drills_meta/daily counts");
  } catch (err) {
    console.warn("⚠ drills_meta rebuild failed:", err?.message ?? err);
  }
}
