/**
 * Normalize a CambridgeTest object in place (returns { test, changes[] }).
 */

import { canonicalizeType, VALID_QUESTION_TYPES, COMPLETION_TYPES } from "./schema.mjs";
import { normalizeBlanks } from "./blanks.mjs";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

function normalizeChoices(options) {
  if (!options) return options;
  return options.map((opt, idx) => {
    if (opt && typeof opt === "object" && "label" in opt) {
      return {
        label: String(opt.label || LETTERS[idx] || idx).trim(),
        text: String(opt.text ?? "").trim(),
      };
    }
    const s = String(opt ?? "").trim();
    const m = s.match(/^([A-Ha-h]|[ivxIVX]+)\b[\.\)\s-]*(.*)$/);
    if (m) {
      return { label: m[1], text: m[2].trim() };
    }
    return { label: LETTERS[idx] || String(idx), text: s };
  });
}

/**
 * Word-box summary/note banks must be { label: "A", text: "word" }.
 * Agents often set label===text which breaks the UI ("word — word").
 */
function looksLikeWordBankChoices(choices) {
  if (!Array.isArray(choices) || choices.length < 3) return false;
  let same = 0;
  for (const c of choices) {
    const L = String(c?.label ?? "").trim();
    const T = String(c?.text ?? "").trim();
    if (!L) continue;
    if (/^[A-Za-z]$/.test(L) || /^[ivxlcdm]+$/i.test(L)) continue;
    if (!T || L.toLowerCase() === T.toLowerCase()) same++;
    else if (L.length > 2 && !/^[A-Za-z]$/.test(L)) same++;
  }
  return same >= Math.ceil(choices.length * 0.4);
}

/** Convert full-word labels into A/B/C… + word text (answers stay words). */
function letterizeWordBank(choices) {
  return choices.map((c, idx) => {
    const word =
      String(c?.text ?? "").trim() ||
      String(c?.label ?? "").trim() ||
      "";
    return { label: LETTERS[idx] || String(idx + 1), text: word };
  });
}

function normalizeGroup(g, changes, path) {
  // instruction → instructions
  if (g.instruction != null && g.instructions == null) {
    g.instructions = g.instruction;
    delete g.instruction;
    changes.push(`${path}: instruction → instructions`);
  }

  // range "1-5" → [1,5]
  if (typeof g.range === "string") {
    const m = g.range.match(/(\d+)\s*[-–—]\s*(\d+)/);
    if (m) {
      g.range = [Number(m[1]), Number(m[2])];
      changes.push(`${path}.range: string → [${g.range[0]}, ${g.range[1]}]`);
    }
  }

  // type aliases
  const canon = canonicalizeType(g.type);
  if (canon && canon !== g.type && VALID_QUESTION_TYPES.has(canon)) {
    changes.push(`${path}.type: "${g.type}" → "${canon}"`);
    g.type = canon;
  }

  // blanks in context
  if (g.context && typeof g.context === "string") {
    let next = normalizeBlanks(g.context);
    // Summary completion is continuous prose. OCR soft-wraps (\n mid-sentence)
    // must not become hard line breaks in the UI (fragments render as headers).
    // Keep note/table structure; only collapse plain summary paragraphs.
    if (
      g.type === "summary_completion" &&
      next.includes("\n") &&
      !/^\s*[•\-–—]/m.test(next) &&
      !/^\s*\d+[.)]\s/m.test(next) &&
      !next.includes("|")
    ) {
      const collapsed = next
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .join(" ")
        .replace(/ {2,}/g, " ")
        .replace(/\s+([,.;:!?])/g, "$1")
        .trim();
      if (collapsed !== next) {
        next = collapsed;
        changes.push(`${path}.context: summary soft-wraps collapsed to prose`);
      }
    }
    if (next !== g.context) {
      g.context = next;
      changes.push(`${path}.context: blanks normalized`);
    }
  }

  // items
  if (Array.isArray(g.items)) {
    g.items.forEach((item, i) => {
      const ip = `${path}.items[${i}]`;
      if (item.id != null && item.number == null) {
        item.number = Number(item.id);
        delete item.id;
        changes.push(`${ip}: id → number`);
      }
      if (item.question != null && item.prompt == null) {
        item.prompt = item.question;
        delete item.question;
        changes.push(`${ip}: question → prompt`);
      }
      if (item.prompt && typeof item.prompt === "string") {
        let next = normalizeBlanks(item.prompt);
        // Choice-based types: trailing unnumbered blanks are stem ellipses, not
        // fill-ins. Restore "has _____" → "has ..." so MCQ keeps A–D radios.
        const choiceTypes = new Set([
          "multiple_choice",
          "multiple_choice_multi",
          "matching_sentence_endings",
          "matching_features",
          "matching_headings",
          "yes_no_not_given",
          "true_false_not_given",
        ]);
        if (choiceTypes.has(g.type) && /_____\s*$/.test(next) && !/\d+_____\s*$/.test(next)) {
          next = next.replace(/\s*_____\s*$/u, " ...").replace(/\s{2,}/g, " ").trim();
        }
        if (next !== item.prompt) {
          item.prompt = next;
          changes.push(`${ip}.prompt: blanks normalized`);
        }
      }
      if (item.options) {
        const before = JSON.stringify(item.options);
        item.options = normalizeChoices(item.options);
        if (JSON.stringify(item.options) !== before) {
          changes.push(`${ip}.options: normalized`);
        }
      }
    });
  }

  if (g.choices) {
    const before = JSON.stringify(g.choices);
    g.choices = normalizeChoices(g.choices);
    // Summary/note word banks: re-letter if labels are full words
    if (
      (g.type === "summary_completion" || g.type === "note_completion") &&
      looksLikeWordBankChoices(g.choices)
    ) {
      g.choices = letterizeWordBank(g.choices);
      changes.push(
        `${path}.choices: word-bank labels re-lettered (A/B/C… + word text)`,
      );
    } else if (JSON.stringify(g.choices) !== before) {
      changes.push(`${path}.choices: normalized`);
    }
  }

  // Ensure completion items exist for full range when only context has blanks
  if (
    COMPLETION_TYPES.has(g.type) &&
    Array.isArray(g.range) &&
    g.range.length === 2 &&
    (!g.items || g.items.length === 0)
  ) {
    const [lo, hi] = g.range;
    g.items = [];
    for (let n = lo; n <= hi; n++) {
      g.items.push({ number: n, prompt: `${n}_____` });
    }
    changes.push(`${path}.items: scaffolded ${lo}-${hi} from range`);
  }

  return g;
}

function normalizeAnswerKey(key) {
  if (!key || typeof key !== "object") return key;
  const out = {};
  for (const [k, v] of Object.entries(key)) {
    out[String(k)] = v;
  }
  return out;
}

/**
 * @param {object} test
 * @param {{ bookId?: string, testNumber?: number }} [meta]
 */
export function normalizeTest(test, meta = {}) {
  const changes = [];
  const t = structuredClone(test);

  if (meta.bookId && !t.bookId) {
    t.bookId = meta.bookId;
    changes.push(`bookId ← ${meta.bookId}`);
  }
  if (meta.testNumber && !t.testNumber) {
    t.testNumber = meta.testNumber;
    changes.push(`testNumber ← ${meta.testNumber}`);
  }

  if (Array.isArray(t.reading)) {
    t.reading.forEach((p, pi) => {
      if (p.number == null) p.number = pi + 1;
      (p.groups || []).forEach((g, gi) =>
        normalizeGroup(g, changes, `reading[${pi}].groups[${gi}]`),
      );
    });
  }

  const readingOnly =
    t.readingOnly === true ||
    (Array.isArray(t.skills) &&
      t.skills.length > 0 &&
      !t.skills.includes("listening"));

  if (Array.isArray(t.listening)) {
    t.listening.forEach((s, si) => {
      if (s.number == null) s.number = si + 1;
      // Default audio path — skip for reading-only packs (101 Past Papers).
      if (
        !readingOnly &&
        t.bookId &&
        t.testNumber &&
        (!s.audioUrl || s.audioUrl === "MISSING")
      ) {
        s.audioUrl = `/cambridge/${t.bookId}/test-${t.testNumber}/listening-section-${s.number}.mp3`;
        changes.push(`listening[${si}].audioUrl: default path`);
      }
      if (readingOnly) {
        s.audioUrl = "";
      }
      (s.groups || []).forEach((g, gi) =>
        normalizeGroup(g, changes, `listening[${si}].groups[${gi}]`),
      );
    });
  }

  if (t.answerKey) {
    if (t.answerKey.reading) {
      t.answerKey.reading = normalizeAnswerKey(t.answerKey.reading);
    }
    if (t.answerKey.listening) {
      t.answerKey.listening = normalizeAnswerKey(t.answerKey.listening);
    }
  }

  return { test: t, changes };
}
