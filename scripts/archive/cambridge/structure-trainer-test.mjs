#!/usr/bin/env node
/**
 * Structure IELTS Trainer OCR into a full CambridgeTest JSON from scratch.
 *
 *   node scripts/cambridge/structure-trainer-test.mjs --test=3
 *   node scripts/cambridge/structure-trainer-test.mjs --test=3 --section=answers
 *
 * Expects:
 *   ~/ocr-work/trainer-t{N}/all.txt
 *   ~/ocr-work/trainer-ak-split/test-{N}-key.txt
 *   ~/ocr-work/trainer-ak-split/test-{N}-transcript.txt  (optional)
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";

function arg(k, d) {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
}

const bookId = "real-ielts-trainer";
const testN = parseInt(arg("test", "0"), 10);
const section = arg("section", "all"); // all | answers | reading | listening | writing-speaking
const ROOT = process.cwd();

if (!testN || testN < 1 || testN > 6) {
  console.error("Need --test=1..6");
  process.exit(1);
}

const ocrPath = join(homedir(), "ocr-work", `trainer-t${testN}`, "all.txt");
const readOcrPath = join(homedir(), "ocr-work", `trainer-t${testN}-read`, "all.txt");
const keyPath = join(homedir(), "ocr-work", "trainer-ak-split", `test-${testN}-key.txt`);
const trPath = join(homedir(), "ocr-work", "trainer-ak-split", `test-${testN}-transcript.txt`);
const outDir = join(ROOT, "src/data/cambridge/books", bookId);
const outPath = join(outDir, `test-${testN}.json`);
mkdirSync(outDir, { recursive: true });

function gemini(_prompt) {
  console.error(`
✗ structure-trainer-test.mjs no longer calls Gemini CLI.

  cambridge-import is agent-native: structure with the coding agent's own
  session/model token (read OCR, write test JSON). Do not use GEMINI_API_KEY.

  See .grok/skills/cambridge-import/SKILL.md and:
    node scripts/cambridge/structure-from-ocr.mjs --book=… --test=… --ocr=…
`);
  process.exit(1);
}

function parseJson(raw) {
  let t = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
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

function loadExisting() {
  if (existsSync(outPath)) {
    try {
      return JSON.parse(readFileSync(outPath, "utf8"));
    } catch {
      /* fall through */
    }
  }
  return {
    bookId,
    testNumber: testN,
    reading: [],
    listening: [],
    writing: [],
    speaking: [],
    answerKey: { reading: {}, listening: {} },
  };
}

function cap(s, n = 110_000) {
  if (!s) return "";
  if (s.length <= n) return s;
  console.warn(`  truncating ${s.length} → ${n}`);
  return s.slice(0, n);
}

// ── answers ──────────────────────────────────────────────────────────────
async function extractAnswers() {
  if (!existsSync(keyPath)) {
    console.error("Missing", keyPath);
    process.exit(1);
  }
  const key = cap(readFileSync(keyPath, "utf8"), 40_000);
  const prompt = `Extract IELTS answer keys from this OCR of the Explanatory answer key.

Return ONLY valid JSON (no markdown):
{
  "reading": { "1": "answer", "2": "answer", ... "40": "answer" },
  "listening": { "1": "answer", ... "40": "answer" }
}

Rules:
- Keys are question numbers as strings "1".."40".
- Values are the correct answer as printed (e.g. "TRUE", "A", "youth", "12th March / March 12").
- If multiple acceptable answers are listed, keep them as one string joined by " / ".
- Ignore Distraction text, training tips, and model writing answers.
- For multi-select (TWO letters), join with ", " e.g. "A, C".
- Prefer the first/primary form of each answer when OCR is noisy.
- Every number 1-40 for both reading and listening must be present if visible in the OCR.

OCR:
---
${key}
---`;

  console.log(`Extracting answers for test ${testN}…`);
  const raw = gemini(prompt);
  const answers = parseJson(raw);
  const existing = loadExisting();
  existing.answerKey = {
    reading: answers.reading || {},
    listening: answers.listening || {},
  };
  writeFileSync(outPath, JSON.stringify(existing, null, 2) + "\n");
  const rN = Object.keys(existing.answerKey.reading).length;
  const lN = Object.keys(existing.answerKey.listening).length;
  console.log(`  answers: reading ${rN}/40, listening ${lN}/40 → ${outPath}`);
  return existing;
}

// ── full test body ───────────────────────────────────────────────────────
async function extractBody(part) {
  if (!existsSync(ocrPath) && !existsSync(readOcrPath)) {
    console.error("Missing OCR", ocrPath, readOcrPath);
    process.exit(1);
  }
  const examOcr = existsSync(ocrPath) ? readFileSync(ocrPath, "utf8") : "";
  const readOcr = existsSync(readOcrPath) ? readFileSync(readOcrPath, "utf8") : "";
  // Prefer dual-column reading OCR for reading; exam OCR for L/W/S
  const ocr =
    part === "reading"
      ? cap(readOcr || examOcr, 120_000)
      : part === "listening"
        ? cap(examOcr, 80_000)
        : part === "writing-speaking"
          ? cap(examOcr, 40_000)
          : cap(`${readOcr}\n\n===== EXAM =====\n\n${examOcr}`, 140_000);
  const key = existsSync(keyPath) ? cap(readFileSync(keyPath, "utf8"), 20_000) : "";
  const transcript = existsSync(trPath) ? cap(readFileSync(trPath, "utf8"), 30_000) : "";
  const existing = loadExisting();

  const focus =
    part === "reading"
      ? "Extract READING only (exactly 3 passages with full paragraphs + all question groups covering 1-40). Prefer dual-column OCR quality."
      : part === "listening"
        ? "Extract LISTENING only (exactly 4 sections with groups covering questions 1-40). Include transcripts if available."
        : part === "writing-speaking"
          ? "Extract WRITING (2 tasks) and SPEAKING (3 parts) only."
          : "Extract READING (3), LISTENING (4), WRITING (2), SPEAKING (3) fully.";

  const prompt = `You are extracting IELTS Trainer (Cambridge) Academic practice test ${testN} into structured JSON.

${focus}

Return ONLY valid JSON (no markdown) with this shape:
{
  "reading": [
    {
      "number": 1,
      "title": "string",
      "subtitle": "optional",
      "paragraphs": [ { "label": "A", "text": "full paragraph" } ],
      "questionRange": [1, 13],
      "groups": [
        {
          "range": [1, 5],
          "type": "true_false_not_given|yes_no_not_given|matching_headings|matching_information|matching_features|matching_sentence_endings|multiple_choice|multiple_choice_multi|sentence_completion|summary_completion|note_completion|table_completion|flow_chart_completion|diagram_labeling|short_answer|map_labeling",
          "instructions": "verbatim",
          "wordLimit": "optional",
          "context": "optional skeleton with blanks",
          "choices": [ {"label":"i","text":"..."} ],
          "items": [ {"number":1,"prompt":"stem","options":[{"label":"A","text":"..."}]} ]
        }
      ]
    }
  ],
  "listening": [
    {
      "number": 1,
      "context": "one-line scenario",
      "audioUrl": "/cambridge/${bookId}/test-${testN}/listening-section-1.mp3",
      "transcript": "full transcript with speaker labels",
      "questionRange": [1, 10],
      "groups": [ /* same QuestionGroup shape */ ]
    }
  ],
  "writing": [
    { "number": 1, "recommendedTime": "20 minutes", "wordCount": "at least 150 words", "prompt": "...", "imageUrl": "/cambridge/${bookId}/test-${testN}/writing-task-1.png" },
    { "number": 2, "recommendedTime": "40 minutes", "wordCount": "at least 250 words", "prompt": "..." }
  ],
  "speaking": [
    { "number": 1, "topic": "...", "questions": ["..."] },
    { "number": 2, "topic": "...", "cueCard": "Describe...\\nYou should say:\\n- ...", "questions": [] },
    { "number": 3, "topic": "...", "questions": ["..."] }
  ]
}

Rules:
- Copy text VERBATIM from OCR (light OCR typo fixes only). Clean obvious OCR garbage (page numbers, "Test 4 | Reading", broken word joins).
- Reconstruct full paragraph text carefully from dual-column OCR if present.
- Every reading Q 1-40 and listening Q 1-40 appears in exactly one group range / item number.
- For matching_headings: item prompts are "Paragraph A" etc; choices are roman headings.
- For multiple_choice: put A/B/C/D options on the item.
- For multiple_choice_multi (Choose TWO letters): type multiple_choice_multi, options A-E on each item or shared.
- For note/table/summary completion: put the skeleton in context with ______ blanks numbered.
- For map_labeling: items are place names to label; options/choices A-I if a letter bank.
- Do NOT invent answerKey.
- Listening audioUrl must be /cambridge/${bookId}/test-${testN}/listening-section-{1-4}.mp3
- Writing task 1 imageUrl must be /cambridge/${bookId}/test-${testN}/writing-task-1.png
- If OCR is partial, still fill structure with best available text; never leave range gaps in 1-40.
- Paragraph labels only when the book labels them (A, B, C...).

ANSWER KEY OCR (for validating question numbers / types only — do not output as answers):
---
${key}
---

LISTENING TRANSCRIPTS OCR (use for listening.transcript fields):
---
${transcript}
---

EXAM / READING PAGES OCR:
---
${ocr}
---`;

  console.log(`Structuring test ${testN} (${part})… OCR ${ocr.length} chars`);
  const raw = gemini(prompt);
  let structured;
  try {
    structured = parseJson(raw);
  } catch (e) {
    const dump = `/tmp/gemini-trainer-t${testN}-${part}.txt`;
    writeFileSync(dump, raw);
    console.error("JSON parse failed; raw →", dump, e.message);
    process.exit(1);
  }

  if (Array.isArray(structured.reading) && structured.reading.length) {
    existing.reading = structured.reading.map((p, i) => ({ ...p, number: i + 1 }));
    console.log("  reading:", existing.reading.length, "passages");
  }
  if (Array.isArray(structured.listening) && structured.listening.length) {
    existing.listening = structured.listening.map((s, i) => ({
      ...s,
      number: i + 1,
      audioUrl: `/cambridge/${bookId}/test-${testN}/listening-section-${i + 1}.mp3`,
      transcript: s.transcript || "",
    }));
    console.log("  listening:", existing.listening.length, "sections");
  }
  if (Array.isArray(structured.writing) && structured.writing.length) {
    existing.writing = structured.writing.map((w, i) => ({
      ...w,
      number: i + 1,
      imageUrl:
        i === 0
          ? w.imageUrl || `/cambridge/${bookId}/test-${testN}/writing-task-1.png`
          : w.imageUrl,
    }));
    console.log("  writing:", existing.writing.length, "tasks");
  }
  if (Array.isArray(structured.speaking) && structured.speaking.length) {
    existing.speaking = structured.speaking.map((s, i) => ({ ...s, number: i + 1 }));
    console.log("  speaking:", existing.speaking.length, "parts");
  }

  existing.bookId = bookId;
  existing.testNumber = testN;
  writeFileSync(outPath, JSON.stringify(existing, null, 2) + "\n");
  console.log("  wrote", outPath);
  return existing;
}

const run = async () => {
  if (section === "answers") return extractAnswers();
  if (section === "all") {
    await extractAnswers();
    // Split body into reading then rest to keep context manageable
    await extractBody("reading");
    await extractBody("listening");
    await extractBody("writing-speaking");
    return;
  }
  if (section === "reading" || section === "listening" || section === "writing-speaking") {
    return extractBody(section);
  }
  console.error("Unknown --section");
  process.exit(1);
};

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
