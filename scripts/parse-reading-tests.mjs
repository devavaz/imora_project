#!/usr/bin/env node
/**
 * Parse /tmp/readingbook.txt (extracted from readingbook.pdf) into
 * src/data/cambridge/books/ieltsmaterial-reading/test-N.json files.
 *
 * The PDF is "101 IELTS Reading Past Papers with Answers" - it contains
 * 34 reading tests, each with 3 sections (passages + questions).
 *
 * Run: node scripts/parse-reading-tests.mjs [--dry-run]
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { execSync } from "node:child_process";

const DRY_RUN = process.argv.includes("--dry-run");
const ROOT = resolve(process.cwd());
const OUT_DIR = join(ROOT, "src/data/cambridge/books/ieltsmaterial-reading");

let TEXT = readFileSync("/tmp/readingbook.txt", "utf-8");
// Preprocess: Insert a newline before choices or titles/numbers that are glued to horizontal lines in text extraction
TEXT = TEXT.replace(/[-–—_]{3,}([A-Za-z])/g, "\n$1");
TEXT = TEXT.replace(/[-–—_]{3,}(\d)/g, "\n$1");
// Fix wrapped question numbers like "Questions 27-3\n1" → "Questions 27-31"
TEXT = TEXT.replace(/\b(Questions?\s+\d{1,2}-\d)\n(\d)\b/gi, "$1$2");
const lines = TEXT.split("\n");

// Ensure layout file is generated for high-quality column-preserved answer keys
const layoutPath = "/tmp/readingbook_layout.txt";
if (!existsSync(layoutPath)) {
  console.log("Generating layout-preserved text from readingbook.pdf...");
  execSync("pdftotext -layout ./readingbook.pdf " + layoutPath);
}
let LAYOUT_TEXT = readFileSync(layoutPath, "utf-8");
LAYOUT_TEXT = LAYOUT_TEXT.replace(/[-–—_]{3,}([A-Za-z])/g, "\n$1");

// Normalize a line by stripping form-feed chars and trimming
const normLine = (l) => l.replace(/\f/g, "").trim();

// ── Boundaries ─────────────────────────────────────────────────────────────
// Find dynamically to stay correct after preprocessing adds extra newlines.
// The TOC section (first ~370 lines) also contains "Reading Test 1" / "Answer Keys",
// so we skip past it by starting the search at line 370.
const _allLines = TEXT.split("\n").map(normLine);
const CONTENT_START = _allLines.findIndex((l, i) => i > 370 && /^Reading Test 1$/i.test(l));
const ANSWER_KEY_START = _allLines.findIndex((l, i) => i > CONTENT_START && /^Answer Keys?$/i.test(l));

// ── Helper: Detect question type from instruction text ──────────────────────
function detectQuestionType(instruction) {
  const t = instruction.toLowerCase();
  if (t.includes("true") && t.includes("false") && t.includes("not given")) {
    return "true_false_not_given";
  }
  if (t.includes("yes") && t.includes("no") && t.includes("not given")) {
    return "yes_no_not_given";
  }
  if (t.includes("matching headings") || t.includes("most suitable headings") || t.includes("suitable heading")) {
    return "matching_headings";
  }
  if (t.includes("sentence ending") || t.includes("correct ending")) {
    return "matching_sentence_endings";
  }
  if (t.includes("match") && (t.includes("feature") || t.includes("person") || t.includes("people") || t.includes("research") || t.includes("place") || t.includes("company") || t.includes("companies"))) {
    return "matching_features";
  }
  if (t.includes("match") && t.includes("information")) {
    return "matching_information";
  }
  // "Which paragraph contains the following information?" → matching_information
  if ((t.includes("which paragraph") || t.includes("which section")) && t.includes("information")) {
    return "matching_information";
  }
  if (t.includes("classif")) {
    return "matching_features";
  }
  if ((t.includes("summary") || t.includes("summar")) && (t.includes("complet") || t.includes("fill"))) {
    return "summary_completion";
  }
  if (t.includes("table") && (t.includes("complet") || t.includes("fill") || t.includes("below"))) {
    return "table_completion";
  }
  if (t.includes("note") && t.includes("complet")) {
    return "note_completion";
  }
  if (t.includes("flow") && (t.includes("complet") || t.includes("fill"))) {
    return "flow_chart_completion";
  }
  if (t.includes("diagram") || t.includes("label")) {
    return "diagram_labeling";
  }
  if (
    t.includes("no more than") ||
    t.includes("one word") ||
    t.includes("answer the question") ||
    t.includes("choose words") ||
    t.includes("short answer")
  ) {
    return "short_answer";
  }
  // "Choose THREE/FOUR/FIVE letters" → multiple answers required
  if (/choose\s+(?:the\s+)?(two|three|four|five)\s+(correct\s+)?(?:letters?|answers?)/i.test(instruction) ||
      /choose\s+(two|three|four|five)\s+correct/i.test(instruction)) {
    return "multiple_choice_multi";
  }
  if (t.includes("multiple choice") || t.includes("correct letter") || t.includes("four correct") || t.includes("three correct")) {
    return "multiple_choice";
  }
  // Default for "choose the correct letter" style
  if (t.includes("choose") && t.includes("letter")) {
    return "multiple_choice";
  }
  return "short_answer";
}

// ── Helper: Parse word limit from instruction ───────────────────────────────
function parseWordLimit(instruction) {
  const m = instruction.match(/no more than ([\w\s]+?) words?/i);
  if (m) return `NO MORE THAN ${m[1].trim().toUpperCase()} WORDS`;
  if (/one word only/i.test(instruction)) return "ONE WORD ONLY";
  if (/two words/i.test(instruction)) return "NO MORE THAN TWO WORDS";
  if (/three words/i.test(instruction)) return "NO MORE THAN THREE WORDS";
  return undefined;
}

// ── Parse a section of text into paragraphs and question groups ─────────────
function parseSection(sectionLines, sectionNumber) {
  const content = sectionLines.join("\n");

  // Skip instruction/preamble lines, then find the title
  const preambleRe = /^(You should spend|Spend about|This passage|The following)/i;
  let titleLine = -1;
  for (let i = 0; i < sectionLines.length; i++) {
    const l = sectionLines[i].trim();
    if (!l || preambleRe.test(l)) continue;
    // Skip "Reading Passage [N] below" lines
    if (/^Reading Passage( \d+)? (below|on the following)/i.test(l)) continue;
    // Skip "Passage N on the following pages" lines
    if (/^Passage \d+ on the following/i.test(l)) continue;
    // Skip "based on Reading Passage" lines
    if (/^based on/i.test(l)) continue;
    titleLine = i;
    break;
  }
  const title = titleLine >= 0 ? sectionLines[titleLine].trim() : `Section ${sectionNumber}`;

  // Extract paragraphs (A-Z labels)
  const paragraphBlocks = content.split(/\n([A-I])\.\s+/);
  const paragraphs = [];
  // First element is text before paragraph A (usually title, subtitle, introduction text)
  let firstBlock = paragraphBlocks[0] || "";
  let subtitleLines = firstBlock
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !preambleRe.test(l) && !/^Reading Passage/i.test(l) && !/^based on/i.test(l));

  if (titleLine >= 0 && subtitleLines.length > 0) {
    const tIdx = subtitleLines.indexOf(sectionLines[titleLine].trim());
    if (tIdx >= 0) {
      subtitleLines = subtitleLines.slice(tIdx + 1);
    }
  }
  const subtitleText = subtitleLines.join(" ").trim();

  for (let i = 1; i < paragraphBlocks.length; i += 2) {
    const label = paragraphBlocks[i];
    let text = (paragraphBlocks[i + 1] || "")
      .replace(/\s+/g, " ")
      .trim();
    // Strip question text that leaked into paragraph body (PDF has no separator)
    const qLeak = text.search(/\s*Questions?\s+\d{1,2}/i);
    if (qLeak > 0) text = text.slice(0, qLeak).trim();
    if (label && text) {
      paragraphs.push({ label, text });
    }
  }

  // Find question blocks by splitting at "Questions N-M"
  const qBlockRe = /\bQuestions?\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})\b/gi;
  const groups = [];

  const rawBlocks = [];
  let blockMatch;
  let lastIdx = 0;
  while ((blockMatch = qBlockRe.exec(content)) !== null) {
    const bFrom = parseInt(blockMatch[1]);
    const bTo = parseInt(blockMatch[2]);

    // Skip reversed/corrupted ranges from OCR artifacts (e.g. "Questions 27-3" for "Questions 27-31")
    if (bFrom > bTo) continue;

    // Skip mid-line inline references like "answer the questions 7-13" — only standalone header lines
    const charBefore = blockMatch.index > 0 ? content[blockMatch.index - 1] : "\n";
    if (blockMatch.index > 0 && !/[\n\r]/.test(charBefore)) continue;

    // Skip preamble references like "spend 20 minutes on Questions N-M, which are based on..."
    const preText = content.slice(Math.max(0, blockMatch.index - 130), blockMatch.index);
    if (/\bminutes\b.*\bon\s*$|\bspend\b.*\bminutes\b.*\bon\s*$/i.test(preText) ||
        /which are based\s*$/i.test(preText) ||
        /\bbased on Reading Passage\s*$/i.test(preText)) {
      continue;
    }
    if (lastIdx > 0) {
      rawBlocks[rawBlocks.length - 1].endTextIdx = blockMatch.index;
    }
    rawBlocks.push({
      from: bFrom,
      to: bTo,
      startTextIdx: blockMatch.index,
      endTextIdx: content.length,
    });
    lastIdx = blockMatch.index;
  }

  for (const rBlock of rawBlocks) {
    const { from, to, startTextIdx, endTextIdx } = rBlock;
    const block = content.slice(startTextIdx, endTextIdx);
    const blockLines = block.split("\n").map(l => l.trim()).filter(Boolean);

    if (blockLines.length === 0) continue;

    // Header line is the first line e.g., "Questions 1-7"
    const headerLine = blockLines[0];

    // Find where the instructions end and questions begin
    let instructionEndIdx = 1;
    for (let i = 1; i < blockLines.length; i++) {
      const line = blockLines[i];
      // Instructions end before first numbered item, table, flow chart or list
      // Also detect standalone number lines ("5\n question text...")
      if (/^\s*\d{1,2}[\.\s]/.test(line) || /^\s*\d{1,2}$/.test(line)) {
        instructionEndIdx = i;
        break;
      }
      if (line.startsWith("|") || line.startsWith("[")) {
        instructionEndIdx = i;
        break;
      }
    }

    // When no numbered-item line was found, scan for meta-instruction lines to
    // properly separate instruction header from inline-blank context (summary etc.)
    if (instructionEndIdx === 1 && blockLines.length > 1) {
      let lastMetaIdx = 0;
      for (let i = 1; i < blockLines.length; i++) {
        const line = blockLines[i];
        if (/answer sheet/i.test(line) || /\bsummary\b/i.test(line) || META_RE.test(line)) {
          lastMetaIdx = i;
        } else if (lastMetaIdx > 0 && i > lastMetaIdx + 2) {
          break;
        }
      }
      if (lastMetaIdx > 0) instructionEndIdx = lastMetaIdx + 1;
    }

    const rawInstruction = blockLines.slice(1, instructionEndIdx).join(" ").replace(/\s+/g, " ").trim();
    const qType = detectQuestionType(rawInstruction || headerLine);
    const wordLimit = parseWordLimit(rawInstruction);

    // ── Step 2: Parse numbered items ───────────────────────────────────────
    const items = [];
    // Completion types use inline blanks (___N___) in context, not line-start numbered items.
    // Skip item parsing for them to avoid false positives from blank markers like "12\nplants".
    const isCompletionType = /^(summary|note|table|flow_chart|sentence)_completion$/.test(qType);
    const itemsText = isCompletionType ? "" : blockLines.slice(instructionEndIdx).join("\n");
    const itemRe = /(?=^\s*\d{1,2}[\.\s])/gm;
    const itemBlocks = itemsText.split(itemRe).filter(b => b.trim());

    for (const iBlock of itemBlocks) {
      const numMatch = iBlock.match(/^\s*(\d{1,2})[\.\s]+(.+)/s);
      if (!numMatch) continue;
      const num = parseInt(numMatch[1]);
      if (num < from || num > to) continue;

      let rawPrompt = numMatch[2].replace(/\n+/g, "\n").trim();

      // Extract embedded A-Z options
      const embeddedOpts = extractOptions("\n" + rawPrompt);
      if (embeddedOpts.length >= 2) {
        // Strip options from prompt text
        rawPrompt = rawPrompt.replace(/\n[A-Z]\.\s+[^\n]+/g, "").trim();
      }

      let prompt = cleanItemPrompt(rawPrompt);
      prompt = normalizeBlank(prompt);

      const item = { number: num, prompt };
      if (embeddedOpts.length >= 2) item.options = embeddedOpts;
      items.push(item);
    }

    // ── Step 3: For completion types, build context from the body text ──────
    const COMPLETION_TYPES = new Set([
      "summary_completion", "note_completion", "table_completion",
      "flow_chart_completion", "sentence_completion",
    ]);
    let context = undefined;
    let cleanInstruction = rawInstruction;

    if (COMPLETION_TYPES.has(qType) && items.length === 0) {
      // Items are inline (numbers embedded in prose, not at line starts).
      const fullBody = blockLines.slice(1).join("\n");
      const { metaInstruction, contextBody } = splitInstructionContext(fullBody);
      cleanInstruction = metaInstruction || rawInstruction;
      if (contextBody) {
        context = normalizeBlank(contextBody);
      }
    } else if (COMPLETION_TYPES.has(qType)) {
      // Items exist (numbered at line starts) — convert any dot-blanks in prompts
      const bodyBefore = blockLines.slice(1, instructionEndIdx).join("\n").trim();
      const { metaInstruction, contextBody } = splitInstructionContext(bodyBefore);
      cleanInstruction = metaInstruction || rawInstruction;
      if (contextBody) context = normalizeBlank(contextBody);
    }

    // ── Step 3b: Stub items for completion groups with no context and no items
    if (COMPLETION_TYPES.has(qType) && items.length === 0 && !context) {
      for (let n = from; n <= to; n++) {
        items.push({ number: n, prompt: "_____" });
      }
    }

    // ── Step 3c: Stub items for multiple_choice_multi (Choose N letters from A-Z)
    if (qType === "multiple_choice_multi" && items.length === 0) {
      const promptLine = blockLines.slice(instructionEndIdx).find(l => l.endsWith("?") && l.length > 10);
      const sharedPrompt = promptLine || cleanInstruction.replace(/\bwrite.*answer sheet[^.]*\.\s*/gi, "").trim();
      for (let n = from; n <= to; n++) {
        items.push({ number: n, prompt: sharedPrompt });
      }
    }

    // ── Step 4: For single-item MC, extract options from instruction if needed ─
    if (qType === "multiple_choice" && items.length === 1 && from === to) {
      const item = items[0];
      // Case A: instruction has embedded options
      if (!item.options) {
        const instrOpts = extractOptionsFromFlat(cleanInstruction);
        if (instrOpts.length >= 2) {
          item.options = instrOpts;
          cleanInstruction = cleanInstruction.replace(/\s+[A-Z]\.\s+.+/g, "").trim();
        }
      }
      // Case B: prompt starts with a meta-instruction phrase, fix it
      if (META_RE.test(item.prompt)) {
        const qLine = blockLines.find(l => l.trim().endsWith("?") && l.trim().length > 15);
        if (qLine) {
          item.prompt = cleanItemPrompt(qLine.trim());
        } else {
          item.prompt = cleanItemPrompt(item.prompt);
        }
      }
    }

    // ── Step 5: Extract pool choices for matching/headings types ───────────
    const choices = [];
    if (["matching_headings", "matching_features", "matching_information",
         "matching_sentence_endings", "multiple_choice_multi"].includes(qType)) {
      // Look for "i. text" or "A. text" style choice lists (A-Z)
      const choiceRe = /^([ivxlcdmIVXLCDMa-z]{1,5}|[A-Z])\.\s+(.+)/gm;
      const fullBlock = block;
      let cm;
      while ((cm = choiceRe.exec(fullBlock)) !== null) {
        choices.push({ label: cm[1], text: cm[2].trim() });
      }
    }

    // ── Step 5b: For matching types, parse numbered statements from block body ─
    if (items.length === 0 && from !== to &&
        ["matching_features", "matching_information", "matching_sentence_endings", "true_false_not_given", "yes_no_not_given"].includes(qType)) {
      const stmtLines = blockLines.slice(instructionEndIdx);
      // Scan for lines starting with a number in range (allow dots/ellipsis as separator)
      const numRe = /^(\d{1,2})[\s.…\-]+(.+)/;
      let i = 0;
      while (i < stmtLines.length) {
        const m = stmtLines[i].match(numRe);
        if (m) {
          const num = parseInt(m[1]);
          if (num >= from && num <= to) {
            let prompt = m[2].trim();
            // Accumulate continuation lines
            while (i + 1 < stmtLines.length && !stmtLines[i + 1].match(/^\d{1,2}\s/)) {
              i++;
              const next = stmtLines[i];
              if (!next || /^[A-Z]\.\s/.test(next) || /^Questions?\s+\d/i.test(next)) break;
              prompt += " " + next.trim();
            }
            items.push({ number: num, prompt: prompt.replace(/\s+/g, " ").trim() });
          }
        }
        i++;
      }
    }

    // ── Step 6: Synthetic item for single-Q blocks with no items ───────────
    if (items.length === 0 && from === to && !COMPLETION_TYPES.has(qType)) {
      const bLines = block.split("\n").map(l => l.trim()).filter(Boolean);
      const qLine = bLines.find(l => l.endsWith("?") && l.length > 15 && !/^Questions?/.test(l));

      let synthPrompt = qLine ? cleanItemPrompt(qLine) : "";
      let synthOpts = [];

      if (qType === "multiple_choice") {
        // Try extracting options from block lines directly first
        const lineOpts = extractOptionsFromLines(bLines);
        if (lineOpts.length >= 2) {
          synthOpts = lineOpts;
          const optLabels = new Set(lineOpts.map(o => o.label));
          const questionLines = bLines.filter(l => {
            const firstChar = l[0];
            if (/^Questions?/i.test(l)) return false;
            if (META_RE.test(l)) return false;
            if (firstChar && optLabels.has(firstChar) && /^[A-Z][\s.]/.test(l)) return false;
            return l.length > 5;
          });
          if (!synthPrompt && questionLines.length > 0) {
            synthPrompt = questionLines.join(" ").replace(/\s+/g, " ").trim();
          }
        } else {
          synthOpts = extractOptionsFromFlat(cleanInstruction);
          if (synthOpts.length >= 2) {
            const firstOptPattern = /\s+[A-Z][.\s]/;
            const fi = cleanInstruction.search(firstOptPattern);
            if (fi > 0) {
              synthPrompt = cleanInstruction.slice(0, fi)
                .replace(/^Choose the correct letter[^.]*\.\s*/i, "")
                .replace(/^Write your answers?[^.]*\.\s*/i, "")
                .trim();
            }
          }
        }
      }

      if (!synthPrompt) synthPrompt = cleanInstruction.slice(0, 120);

      const synthItem = { number: from, prompt: synthPrompt };
      if (synthOpts.length >= 2) synthItem.options = synthOpts;
      items.push(synthItem);
    }

    // ── Final fallback: generate stub items for anything still empty (except diagrams)
    if (items.length === 0 && !context && qType !== "diagram_labeling") {
      for (let n = from; n <= to; n++) {
        items.push({ number: n, prompt: "_____" });
      }
    }

    const group = {
      range: [from, to],
      type: qType,
      instructions: cleanInstruction || rawInstruction || headerLine,
      items,
    };
    if (wordLimit) group.wordLimit = wordLimit;
    if (context) group.context = context;
    if (choices.length > 0) group.choices = choices;

    groups.push(group);
  }

  return {
    title,
    subtitle: subtitleText,
    paragraphs,
    groups,
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function normalizeBlank(text) {
  return text
    .replace(/(\d{1,2})\s*\.{5,}/g, "$1_____")   // "20 ........" → "20_____"
    .replace(/\.{5,}/g, "_____")                   // standalone "..........." → "_____"
    .replace(/_{5,}/g, "_____");                   // normalize long underscores too
}

// Parse A-Z options embedded in multi-line text, supporting multi-line wrapping
function extractOptions(text) {
  const optRe = /\n([A-Z])[\.\s]\s*/g;
  const matches = [];
  let m;
  while ((m = optRe.exec(text)) !== null) {
    matches.push({ label: m[1], index: m.index, headerLength: m[0].length });
  }
  
  const opts = [];
  if (matches.length < 2) return [];
  
  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const start = current.index + current.headerLength;
    const end = (i + 1 < matches.length) ? matches[i + 1].index : text.length;
    let optText = text.slice(start, end).trim();
    optText = optText.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
    opts.push({ label: current.label, text: optText });
  }
  return opts;
}

function extractOptionsFromFlat(text) {
  let clean = text
    .replace(/^Choose the correct letter[^.]*\.\s*/i, "")
    .replace(/^Write your answers?[^.]*\.\s*/i, "")
    .trim();

  // Try "A. text"
  const partsWithPeriod = clean.split(/\s+(?=[A-Z]\.\s)/);
  const optsWithPeriod = [];
  for (const part of partsWithPeriod) {
    const m = part.match(/^([A-Z])\.\s+(.+)/);
    if (m) optsWithPeriod.push({ label: m[1], text: m[2].trim() });
  }
  if (optsWithPeriod.length >= 2) return optsWithPeriod;

  // Try "A text"
  const partsNoPeriod = clean.split(/\s+(?=[A-Z]\s+\w)/);
  const optsNoPeriod = [];
  for (const part of partsNoPeriod) {
    const m = part.match(/^([A-Z])\s+(.{5,})/);
    if (m) optsNoPeriod.push({ label: m[1], text: m[2].trim() });
  }
  return optsNoPeriod.length >= 2 ? optsNoPeriod : [];
}

function extractOptionsFromLines(lines) {
  const opts = [];
  for (const l of lines) {
    const t = l.trim();
    const mPeriod = t.match(/^([A-Z])\.\s+(.{5,})/);
    const mNoPeriod = !mPeriod && t.match(/^([A-Z])\s+(.{10,})/);
    const m = mPeriod || mNoPeriod;
    if (m) opts.push({ label: m[1], text: m[2].trim() });
  }
  return opts.length >= 2 ? opts : [];
}

const META_RE = /^(Write your answers?|Choose (NO MORE|the correct|[A-Z])|Complete the|Fill in|Answer the|Based on|Look at the|Refer to|Using NO|NB |Note:|Do the following|The following|In boxes|Write (TRUE|FALSE|YES|NO)|One word|Two words|THREE words|Which (paragraph|passage|section)|Match each|Classify the|Use the information|List of Headings|List of Places|List of Features|List of Options|List of Endings|List of People|Use A-|Write the|Using the|Read the passage|Questions? \d)/i;

function cleanItemPrompt(prompt) {
  const lines = prompt.split("\n").map(l => l.trim()).filter(Boolean);
  while (lines.length > 1 && META_RE.test(lines[0])) {
    lines.shift();
  }
  return lines.join(" ").replace(/\s+/g, " ").trim();
}

function splitInstructionContext(fullText) {
  const lines = fullText.split("\n");
  let lastMetaIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    if (META_RE.test(l) || /answer sheet/i.test(l) || /\bboth\b.*\bboxes\b/i.test(l)) {
      lastMetaIdx = i;
    } else if (lastMetaIdx >= 0 && i > lastMetaIdx + 2) {
      break;
    }
  }
  const metaLines = lines.slice(0, lastMetaIdx + 1).join(" ").replace(/\s+/g, " ").trim();
  const bodyLines = lines.slice(lastMetaIdx + 1).join("\n").trim();
  return { metaInstruction: metaLines, contextBody: bodyLines };
}

// ── Parse answer keys using physical layout columns ───────────────────────────
const MANUAL_OVERRIDES = {
  "1": {
    "12": "Quattro Libri dell' Architettura",
    "13": "Benevolent calm"
  },
  "2": {
    "8": "The bony carapace",
    "9": "Cold water/temperature",
    "10": "Florida, America/The north American",
    "11": "(detecting) magnetic fields",
    "38": "Popular pastime",
    "40": "Orienting response"
  }
};

function parseAnswerKeys(text) {
  const results = {}; // testNum -> { 1: ans, 2: ans, ... }
  
  // Split by "Reading Test N" headers
  const testBlocks = ("\n" + text).split(/\n\s*Reading Test (\d+)\s*\n/i).slice(1);
  for (let i = 0; i < testBlocks.length; i += 2) {
    const testNum = parseInt(testBlocks[i]);
    const blockText = testBlocks[i + 1] || "";
    
    const answers = {};
    
    // We split blockText into sections to handle columnar vs horizontal layouts differently
    const sections = ("\n" + blockText).split(/\n\s*Section (\d+)\s*\n/i).slice(1);
    for (let s = 0; s < sections.length; s += 2) {
      const secNum = parseInt(sections[s]);
      const secText = sections[s + 1] || "";
      const lines = secText.split("\n").filter(Boolean);
      
      const pureNumLines = lines.filter(l => /^\s*\d{1,2}\s*$/.test(l));
      const isColumnar = pureNumLines.length >= 3;
      
      if (isColumnar) {
        // Columnar layout: numbers and answers are vertically stacked in columns
        const nums = [];
        const ansParts = [];
        for (const line of lines) {
          const l = line.trim();
          if (/^\d{1,2}$/.test(l)) {
            nums.push(parseInt(l));
          } else {
            ansParts.push(l);
          }
        }
        const pairCount = Math.min(nums.length, ansParts.length);
        for (let p = 0; p < pairCount; p++) {
          answers[nums[p]] = ansParts[p];
        }
      } else {
        // Horizontal layout: numbers and answers are side-by-side on each line
        for (const line of lines) {
          const l = line;
          const numRe = /\b(\d{1,2})\b/g;
          const sameLineNums = [];
          let match;
          while ((match = numRe.exec(l)) !== null) {
            const qNum = parseInt(match[1]);
            if (qNum >= 1 && qNum <= 40) {
              sameLineNums.push({ qNum, charIdx: match.index, length: match[0].length });
            }
          }
          sameLineNums.sort((a, b) => a.charIdx - b.charIdx);
          for (let m = 0; m < sameLineNums.length; m++) {
            const num = sameLineNums[m];
            const start = num.charIdx + num.length;
            const end = (m + 1 < sameLineNums.length) ? sameLineNums[m + 1].charIdx : l.length;
            const ans = l.slice(start, end).trim();
            if (ans) {
              answers[num.qNum] = ans;
            }
          }
        }
      }
    }
    
    // Normalize true/false, yes/no etc. and apply manual overrides for line wraps
    for (let q = 1; q <= 40; q++) {
      let v = answers[q];
      if (v) {
        let ans = v.replace(/\bNOT\s+GIVEN\b/gi, "NOT GIVEN")
                   .replace(/\bNot\s+given\b/gi, "NOT GIVEN");
        if (/^\s*GIVEN\s*$/i.test(ans)) {
          ans = "NOT GIVEN";
        }
        if (/^\s*NOT\s*$/i.test(ans)) {
          ans = "NOT GIVEN";
        }
        ans = ans.replace(/\bNOT\s+NOT\s+GIVEN\b/gi, "NOT GIVEN")
                 .replace(/\bTURE\b/gi, "TRUE")
                 .replace(/\bTRUE\b/gi, "TRUE")
                 .replace(/\bFALSE\b/gi, "FALSE")
                 .replace(/\bYES\b/gi, "YES")
                 .replace(/\bNO\b/gi, "NO")
                 .trim();
        answers[q] = ans;
      }
      
      if (MANUAL_OVERRIDES[testNum] && MANUAL_OVERRIDES[testNum][q]) {
        answers[q] = MANUAL_OVERRIDES[testNum][q];
      }
    }
    
    results[testNum] = answers;
  }
  return results;
}

// Split content by "Reading Test N" boundaries
const normalizedLines = lines.map(normLine);
const contentLines = normalizedLines.slice(CONTENT_START, ANSWER_KEY_START);
const contentText = contentLines.join("\n");
const testContentBlocks = ("\n" + contentText).split(/\nReading Test (\d+)\n/).slice(1);

// Split answer keys text using layout preserved text
const answerKeyStartIdx = LAYOUT_TEXT.lastIndexOf("Answer Keys");
const answerKeyText = answerKeyStartIdx >= 0 ? LAYOUT_TEXT.slice(answerKeyStartIdx) : LAYOUT_TEXT;
const allAnswers = parseAnswerKeys(answerKeyText);

// ── Parse each test ──────────────────────────────────────────────────────────
const tests = [];
const questionRanges = [
  [1, 13],
  [14, 26],
  [27, 40],
];

for (let ti = 0; ti < testContentBlocks.length; ti += 2) {
  const testNum = parseInt(testContentBlocks[ti]);
  const testContent = testContentBlocks[ti + 1] || "";

  const sectionBlocks = ("\n" + testContent).split(/\nSection (\d+)\n/).slice(1);
  const readingPassages = [];

  for (let si = 0; si < Math.min(sectionBlocks.length, 6); si += 2) {
    const secNum = parseInt(sectionBlocks[si]);
    const secContent = sectionBlocks[si + 1] || "";
    const secLines = secContent.split("\n");

    const parsed = parseSection(secLines, secNum);
    const [qFrom, qTo] = questionRanges[secNum - 1] ?? [1, 13];

    readingPassages.push({
      number: secNum,
      title: parsed.title,
      ...(parsed.subtitle ? { subtitle: parsed.subtitle } : {}),
      paragraphs: parsed.paragraphs,
      questionRange: [qFrom, qTo],
      groups: parsed.groups,
    });
  }

  while (readingPassages.length < 3) {
    const n = readingPassages.length + 1;
    readingPassages.push({
      number: n,
      title: `Section ${n}`,
      paragraphs: [],
      questionRange: questionRanges[n - 1] ?? [1, 13],
      groups: [],
    });
  }

  const rawAnswers = allAnswers[testNum] ?? {};
  const readingAnswers = {};
  for (const [k, v] of Object.entries(rawAnswers)) {
    readingAnswers[parseInt(k)] = v;
  }

  const test = {
    bookId: "ieltsmaterial-reading",
    testNumber: testNum,
    reading: readingPassages,
    listening: [
      { number: 1, context: "", audioUrl: "", transcript: "", questionRange: [1, 10], groups: [] },
      { number: 2, context: "", audioUrl: "", transcript: "", questionRange: [11, 20], groups: [] },
      { number: 3, context: "", audioUrl: "", transcript: "", questionRange: [21, 30], groups: [] },
      { number: 4, context: "", audioUrl: "", transcript: "", questionRange: [31, 40], groups: [] },
    ],
    writing: [
      { number: 1, recommendedTime: "20 minutes", wordCount: "at least 150 words", prompt: "" },
      { number: 2, recommendedTime: "40 minutes", wordCount: "at least 250 words", prompt: "" },
    ],
    speaking: [
      { number: 1, topic: "", questions: [] },
      { number: 2, topic: "", questions: [] },
      { number: 3, topic: "", questions: [] },
    ],
    answerKey: {
      reading: readingAnswers,
      listening: {},
    },
  };

  tests.push({ testNum, test });
}

// ── Output ───────────────────────────────────────────────────────────────────
if (!DRY_RUN) {
  mkdirSync(OUT_DIR, { recursive: true });
}

const testNumbers = tests.map((t) => t.testNum).sort((a, b) => a - b);

const bookJson = {
  id: "ieltsmaterial-reading",
  title: "101 IELTS Reading Past Papers",
  publishedYear: 2018,
  testNumbers,
};

if (DRY_RUN) {
  console.log("DRY RUN — would write:");
  console.log(`  ${OUT_DIR}/book.json`);
  for (const { testNum } of tests) {
    console.log(`  ${OUT_DIR}/test-${testNum}.json`);
  }
  console.log(`\nTotal tests parsed: ${tests.length}`);
  const sample = tests[0];
  console.log("\nSample test 1, passage 1 title:", sample?.test?.reading?.[0]?.title);
  console.log("Sample test 1, passage 1 paragraphs:", sample?.test?.reading?.[0]?.paragraphs?.length);
  console.log("Sample test 1, passage 1 groups:", sample?.test?.reading?.[0]?.groups?.length);
  console.log("Sample answers test 1:", JSON.stringify(sample?.test?.answerKey?.reading));
} else {
  writeFileSync(join(OUT_DIR, "book.json"), JSON.stringify(bookJson, null, 2));
  console.log(`✓ Wrote book.json (${testNumbers.length} tests)`);

  for (const { testNum, test } of tests) {
    const path = join(OUT_DIR, `test-${testNum}.json`);
    writeFileSync(path, JSON.stringify(test, null, 2));
    const p1 = test.reading[0];
    console.log(
      `  test-${testNum}.json: "${p1.title}" — ${p1.paragraphs.length} paragraphs, ${p1.groups.length} groups`
    );
  }
  console.log(`\n✓ Done. ${tests.length} tests written to ${OUT_DIR}`);
}
