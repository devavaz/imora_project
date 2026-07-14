#!/usr/bin/env node
/**
 * Cambridge structure helper — **agent-native, no Gemini / no API keys**.
 *
 * Structuring is done by the coding agent (Grok / Claude / Cursor / …) with that
 * agent’s own session token. This script never calls `gemini`, never reads
 * GEMINI_API_KEY / GOOGLE_API_KEY, and never hits an external LLM API.
 *
 * Modes:
 *
 *   1) Prep (default) — write an agent brief + OCR path checklist:
 *        node scripts/cambridge/structure-from-ocr.mjs \
 *          --book=cambridge-9 --test=1 --ocr=~/ocr-work/c9-t1/all.txt \
 *          [--section=reading|listening|both]
 *
 *   2) Merge — apply agent-written structured JSON into test-N.json:
 *        node scripts/cambridge/structure-from-ocr.mjs \
 *          --book=cambridge-9 --test=1 --ocr=~/ocr-work/c9-t1/all.txt \
 *          --merge=/tmp/structured-t1.json [--section=reading] [--force-reading]
 *
 * For passage bodies without the agent, use:
 *   npm run cambridge:patch-reading -- --book=… --test=N --ocr=…
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");

function arg(k, d) {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
}

const bookId = arg("book");
const testN = parseInt(arg("test", "0"), 10);
const ocrPath = (arg("ocr") || "").replace(/^~/, homedir());
const section = arg("section", "both"); // reading | listening | both
const mergePath = (arg("merge") || "").replace(/^~/, homedir());
const forceReading =
  process.argv.includes("--force-reading") || arg("force-reading") === "true";
const MIN_PASSAGE_CHARS = 1200;
const PLACEHOLDER_RE =
  /passage text (is )?(being |pending|not yet)|full academic passage text is being extracted|open the book pdf|use answer key for practice|scanned pages\)|digital extract is completed|text pending full extraction|TODO\s*extract|\[passage\]|placeholder passage/i;

function passageChars(p) {
  return (p?.paragraphs || []).reduce(
    (s, x) => s + ((typeof x === "string" ? x : x?.text) || "").length,
    0,
  );
}

function isPlaceholderPassage(p) {
  const text = (p?.paragraphs || [])
    .map((x) => (typeof x === "string" ? x : x?.text) || "")
    .join("\n");
  return PLACEHOLDER_RE.test(text) || passageChars(p) < MIN_PASSAGE_CHARS;
}

// Hard ban: never invoke Gemini CLI or structure via Gemini API keys
if (process.argv.includes("--gemini") || process.argv.includes("--use-gemini")) {
  console.error(`
✗ --gemini is disabled. cambridge-import is agent-native.

  Structure with the coding agent’s own session/model token.
  Never use GEMINI_API_KEY / gemini CLI for this pipeline.

  Workflow:
    1. node scripts/cambridge/structure-from-ocr.mjs --book=… --test=N --ocr=…   # prep brief
    2. Agent reads OCR + brief, writes structured JSON (own model)
    3. node scripts/cambridge/structure-from-ocr.mjs --book=… --test=N --ocr=… \\
         --merge=/path/to/agent-output.json
    4. npm run cambridge:validate -- --book=…
`);
  process.exit(1);
}
// Ignore keys if present — this script never reads them
for (const k of ["GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY"]) {
  if (process.env[k]) {
    console.warn(
      `· note: ${k} is set in the environment but will NOT be used (agent-native structure only)`,
    );
  }
}

if (!bookId || !testN || !ocrPath) {
  console.error(`Need --book= --test= --ocr=

Agent-native structure (no Gemini):
  node scripts/cambridge/structure-from-ocr.mjs --book=X --test=1 --ocr=/path/all.txt
  # agent structures using this chat's model, then:
  node scripts/cambridge/structure-from-ocr.mjs --book=X --test=1 --ocr=/path/all.txt \\
    --merge=/tmp/structured.json
`);
  process.exit(1);
}

const jsonPath = join(ROOT, "src/data/cambridge/books", bookId, `test-${testN}.json`);
if (!existsSync(jsonPath)) {
  console.error("Missing", jsonPath);
  process.exit(1);
}
if (!existsSync(ocrPath)) {
  console.error("Missing OCR", ocrPath);
  process.exit(1);
}

const existing = JSON.parse(readFileSync(jsonPath, "utf8"));
const ocrFull = readFileSync(ocrPath, "utf8");
const answers = existing.answerKey || { reading: {}, listening: {} };

const schemaHint = `
Shape (merge file must match; omit answerKey — kept from existing JSON):
{
  "reading": [ /* exactly 3 passages */ {
    "number": 1,
    "title": "string",
    "paragraphs": [ { "label": "A", "text": "..." } ],
    "questionRange": [1, 13],
    "groups": [ {
      "range": [1, 5],
      "type": "true_false_not_given|yes_no_not_given|matching_headings|matching_information|matching_features|matching_sentence_endings|multiple_choice|multiple_choice_multi|sentence_completion|summary_completion|note_completion|table_completion|flow_chart_completion|diagram_labeling|short_answer|map_labeling",
      "instructions": "verbatim from paper",
      "context": "skeleton with N_____ blanks when completion",
      "choices": [ {"label":"i","text":"..."} ],
      "items": [ {"number":1,"prompt":"full stem","options":[{"label":"A","text":"..."}]} ]
    } ]
  } ],
  "listening": [ /* exactly 4 sections when section includes listening */ ],
  "writing": [ /* 2 tasks when section=both */ ],
  "speaking": [ /* 3 parts when section=both */ ]
}

Rules:
- VERBATIM from OCR (light OCR typo fixes only). Never invent answers.
- Reading: 3 passages, ≥~1200 chars body each, continuous prose (no dual-column | noise).
- Every Q 1–40 in exactly one group; items[] not questions[].
- Matching: shared group.choices; MCQ: item.options A–D.
- Completion: labeled context with N_____ blanks (not bare 1_____ lines).
- No "Question N" / "note N" / "Option A" stubs.
`;

function parseJson(raw) {
  let t = String(raw).trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const s = t.indexOf("{");
  if (s === -1) throw new Error("No JSON object in model output");
  t = t.slice(s);
  try {
    return JSON.parse(t);
  } catch {
    const e = t.lastIndexOf("}");
    return JSON.parse(t.slice(0, e + 1));
  }
}

function mergeStructured(structured) {
  if (section === "both" || section === "reading") {
    if (!Array.isArray(structured.reading) || structured.reading.length !== 3) {
      console.error(
        `✗ Merge JSON has ${structured.reading?.length ?? 0} reading passage(s); need exactly 3.`,
      );
      if (section === "reading") process.exit(2);
    }
  }
  if (
    (section === "both" || section === "reading") &&
    Array.isArray(structured.reading) &&
    structured.reading.length === 3
  ) {
    for (let i = 0; i < 3; i++) {
      const neu = structured.reading[i];
      const old = existing.reading?.[i];
      const neuChars = passageChars(neu);
      const oldChars = passageChars(old);
      const oldIsStub = !old || isPlaceholderPassage(old);
      const neuIsStub = isPlaceholderPassage(neu);

      if (!forceReading && neuChars < 800 && oldChars > neuChars * 2 && !oldIsStub) {
        console.warn(`  P${i + 1}: keeping old paragraphs (${oldChars} > ${neuChars})`);
        neu.paragraphs = old.paragraphs;
        if (old.title && (!neu.title || neu.title.length < 5)) neu.title = old.title;
      } else if (neuIsStub && !oldIsStub) {
        console.warn(
          `  P${i + 1}: merge output too thin (${neuChars}); keeping prior real passage (${oldChars})`,
        );
        neu.paragraphs = old.paragraphs;
        if (old.title) neu.title = old.title;
        if (old.groups?.length && (!neu.groups || neu.groups.length === 0)) neu.groups = old.groups;
      } else if (neuIsStub) {
        console.error(
          `  P${i + 1}: ERROR thin/placeholder paragraphs (${neuChars} chars).`,
        );
      } else {
        console.log(
          `  P${i + 1}: ${neuChars} chars, ${(neu.paragraphs || []).length} para(s), title=${(neu.title || "").slice(0, 40)}`,
        );
      }
      neu.number = i + 1;
    }
    existing.reading = structured.reading;
    const total = structured.reading.reduce((s, p) => s + passageChars(p), 0);
    const bad = structured.reading.filter(isPlaceholderPassage).length;
    console.log(`  merged reading (total ${total} chars, ${bad} incomplete passage(s))`);
    if (bad > 0) {
      writeFileSync(jsonPath, JSON.stringify(existing, null, 2) + "\n");
      console.error(
        `✗ Reading still incomplete for ${bookId} test-${testN} — do not seed.`,
      );
      process.exit(2);
    }
  }

  if (
    (section === "both" || section === "listening") &&
    Array.isArray(structured.listening) &&
    structured.listening.length === 4
  ) {
    for (let i = 0; i < 4; i++) {
      const neu = structured.listening[i];
      const old = existing.listening?.[i] || {};
      neu.number = i + 1;
      neu.audioUrl =
        old.audioUrl || `/cambridge/${bookId}/test-${testN}/listening-section-${i + 1}.mp3`;
      if (!neu.transcript && old.transcript) neu.transcript = old.transcript;
      if (!neu.transcript) neu.transcript = "";
      if (old.imageUrl) neu.imageUrl = old.imageUrl;
    }
    existing.listening = structured.listening;
    console.log("  merged listening");
  }

  if (section === "both" && Array.isArray(structured.writing) && structured.writing.length >= 1) {
    for (let i = 0; i < Math.min(2, structured.writing.length); i++) {
      const neu = structured.writing[i];
      const old = existing.writing?.[i] || {};
      neu.number = i + 1;
      if (i === 0) {
        neu.imageUrl = old.imageUrl || `/cambridge/${bookId}/test-${testN}/writing-task-1.png`;
        neu.recommendedTime = neu.recommendedTime || "20 minutes";
        neu.wordCount = neu.wordCount || "at least 150 words";
      } else {
        neu.recommendedTime = neu.recommendedTime || "40 minutes";
        neu.wordCount = neu.wordCount || "at least 250 words";
      }
    }
    existing.writing = structured.writing.slice(0, 2);
    console.log("  merged writing");
  }

  if (section === "both" && Array.isArray(structured.speaking) && structured.speaking.length >= 1) {
    existing.speaking = structured.speaking.slice(0, 3).map((s, i) => ({
      number: i + 1,
      topic: s.topic || `Part ${i + 1}`,
      cueCard: s.cueCard,
      questions: s.questions || [],
    }));
    console.log("  merged speaking");
  }

  existing.answerKey = answers;
  existing.bookId = bookId;
  existing.testNumber = testN;
  if (existing.listening) {
    existing.listening.forEach((s, i) => {
      s.audioUrl = `/cambridge/${bookId}/test-${testN}/listening-section-${i + 1}.mp3`;
    });
  }

  writeFileSync(jsonPath, JSON.stringify(existing, null, 2) + "\n");
  console.log(`✓ Wrote ${jsonPath}`);
}

// ─── merge mode (agent already produced JSON) ───────────────────────────────
if (mergePath) {
  if (!existsSync(mergePath)) {
    console.error("Missing --merge file", mergePath);
    process.exit(1);
  }
  console.log(
    `Merging agent structure → ${bookId} test-${testN} (${section}) from ${mergePath}`,
  );
  let structured;
  try {
    structured = parseJson(readFileSync(mergePath, "utf8"));
  } catch (e) {
    console.error("JSON parse failed:", e.message);
    process.exit(1);
  }
  mergeStructured(structured);
  process.exit(0);
}

// ─── prep mode (default): brief for the agent — no LLM call ─────────────────
const outDir = join(homedir(), "ocr-work", "agent-structure", bookId);
mkdirSync(outDir, { recursive: true });
const briefPath = join(outDir, `test-${testN}-${section}-brief.md`);
const ocrCopyHint = ocrPath;

const focus =
  section === "reading"
    ? "Focus on READING only (3 passages + all question groups 1–40)."
    : section === "listening"
      ? "Focus on LISTENING only (4 sections + questions 1–40)."
      : "Extract READING, LISTENING, WRITING, and SPEAKING fully.";

const brief = `# Agent structure brief — ${bookId} test-${testN}

**Auth model:** use **this coding agent’s own session/model token**.
Do **not** call Gemini CLI, do **not** use GEMINI_API_KEY / GOOGLE_API_KEY.

## Task
${focus}

Target file: \`src/data/cambridge/books/${bookId}/test-${testN}.json\`
OCR source: \`${ocrCopyHint}\` (${ocrFull.length} chars)

## Steps for the agent
1. Read schema: \`src/data/cambridge/types.ts\` and skill \`.grok/skills/cambridge-import/SKILL.md\`
2. Read OCR at the path above (full file; if huge, process passage-by-passage)
3. Write structured content into the target JSON (or write a merge file then run --merge)
4. Preserve existing \`answerKey\`, \`audioUrl\`, bookId, testNumber
5. Run:
   \`\`\`bash
   npm run cambridge:normalize -- --book=${bookId} --test=${testN} --write
   npm run cambridge:validate -- --book=${bookId} --test=${testN}
   \`\`\`

## Optional merge workflow
Write JSON to e.g. \`${outDir}/test-${testN}-merge.json\`, then:

\`\`\`bash
node scripts/cambridge/structure-from-ocr.mjs \\
  --book=${bookId} --test=${testN} --ocr=${ocrCopyHint} \\
  --section=${section} --merge=${outDir}/test-${testN}-merge.json --force-reading
\`\`\`

## Passage body shortcut (deterministic, no LLM)
\`\`\`bash
npm run cambridge:patch-reading -- --book=${bookId} --test=${testN} --ocr=${ocrCopyHint}
\`\`\`

## Schema
${schemaHint}

## Answer numbers (validate ranges only — do not invent missing answers)
READING keys: ${Object.keys(answers.reading || {}).length}/40
LISTENING keys: ${Object.keys(answers.listening || {}).length}/40
`;

writeFileSync(briefPath, brief);
console.log(`
✓ Agent-native structure prep (no Gemini, no API keys)

  Book/test:  ${bookId} / test-${testN}
  Section:    ${section}
  OCR:        ${ocrPath} (${ocrFull.length} chars)
  Brief:      ${briefPath}
  Target:     ${jsonPath}

  Structure with **this agent’s own model token**:
    1. Read OCR + brief
    2. Edit ${jsonPath.replace(ROOT + "/", "")}
       (or write merge JSON and pass --merge=…)
    3. npm run cambridge:validate -- --book=${bookId} --test=${testN}

  Deterministic body-only helper (no LLM):
    npm run cambridge:patch-reading -- --book=${bookId} --test=${testN} --ocr=${ocrPath}
`);
process.exit(0);
