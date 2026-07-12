#!/usr/bin/env node
/**
 * Structure OCR text into Cambridge reading/listening groups via Gemini CLI.
 * Preserves answerKey, audioUrl, bookId, testNumber from existing JSON.
 *
 *   node scripts/cambridge/structure-from-ocr.mjs \
 *     --book=cambridge-9 --test=1 \
 *     --ocr=~/ocr-work/c9-t1/all.txt \
 *     [--section=reading|listening|both]
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";

function arg(k, d) {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.split("=")[1] : d;
}

const bookId = arg("book");
const testN = parseInt(arg("test", "0"), 10);
const ocrPath = (arg("ocr") || "").replace(/^~/, homedir());
const section = arg("section", "both"); // reading | listening | both
const ROOT = process.cwd();

if (!bookId || !testN || !ocrPath) {
  console.error("Need --book= --test= --ocr=");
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
let ocr = readFileSync(ocrPath, "utf8");
// Cap OCR size for Gemini context
if (ocr.length > 120_000) {
  console.warn(`OCR is ${ocr.length} chars; truncating to 120k`);
  ocr = ocr.slice(0, 120_000);
}

const answers = existing.answerKey || { reading: {}, listening: {} };

const schemaHint = `
Return ONLY valid JSON (no markdown fences) with this shape:
{
  "reading": [
    {
      "number": 1,
      "title": "string",
      "paragraphs": [ { "label": "A", "text": "..." } ],  // label optional
      "questionRange": [1, 13],
      "groups": [
        {
          "range": [1, 5],
          "type": "true_false_not_given|yes_no_not_given|matching_headings|matching_information|matching_features|matching_sentence_endings|multiple_choice|multiple_choice_multi|sentence_completion|summary_completion|note_completion|table_completion|flow_chart_completion|diagram_labeling|short_answer|map_labeling",
          "instructions": "verbatim instructions from paper",
          "wordLimit": "optional",
          "context": "optional skeleton with _____ blanks",
          "choices": [ {"label":"i","text":"..."} ],
          "items": [ {"number":1,"prompt":"full question stem","options":[{"label":"A","text":"..."}]} ]
        }
      ]
    }
  ],
  "listening": [
    {
      "number": 1,
      "context": "one-line scenario",
      "questionRange": [1, 10],
      "groups": [ /* same QuestionGroup shape */ ]
    }
  ],
  "writing": [
    { "number": 1, "recommendedTime": "20 minutes", "wordCount": "at least 150 words", "prompt": "..." },
    { "number": 2, "recommendedTime": "40 minutes", "wordCount": "at least 250 words", "prompt": "..." }
  ],
  "speaking": [
    { "number": 1, "topic": "...", "questions": ["..."] },
    { "number": 2, "topic": "...", "cueCard": "...", "questions": [] },
    { "number": 3, "topic": "...", "questions": ["..."] }
  ]
}

Rules:
- Copy text VERBATIM from the OCR (fix obvious OCR typos lightly).
- Reading: exactly 3 passages. Listening: exactly 4 sections.
- Every question 1-40 for reading and 1-40 for listening must appear in exactly one group's range.
- Never invent answers. Do not include answerKey.
- For matching_headings, items prompts are "Paragraph A" etc; choices are roman numeral headings.
- For multiple_choice, put A/B/C/D in item.options.
- Prefer full sentence stems, not "Question N".
- If a section is missing from OCR, still output structure with best available text.
`;

function gemini(prompt) {
  return execFileSync("gemini", ["-y", "--skip-trust", "-p", prompt], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 600_000,
  });
}

function parseJson(raw) {
  let t = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const s = t.indexOf("{");
  if (s === -1) throw new Error("No JSON object in model output");
  // find matching close roughly
  t = t.slice(s);
  // try parse; if fail, trim after last }
  try {
    return JSON.parse(t);
  } catch {
    const e = t.lastIndexOf("}");
    return JSON.parse(t.slice(0, e + 1));
  }
}

const focus =
  section === "reading"
    ? "Focus on READING only (3 passages + all question groups 1-40). listening/writing/speaking can be empty arrays."
    : section === "listening"
      ? "Focus on LISTENING only (4 sections + questions 1-40). reading can be empty array."
      : "Extract READING, LISTENING, WRITING, and SPEAKING fully.";

const prompt = `You are extracting a Cambridge IELTS Academic practice test into structured JSON for an exam app.

Book: ${bookId}  Test: ${testN}

${focus}

${schemaHint}

Official answer key (for validating question numbers only; do NOT output answers):
READING: ${JSON.stringify(answers.reading)}
LISTENING: ${JSON.stringify(answers.listening)}

OCR TEXT FROM THE BOOK (may have column noise / typos):
---
${ocr}
---

Output the JSON object now.`;

console.log(`Calling Gemini for ${bookId} test-${testN} (${section})… OCR ${ocr.length} chars`);
let raw;
try {
  raw = gemini(prompt);
} catch (e) {
  console.error("Gemini failed:", e.message);
  process.exit(1);
}

let structured;
try {
  structured = parseJson(raw);
} catch (e) {
  writeFileSync(`/tmp/gemini-raw-${bookId}-t${testN}.txt`, raw);
  console.error("JSON parse failed; raw saved to /tmp/gemini-raw-…", e.message);
  process.exit(1);
}

// Merge into existing
if ((section === "both" || section === "reading") && Array.isArray(structured.reading) && structured.reading.length === 3) {
  // Preserve any good long paragraphs if Gemini truncated badly
  for (let i = 0; i < 3; i++) {
    const neu = structured.reading[i];
    const old = existing.reading?.[i];
    const neuChars = (neu.paragraphs || []).reduce((s, p) => s + (p.text || "").length, 0);
    const oldChars = (old?.paragraphs || []).reduce((s, p) => s + ((typeof p === "string" ? p : p.text) || "").length, 0);
    if (neuChars < 800 && oldChars > neuChars * 2) {
      console.warn(`  P${i + 1}: keeping old paragraphs (${oldChars} > ${neuChars})`);
      neu.paragraphs = old.paragraphs;
      if (old.title && (!neu.title || neu.title.length < 5)) neu.title = old.title;
    }
    neu.number = i + 1;
  }
  existing.reading = structured.reading;
  console.log("  merged reading");
}

if ((section === "both" || section === "listening") && Array.isArray(structured.listening) && structured.listening.length === 4) {
  for (let i = 0; i < 4; i++) {
    const neu = structured.listening[i];
    const old = existing.listening?.[i] || {};
    neu.number = i + 1;
    neu.audioUrl = old.audioUrl || `/cambridge/${bookId}/test-${testN}/listening-section-${i + 1}.mp3`;
    if (!neu.transcript && old.transcript) neu.transcript = old.transcript;
    if (!neu.transcript) neu.transcript = neu.transcript || "";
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

// Always keep answer keys
existing.answerKey = answers;
existing.bookId = bookId;
existing.testNumber = testN;

// Ensure audio URLs
if (existing.listening) {
  existing.listening.forEach((s, i) => {
    s.audioUrl = `/cambridge/${bookId}/test-${testN}/listening-section-${i + 1}.mp3`;
  });
}

writeFileSync(jsonPath, JSON.stringify(existing, null, 2) + "\n");
console.log(`✓ Wrote ${jsonPath}`);
