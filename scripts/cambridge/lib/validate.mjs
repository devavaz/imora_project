/**
 * Strict CambridgeTest validator.
 * Issues are { severity: "error"|"warn", code, path, message }.
 */

import {
  VALID_QUESTION_TYPES,
  COMPLETION_TYPES,
  CHOICES_POOL_TYPES,
  MCQ_TYPES,
  canonicalizeType,
} from "./schema.mjs";
import { coverageReport, blankTokenCount } from "./blanks.mjs";

/**
 * Useless item stems that render as empty/meaningless UI.
 * Exam Essentials shipping bugs: "note 16", "item 11", "Sentence 11", "table cell 31".
 */
const STUB_PROMPT_RE =
  /^(question\s+\d+|q\.?\s*\d+|_____|\s*|reading\s+question\s+\d+(\s*\(.*\))?|listening\s+question\s+\d+(\s*\(.*\))?|see\s+(the\s+)?(exam\s+)?book.*|(note|item|topic|sentence|blank|cell|table\s*cell|map\s*location|facility marked)\s*\d+|answer for (listening|reading)?\s*question\s*\d+|write the correct letter for question\s*\d+)$/i;

/** Matching/MCQ option text that is still a scaffold, not book content. */
const PLACEHOLDER_OPTION_RE =
  /^(option\s+[A-I]|location\s+[A-I](\s+on\s+the\s+map)?|process\s+[A-Z]|feature\s+\d+)$/i;

/** Placeholder / incomplete passage body patterns agents sometimes leave behind. */
const PLACEHOLDER_PASSAGE_RE =
  /passage text (is )?(being |pending|not yet)|full academic passage text is being extracted|open the book pdf|use answer key for practice|scanned pages\)|digital extract is completed|text pending full extraction|TODO\s*extract|\[passage\]|placeholder passage/i;

/**
 * Pedagogical / answer-sheet text that must NEVER land in reading paragraphs
 * (guided books like Exam Essentials mix task guides next to passages).
 */
const GUIDE_CONTAMINATION_RE =
  /step-by-step guide|task guide|write your answers in boxes|on your answer sheet|questions?\s+\d+\s*[-–—]\s*\d+|multiple-choice with|matching headings? to paragraphs|see also pages?\s+\d+|complete the summary below using words from the box/i;

/**
 * Dual-column OCR / scan garbage still present in "cleaned" passage bodies.
 * These patterns repeatedly caused broken UI in gold-exam-essentials imports.
 */
const OCR_GARBAGE_RE =
  /===== PAGE\b|\bWiitteiy\b|\bmade ul\b|\baadive\b|\bnptear\b|\bSPRCES\b|\bfetes a\b|\bWiitteiy\b|\b---COL---\b|\|\s*[A-Za-z]{1,4}\s*\|/;

/** Minimum real academic passage size (chars across all paragraphs). */
const MIN_PASSAGE_CHARS = 1200;

/**
 * Word-bank choices must be { label: "A", text: "story-telling" }.
 * If label === text (full word), the UI renders "word — word" / "word  word".
 */
function isWordBankLabelBug(choices) {
  if (!Array.isArray(choices) || choices.length < 3) return false;
  let same = 0;
  for (const c of choices) {
    const L = String(c?.label ?? "").trim();
    const T = String(c?.text ?? "").trim();
    if (!L || !T) continue;
    // Single letter / short roman = OK (matching pool)
    if (/^[A-Za-z]$/.test(L) || /^[ivxlcdm]+$/i.test(L)) continue;
    if (L.toLowerCase() === T.toLowerCase() && L.length > 1) same++;
  }
  return same >= Math.ceil(choices.length * 0.4);
}

/** Heuristic: left|right dual-column OCR still interleaved in one string. */
function looksLikeInterleavedColumns(text) {
  if (!text || text.length < 200) return false;
  const pipes = (text.match(/\|/g) || []).length;
  if (pipes >= 10) return true;
  // High density of "word | word" mid-line joins from pdftoppm two-col dumps
  if ((text.match(/\w\s\|\s\w/g) || []).length >= 6) return true;
  return false;
}

function issue(severity, code, path, message) {
  return { severity, code, path, message };
}

function walkGroups(skill, sections, onGroup) {
  for (const section of sections || []) {
    const secLabel =
      skill === "reading"
        ? `reading[${(section.number ?? "?") - 1}]`
        : `listening[${(section.number ?? "?") - 1}]`;
    for (let gi = 0; gi < (section.groups || []).length; gi++) {
      onGroup(section, section.groups[gi], `${secLabel}.groups[${gi}]`, skill);
    }
  }
}

function collectItemNumbers(sections) {
  const nums = [];
  for (const s of sections || []) {
    for (const g of s.groups || []) {
      for (const it of g.items || []) {
        if (typeof it.number === "number") nums.push(it.number);
      }
    }
  }
  return nums;
}

/**
 * Modern IELTS is 40/40. Early Cambridge Practice Tests (book 1 era) sometimes
 * print 38–42 items. Accept a continuous 1..N block when N is in 38–42;
 * otherwise require exactly expectedMax (usually 40).
 */
function resolveExpectedCount(nums, expectedMax) {
  if (!nums.length) return expectedMax;
  const max = Math.max(...nums);
  const min = Math.min(...nums);
  if (min === 1 && max >= 38 && max <= 42 && nums.length === max) {
    return max;
  }
  return expectedMax;
}

function checkNumbering(skill, sections, expectedMax, issues, basePath) {
  const nums = collectItemNumbers(sections);
  const set = new Set(nums);
  const expected = resolveExpectedCount(nums, expectedMax);
  if (nums.length !== expected) {
    issues.push(
      issue(
        "error",
        "q_count",
        basePath,
        `${skill} has ${nums.length} item(s); expected ${expected}`,
      ),
    );
  }
  for (let n = 1; n <= expected; n++) {
    if (!set.has(n)) {
      issues.push(
        issue("error", "q_missing", basePath, `${skill} missing question number ${n}`),
      );
    }
  }
  const dups = nums.filter((n, i) => nums.indexOf(n) !== i);
  if (dups.length) {
    issues.push(
      issue(
        "error",
        "q_dup",
        basePath,
        `${skill} duplicate numbers: ${[...new Set(dups)].join(", ")}`,
      ),
    );
  }
}

function validateGroup(group, path, skill, issues) {
  const rawType = group.type;
  const type = canonicalizeType(rawType);

  if (rawType == null || rawType === "") {
    issues.push(issue("error", "type_missing", `${path}.type`, "group.type is missing"));
  } else if (!VALID_QUESTION_TYPES.has(type)) {
    issues.push(
      issue(
        "error",
        "type_invalid",
        `${path}.type`,
        `unknown type "${rawType}" (canonical: "${type}")`,
      ),
    );
  } else if (type !== rawType) {
    issues.push(
      issue(
        "warn",
        "type_alias",
        `${path}.type`,
        `"${rawType}" should be normalized to "${type}"`,
      ),
    );
  }

  const range = group.range;
  if (!Array.isArray(range) || range.length !== 2) {
    issues.push(issue("error", "range", `${path}.range`, "range must be [start, end]"));
    return;
  }
  const [lo, hi] = range;
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo > hi) {
    issues.push(issue("error", "range", `${path}.range`, `invalid range [${lo}, ${hi}]`));
    return;
  }

  const items = group.items || [];
  const expectedCount = hi - lo + 1;
  if (items.length !== expectedCount) {
    issues.push(
      issue(
        "error",
        "items_count",
        `${path}.items`,
        `${items.length} items for range ${lo}-${hi} (expected ${expectedCount})`,
      ),
    );
  }

  const itemNums = new Set();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const ip = `${path}.items[${i}]`;
    if (typeof it.number !== "number") {
      issues.push(issue("error", "item_number", `${ip}.number`, "missing number"));
      continue;
    }
    if (it.number < lo || it.number > hi) {
      issues.push(
        issue(
          "error",
          "item_range",
          `${ip}.number`,
          `Q${it.number} outside group range ${lo}-${hi}`,
        ),
      );
    }
    if (itemNums.has(it.number)) {
      issues.push(issue("error", "item_dup", ip, `duplicate item number ${it.number}`));
    }
    itemNums.add(it.number);

    const prompt = (it.prompt ?? "").trim();
    if (!prompt || prompt === "MISSING" || STUB_PROMPT_RE.test(prompt)) {
      // Completion groups with full context blanks can have thin prompts
      const hasCtxBlanks =
        COMPLETION_TYPES.has(type) && blankTokenCount(group.context || "") > 0;
      issues.push(
        issue(
          hasCtxBlanks ? "warn" : "error",
          "stub_prompt",
          `${ip}.prompt`,
          `stub/empty prompt for Q${it.number}: ${JSON.stringify(prompt.slice(0, 40))}`,
        ),
      );
    }

    if (MCQ_TYPES.has(type)) {
      // `multiple_choice_multi` asks one question of a *shared* pool ("choose
      // THREE letters A-G"), so the options may legitimately sit on the group
      // instead of being copied onto each item. `cd-questions.tsx` reads
      // `first.options?.length ? first.options : group.choices`, so a group
      // carrying only `choices` renders correctly — flagging it as missing
      // options failed two real, complete tests (succeed-ielts-9/test-3).
      // A single-answer `multiple_choice` has its own options per question and
      // gets no such fallback.
      const pooled =
        type === "multiple_choice_multi" && (group.choices?.length ?? 0) >= 2;
      if (!pooled && (!it.options || it.options.length < 2)) {
        issues.push(
          issue(
            "error",
            "mcq_options",
            `${ip}.options`,
            `MCQ Q${it.number} needs options[]`,
          ),
        );
      } else if (it.options?.length >= 2) {
        const ph = it.options.filter((o) =>
          PLACEHOLDER_OPTION_RE.test(String(o?.text ?? "").trim()),
        );
        if (ph.length >= 2) {
          issues.push(
            issue(
              "error",
              "mcq_placeholder_options",
              `${ip}.options`,
              `MCQ Q${it.number} still has scaffold options (e.g. "Option A") — paste book wording`,
            ),
          );
        }
      }
    }
  }

  if (!group.instructions || String(group.instructions).trim() === "") {
    issues.push(
      issue("warn", "instructions", `${path}.instructions`, "empty instructions"),
    );
  }

  if (CHOICES_POOL_TYPES.has(type)) {
    if (!group.choices || group.choices.length < 2) {
      issues.push(
        issue(
          "error",
          "choices_pool",
          `${path}.choices`,
          `${type} needs a shared choices[] pool`,
        ),
      );
    } else {
      const ph = group.choices.filter((c) =>
        PLACEHOLDER_OPTION_RE.test(String(c?.text ?? "").trim()),
      );
      // Map-style "location A" is weak but usable; pure "Option A" is not.
      const pureScaffold = ph.filter((c) =>
        /^option\s+[A-I]/i.test(String(c?.text ?? "").trim()),
      );
      if (pureScaffold.length >= Math.min(3, group.choices.length)) {
        issues.push(
          issue(
            "error",
            "choices_placeholder",
            `${path}.choices`,
            `${type} choices are still "Option A/B/…" scaffolds — paste the book list`,
          ),
        );
      }
    }
  }

  // Summary/note word banks: choices must be lettered (A/B/C…) + word text.
  // label===text full words break the UI ("story-telling — story-telling").
  if (
    (type === "summary_completion" || type === "note_completion") &&
    group.choices?.length >= 3 &&
    isWordBankLabelBug(group.choices)
  ) {
    issues.push(
      issue(
        "error",
        "choices_wordbank",
        `${path}.choices`,
        `${type} word bank uses full words as labels (label===text). ` +
          `Use { label: "A", text: "story-telling" } — run normalize --write or fix by hand`,
      ),
    );
  }

  if (COMPLETION_TYPES.has(type)) {
    const ctx = group.context || "";
    if (!String(ctx).trim()) {
      issues.push(
        issue(
          "error",
          "context_empty",
          `${path}.context`,
          `${type} requires non-empty context with blanks`,
        ),
      );
    } else {
      const cov = coverageReport(ctx, range);
      if (!cov.ok) {
        issues.push(
          issue(
            "error",
            "blank_coverage",
            `${path}.context`,
            `${type} ${lo}-${hi}: blanks cover ${cov.numbered.join(",") || "∅"} ` +
              `(tokens=${cov.tokens}); missing ${cov.missing.join(",")}`,
          ),
        );
      } else if (!cov.fullNumbered) {
        issues.push(
          issue(
            "warn",
            "blank_unnumbered",
            `${path}.context`,
            `${type} ${lo}-${hi}: blanks exist but not all are numbered N_____ ` +
              `(missing numbers: ${cov.missing.join(",") || "—"})`,
          ),
        );
      }
      // Bare "1_____\n2_____" skeletons render as empty fill-ins in the UI.
      // Require real labels around blanks (notes/table/summary skeleton text).
      const letterCount = (ctx.match(/[A-Za-z]/g) || []).length;
      const blankCount = blankTokenCount(ctx);
      const lines = ctx
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const onlyBareBlanks =
        lines.length > 0 &&
        lines.every((l) => /^\d+_____\s*$/.test(l) || /^£?\d+_____\s*$/.test(l));
      if (onlyBareBlanks || (blankCount >= 2 && letterCount < blankCount * 4)) {
        issues.push(
          issue(
            "error",
            "context_bare_blanks",
            `${path}.context`,
            `${type} ${lo}-${hi}: context is only blank tokens (no note/table labels). ` +
              `UI shows empty fill-ins — paste the book skeleton with N_____ blanks inline`,
          ),
        );
      }
    }
  }

  // sentence_completion / diagram_labeling may use context with blanks;
  // bare blank-only context is as empty as note_completion scaffolds.
  if (
    (type === "sentence_completion" || type === "diagram_labeling") &&
    group.context
  ) {
    const ctx = String(group.context);
    const lines = ctx
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const onlyBareBlanks =
      lines.length > 0 &&
      lines.every((l) => /^\d+_____\s*$/.test(l) || /^£?\d+_____\s*$/.test(l));
    if (onlyBareBlanks) {
      issues.push(
        issue(
          "error",
          "context_bare_blanks",
          `${path}.context`,
          `${type}: context is only blank tokens — use full sentence/diagram labels`,
        ),
      );
    }
  }

  if (skill === "listening" && type === "map_labeling" && !group.imageUrl) {
    issues.push(
      issue("warn", "map_image", `${path}.imageUrl`, "map_labeling without imageUrl"),
    );
  }
  if (type === "diagram_labeling" && !group.imageUrl) {
    issues.push(
      issue("warn", "diagram_image", `${path}.imageUrl`, "diagram_labeling without imageUrl"),
    );
  }
}

function validateReadingPassage(passage, index, issues) {
  const path = `reading[${index}]`;
  if (passage.number !== index + 1) {
    issues.push(
      issue(
        "warn",
        "passage_number",
        `${path}.number`,
        `expected number ${index + 1}, got ${passage.number}`,
      ),
    );
  }
  // ReadingExam destructures passage.questionRange on first paint — missing
  // field crashes the whole client page (white/error screen).
  const qr = passage.questionRange;
  if (
    !Array.isArray(qr) ||
    qr.length !== 2 ||
    !Number.isFinite(qr[0]) ||
    !Number.isFinite(qr[1]) ||
    qr[0] > qr[1]
  ) {
    issues.push(
      issue(
        "error",
        "question_range",
        `${path}.questionRange`,
        "missing or invalid questionRange [lo, hi] — UI will crash on open",
      ),
    );
  }
  const title = (passage.title || "").trim();
  if (!title || title === "MISSING") {
    issues.push(issue("error", "title", `${path}.title`, "missing title"));
  }

  const paragraphs = passage.paragraphs || [];
  if (paragraphs.length === 0) {
    issues.push(issue("error", "paragraphs", `${path}.paragraphs`, "no paragraphs"));
  } else {
    const empty = paragraphs.filter((p) => !(p.text || "").trim()).length;
    if (empty) {
      issues.push(
        issue(
          "error",
          "paragraphs_empty",
          `${path}.paragraphs`,
          `${empty} empty paragraph(s)`,
        ),
      );
    }
    const totalChars = paragraphs.reduce((n, p) => n + (p.text || "").length, 0);
    const joined = paragraphs.map((p) => p.text || "").join("\n");
    if (PLACEHOLDER_PASSAGE_RE.test(joined)) {
      issues.push(
        issue(
          "error",
          "passage_placeholder",
          `${path}.paragraphs`,
          "passage body is a placeholder — extract real text from the PDF/OCR before production",
        ),
      );
    }
    if (GUIDE_CONTAMINATION_RE.test(joined)) {
      issues.push(
        issue(
          "error",
          "passage_guide_contamination",
          `${path}.paragraphs`,
          "passage body contains task-guide / answer-sheet text — strip pedagogical pages; keep only the reading passage",
        ),
      );
    }
    if (OCR_GARBAGE_RE.test(joined) || looksLikeInterleavedColumns(joined)) {
      issues.push(
        issue(
          "error",
          "passage_ocr_garbage",
          `${path}.paragraphs`,
          "passage body looks like dual-column OCR garbage or page markers — re-OCR with columns=0 / de-interleave into continuous prose",
        ),
      );
    }
    if (paragraphs.length === 1 && totalChars > 2500) {
      issues.push(
        issue(
          "warn",
          "mega_paragraph",
          `${path}.paragraphs`,
          `single paragraph is ${totalChars} chars — split for readability / matching`,
        ),
      );
    }
    // Academic reading passages are typically ~2.5–6k chars of body after cleanup.
    if (totalChars < MIN_PASSAGE_CHARS) {
      issues.push(
        issue(
          "error",
          "thin_passage",
          `${path}.paragraphs`,
          `passage text only ${totalChars} chars (need ≥${MIN_PASSAGE_CHARS}) — incomplete for production`,
        ),
      );
    } else if (totalChars < 2500) {
      issues.push(
        issue(
          "warn",
          "short_passage",
          `${path}.paragraphs`,
          `passage only ${totalChars} chars — often truncated/paraphrased; re-OCR + structure if body looks summarized`,
        ),
      );
    }
    // Generic "Reading Passage N" title + single thin stub group is incomplete import.
    if (/^reading passage\s*[123]$/i.test(title) && totalChars < MIN_PASSAGE_CHARS * 2) {
      issues.push(
        issue(
          "error",
          "title_generic",
          `${path}.title`,
          `generic title "${title}" with incomplete body — set real passage title from the book`,
        ),
      );
    }
  }

  for (let gi = 0; gi < (passage.groups || []).length; gi++) {
    validateGroup(passage.groups[gi], `${path}.groups[${gi}]`, "reading", issues);
  }

  // Matching-headings anti-pattern: OCR often yields 4–9 as six singleton
  // short_answer groups ("Paragraph B", "Paragraph C", …). The UI then shows
  // "Questions 5–5", "Questions 6–6" instead of one "Questions 4–9" bank.
  // Require a single matching_headings group when ≥3 consecutive Paragraph/Section
  // prompts appear as range-[n,n] short_answer (or mistyped) groups.
  const paraSingles = [];
  for (let gi = 0; gi < (passage.groups || []).length; gi++) {
    const g = passage.groups[gi];
    const [lo, hi] = g.range || [];
    if (lo == null || lo !== hi) continue;
    if (g.type === "matching_headings") continue;
    const prompts = (g.items || []).map((it) => String(it?.prompt || "").trim());
    if (
      prompts.length === 1 &&
      /^(paragraph|section)\s+[A-H]$/i.test(prompts[0])
    ) {
      paraSingles.push({ gi, n: lo, prompt: prompts[0] });
    }
  }
  // consecutive runs of length ≥ 3
  let run = [];
  const flush = () => {
    if (run.length >= 3) {
      const nums = run.map((r) => r.n);
      issues.push(
        issue(
          "error",
          "matching_headings_split",
          `${path}.groups`,
          `Q${nums[0]}–${nums[nums.length - 1]} look like matching headings ` +
            `(${run.map((r) => r.prompt).join(", ")}) but are split into ` +
            `${run.length} singleton groups — merge into ONE matching_headings ` +
            `group with range [${nums[0]}, ${nums[nums.length - 1]}], ` +
            `items "Paragraph X", and a shared roman-numeral choices[] pool. ` +
            `Split groups render as "Questions ${nums[0]}–${nums[0]}" in the UI.`,
        ),
      );
    }
    run = [];
  };
  for (const row of paraSingles) {
    if (run.length && row.n !== run[run.length - 1].n + 1) flush();
    run.push(row);
  }
  flush();
}

function validateListeningSection(section, index, issues) {
  const path = `listening[${index}]`;
  if (!(section.audioUrl || "").trim() || section.audioUrl === "MISSING") {
    issues.push(issue("error", "audio", `${path}.audioUrl`, "missing audioUrl"));
  }
  if (!(section.transcript || "").trim() || section.transcript === "TODO") {
    issues.push(
      issue("warn", "transcript", `${path}.transcript`, "empty/TODO transcript"),
    );
  }
  for (let gi = 0; gi < (section.groups || []).length; gi++) {
    validateGroup(section.groups[gi], `${path}.groups[${gi}]`, "listening", issues);
  }
}

function validateAnswerKey(test, issues, opts = {}) {
  const skills = opts.listeningOnly
    ? ["listening"]
    : opts.readingOnly
      ? ["reading"]
      : ["reading", "listening"];
  for (const skill of skills) {
    const key = test.answerKey?.[skill] || {};
    const path = `answerKey.${skill}`;
    const keyNums = Object.keys(key)
      .map((k) => Number(k))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 42);
    const expected = resolveExpectedCount(keyNums, 40);
    for (let n = 1; n <= expected; n++) {
      const v = key[String(n)] ?? key[n];
      if (v == null || v === "" || v === "MISSING") {
        issues.push(issue("error", "answer_missing", path, `missing answer for Q${n}`));
      }
    }
  }
}

/**
 * Reading-only packs (e.g. book `101` Past Papers) have no listening paper.
 * Detect via explicit flag or empty listening with no audio.
 * @param {object} test
 * @param {{ readingOnly?: boolean }} [opts]
 */
function isReadingOnly(test, opts = {}) {
  if (opts.readingOnly === true) return true;
  if (test.readingOnly === true) return true;
  if (Array.isArray(test.skills) && test.skills.length && !test.skills.includes("listening")) {
    return true;
  }
  const L = test.listening;
  if (!Array.isArray(L) || L.length === 0) return true;
  const hasAnyAudio = L.some((s) => (s?.audioUrl || "").trim());
  const hasAnyItems = L.some((s) =>
    (s?.groups || []).some((g) => (g?.items || []).length > 0),
  );
  // Empty scaffold listening (common on reading-only books) → treat as reading-only
  if (!hasAnyAudio && !hasAnyItems) return true;
  return false;
}

/**
 * Listening-only packs (e.g. `road-to-ielts-listening`) have no reading paper.
 * Symmetric to isReadingOnly: detect via explicit flag, skills excluding
 * reading, or empty/scaffold reading paired with a real listening paper.
 * @param {object} test
 * @param {{ listeningOnly?: boolean }} [opts]
 */
function isListeningOnly(test, opts = {}) {
  if (opts.listeningOnly === true) return true;
  if (test.listeningOnly === true) return true;
  if (Array.isArray(test.skills) && test.skills.length && !test.skills.includes("reading")) {
    return true;
  }
  const R = test.reading;
  const hasReadingBody =
    Array.isArray(R) &&
    R.some((p) => (p?.paragraphs || []).some((x) => (x?.text || "").trim().length > 50));
  const L = test.listening;
  const hasListening =
    Array.isArray(L) && L.some((s) => (s?.audioUrl || "").trim());
  // Empty/scaffold reading alongside a real listening paper → listening-only.
  if (!hasReadingBody && hasListening) return true;
  return false;
}

/**
 * @param {object} test - CambridgeTest JSON
 * @param {{ strictAnswers?: boolean, requireAudio?: boolean, readingOnly?: boolean }} [opts]
 */
export function validateTest(test, opts = {}) {
  const issues = [];
  const strictAnswers = opts.strictAnswers !== false;
  const readingOnly = isReadingOnly(test, opts);
  const listeningOnly = !readingOnly && isListeningOnly(test, opts);

  if (!test || typeof test !== "object") {
    return {
      ok: false,
      errors: 1,
      warnings: 0,
      issues: [issue("error", "json", "", "not an object")],
    };
  }

  if (!test.bookId) {
    issues.push(issue("error", "bookId", "bookId", "missing bookId"));
  }
  // Cambridge Academic books are 1–4; Gold / Real-Exam packs may have higher numbers.
  if (!Number.isFinite(test.testNumber) || test.testNumber < 1 || test.testNumber > 99) {
    issues.push(
      issue("error", "testNumber", "testNumber", `invalid testNumber ${test.testNumber}`),
    );
  }

  if (listeningOnly) {
    // Listening-only packs have no reading paper — skip reading requirements.
  } else if (!Array.isArray(test.reading) || test.reading.length !== 3) {
    issues.push(
      issue(
        "error",
        "reading_count",
        "reading",
        `expected 3 passages, got ${test.reading?.length ?? 0}`,
      ),
    );
  } else {
    test.reading.forEach((p, i) => validateReadingPassage(p, i, issues));
    checkNumbering("reading", test.reading, 40, issues, "reading");
  }

  if (readingOnly) {
    // Skip listening section / answer-key requirements for reading-only books.
    if (strictAnswers) {
      const key = test.answerKey?.reading || {};
      const keyNums = Object.keys(key)
        .map((k) => Number(k))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 42);
      const expected = resolveExpectedCount(keyNums, 40);
      for (let n = 1; n <= expected; n++) {
        const v = key[String(n)] ?? key[n];
        if (v == null || v === "" || v === "MISSING") {
          issues.push(
            issue("error", "answer_missing", "answerKey.reading", `missing answer for Q${n}`),
          );
        }
      }
    }
  } else if (!Array.isArray(test.listening) || test.listening.length !== 4) {
    issues.push(
      issue(
        "error",
        "listening_count",
        "listening",
        `expected 4 sections, got ${test.listening?.length ?? 0}`,
      ),
    );
  } else {
    test.listening.forEach((s, i) => validateListeningSection(s, i, issues));
    checkNumbering("listening", test.listening, 40, issues, "listening");
  }

  if (!Array.isArray(test.writing) || test.writing.length !== 2) {
    issues.push(
      issue(
        "warn",
        "writing_count",
        "writing",
        `expected 2 tasks, got ${test.writing?.length ?? 0}`,
      ),
    );
  } else {
    test.writing.forEach((w, i) => {
      if (!(w.prompt || "").trim() || w.prompt === "MISSING") {
        issues.push(
          issue("warn", "writing_prompt", `writing[${i}].prompt`, "missing writing prompt"),
        );
      }
    });
  }

  if (!Array.isArray(test.speaking) || test.speaking.length !== 3) {
    issues.push(
      issue(
        "warn",
        "speaking_count",
        "speaking",
        `expected 3 parts, got ${test.speaking?.length ?? 0}`,
      ),
    );
  }

  if (strictAnswers && !readingOnly) validateAnswerKey(test, issues, { listeningOnly });

  // MISSING / UNCLEAR placeholders
  const blob = JSON.stringify(test);
  const missingCount = (blob.match(/"MISSING"/g) || []).length;
  const unclearCount = (blob.match(/\[UNCLEAR:/g) || []).length;
  if (missingCount) {
    issues.push(
      issue(
        "warn",
        "placeholder_missing",
        "",
        `${missingCount} "MISSING" placeholder(s)`,
      ),
    );
  }
  if (unclearCount) {
    issues.push(
      issue(
        "warn",
        "placeholder_unclear",
        "",
        `${unclearCount} [UNCLEAR:…] placeholder(s)`,
      ),
    );
  }

  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.filter((i) => i.severity === "warn").length;
  return { ok: errors === 0, errors, warnings, issues };
}

export function formatReport(fileLabel, result) {
  const lines = [];
  const icon = result.ok ? (result.warnings ? "⚠" : "✓") : "✗";
  lines.push(
    `${icon} ${fileLabel}  —  ${result.errors} error(s), ${result.warnings} warning(s)`,
  );
  for (const i of result.issues) {
    const tag = i.severity === "error" ? "ERR" : "WRN";
    lines.push(`    [${tag}] ${i.code}${i.path ? ` @ ${i.path}` : ""}: ${i.message}`);
  }
  return lines.join("\n");
}
