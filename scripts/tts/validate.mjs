#!/usr/bin/env node
/**
 * TTS listening-script validator — gates a script before `tts:synth`.
 *
 * Mirrors the app's grader (reading-questions.tsx `normalize`: trim + lowercase +
 * collapse whitespace — NO number-word normalization) so a script that passes
 * here is actually answerable in the app, AND enforces the rules in
 * scripts/tts/AGENT.md that the author can't eyeball reliably:
 *   - range/items/answers aligned, no empty answers
 *   - completion/short-answer answers SPOKEN verbatim in the transcript
 *     (text answers are hard-failed; numeric answers like times/prices are
 *      resolved through a small word→digit pass and only warned if unconfirmed)
 *   - answers revealed in ascending spoken order (the hard IELTS rule)
 *   - answers obey the stated word limit
 *   - voices resolve; turns reference declared speakers
 *   - spelling uses comma-space letters (never A-B-C hyphens) with gapAfterMs ≥ 600
 *   - digit-by-digit dictation turns have gapAfterMs ≥ 500
 *   - brand-new untracked easy = IELTS beginner: ≤5 questions, ≤480 non-narrator words (~3 min)
 *   - git-tracked / published easy inventory is not rewritten; medium is 5–6 min (700–950 words)
 *
 * Usage:
 *   node scripts/tts/validate.mjs <id|file.json> [more ...]
 *   node scripts/tts/validate.mjs            # validates every script in the dir
 *
 * Exit 0 = all valid, 1 = at least one ERROR (so it can gate tts:synth).
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  FLOW_CHART_LAYOUTS,
  TABLE_LAYOUTS,
  NOTE_LAYOUTS,
  SUMMARY_LAYOUTS,
  classifyGroupLayout,
  layoutVarietyVerdict,
  loadPeerLayoutCounts,
} from "../lib/context-layout.mjs";
import { SFX_CUES } from "./sfx.mjs";
import { spokenNumbers, digitsOf, hasDigit } from "../lib/spoken-numbers.mjs";
import { loadEpisode, loadEpisodes } from "../lib/tts-episodes.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const DIR = path.join(ROOT, "src/data/tts/scripts");
const STRICT = process.argv.includes("--strict") || process.env.VALIDATE_STRICT === "1";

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

/** Types that are a stretch for IELTS beginners — warn on new easy scripts. */
const HARDER_BEGINNER_TYPES = new Set([
  "map_labeling",
  "diagram_labeling",
  "matching_features",
  "matching_information",
  "flow_chart_completion",
  "summary_completion",
  "multiple_choice_multi",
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

// ── spelling / digit dictation (Kokoro pacing) ──────────────────────────────
// Hyphen letter-chains make TTS race through letters. Require comma-space form
// (see scripts/tts/AGENT.md + .claude/commands/gen-drill.md).
const HYPHEN_SPELL_RE = /\b(?:[A-Z]-){2,}[A-Z]\b/;
// B, R, E, N, N, A, N  or  B, R, E, N, N, A, N.
const COMMA_SPELL_RE = /\b(?:[A-Z],\s*){2,}[A-Z]\b/;
// digit-by-digit dictation: "zero, seven, seven, zero" (≥3 spoken digits)
const DIGIT_WORDS =
  "zero|oh|nought|one|two|three|four|five|six|seven|eight|nine";
const COMMA_DIGIT_RE = new RegExp(
  `\\b(?:(?:${DIGIT_WORDS}),\\s*){2,}(?:${DIGIT_WORDS})\\b`,
  "i",
);
const SPELL_ASK_RE =
  /\b(spell|spelling|go through it|how do you (write|spell)|could you (spell|go through)|last (two|three|four|five|few) (letters|digits)|was that [A-Z]|double [A-Z]|at the end|did that start|give me the last|second half)\b/i;

const DIGIT_WORD_MAP = {
  zero: "0", oh: "0", nought: "0", one: "1", two: "2", three: "3", four: "4",
  five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};

/** Compact phone/code digits spoken in a turn (words, 0,7,7 form, or 07700 900412). */
function extractDigitRun(text) {
  const raw = String(text || "");
  const words = [];
  for (const m of raw.toLowerCase().matchAll(
    /\b(zero|oh|nought|one|two|three|four|five|six|seven|eight|nine)\b/g,
  )) {
    words.push(DIGIT_WORD_MAP[m[1]]);
  }
  const singles = [];
  for (const m of raw.matchAll(/\b(\d)(?=\s*,\s*\d)/g)) singles.push(m[1]);
  const tail = raw.match(/,\s*(\d)\b[^.]*$/);
  if (singles.length >= 5 && tail) singles.push(tail[1]);
  const compact = [];
  for (const m of raw.matchAll(/\b0?\d[\d\s]{7,}\d\b/g)) {
    compact.push(m[0].replace(/\D/g, ""));
  }
  return {
    wordDigits: words.join(""),
    singleDigits: singles.join(""),
    compact,
  };
}

function longestDigitKey(run) {
  const cands = [run.wordDigits, run.singleDigits, ...run.compact].filter((s) => s.length >= 6);
  cands.sort((a, b) => b.length - a.length);
  return cands[0] || "";
}

function isFullDigitDictation(run) {
  return run.wordDigits.length >= 8 || run.singleDigits.length >= 8 || run.compact.some((c) => c.length >= 10);
}

/** Last 2–5 letters of a longer chain is the real IELTS check — not a re-spell. */
function isForbiddenLetterRespell(prevKey, myKey) {
  if (!prevKey || !myKey) return false;
  if (prevKey === myKey && myKey.length >= 4) return true;
  if (myKey.length <= 5 && prevKey.length >= myKey.length + 1 && prevKey.endsWith(myKey)) return false;
  if (myKey.length >= 6 && prevKey.length >= 6 && (myKey.includes(prevKey) || prevKey.includes(myKey))) {
    return true;
  }
  return false;
}

/** Collect every hyphen / comma spelling match in a turn's text. */
function findSpellMatches(text) {
  const hyphen = [...String(text).matchAll(new RegExp(HYPHEN_SPELL_RE.source, "g"))].map((m) => m[0]);
  const comma = [...String(text).matchAll(new RegExp(COMMA_SPELL_RE.source, "g"))].map((m) => m[0]);
  return { hyphen, comma };
}

/** Letter count in the longest comma-spell in the text (e.g. "I, L, D" → 3). */
function maxCommaSpellLen(commaMatches) {
  let max = 0;
  for (const m of commaMatches) {
    const n = m.replace(/\./g, "").split(/,\s*/).filter(Boolean).length;
    if (n > max) max = n;
  }
  return max;
}

/** Collapse "H, E, N, D…" → "HEND…" for comparing letter chains. */
function spellChainKey(match) {
  return String(match).replace(/[^A-Za-z]/g, "").toUpperCase();
}

/**
 * Enforce spelling + digit dictation pacing on turns.
 * - Hyphen letter-chains → ERROR (rewrite to comma-space)
 * - Full name spell (4+ letters) → gapAfterMs ≥ 600
 * - Short confirm (2–3 letters) → gapAfterMs ≥ 400 if used (optional; prefer spoken name echo)
 * - Digit-by-digit dictation → gapAfterMs ≥ 500 (numbers OK to confirm / repeat)
 * - When letter spelling appears, previous dialogue should ask for it (warn)
 * - ERROR: never re-spell the same 4+ letter chain within 2 turns (makes S1 too easy)
 * - After a full spell, close with spoken name only (warn if missing)
 */
function checkSpellingPacing(turns, errs, warns) {
  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i];
    const text = String(turn.text || "");
    const { hyphen, comma } = findSpellMatches(text);
    const hasCommaDigits = COMMA_DIGIT_RE.test(text);
    const gap = turn.gapAfterMs;
    const label = `turn ${i} (${turn.speaker || "?"})`;

    if (hyphen.length) {
      for (const h of hyphen) {
        const fixed = h.split("-").join(", ");
        errs.push(
          `${label}: hyphen spelling "${h}" — rewrite as comma-space "${fixed}" so TTS pauses between letters (never use A-B-C form)`,
        );
      }
    }

    if (comma.length) {
      const nLetters = maxCommaSpellLen(comma);
      // Short re-confirm (last 2–3 letters) only needs a short write beat.
      const minGap = nLetters <= 3 ? 400 : 600;
      if (gap == null || gap < minGap) {
        errs.push(
          `${label}: ${nLetters <= 3 ? "short letter-confirm" : "spelling"} turn needs "gapAfterMs": ${minGap}+ (got ${gap == null ? "none" : gap}) so the listener has time to write`,
        );
      }
      // Listener should have asked for the spelling first (skip Narrator-only lookback).
      let asked = false;
      for (let j = i - 1; j >= 0 && j >= i - 4; j--) {
        if (turns[j].speaker === "Narrator") continue;
        if (SPELL_ASK_RE.test(String(turns[j].text || ""))) { asked = true; break; }
        // Same speaker continuing a multi-turn spell (second half) — don't re-require ask.
        if (turns[j].speaker === turn.speaker && findSpellMatches(String(turns[j].text || "")).comma.length) {
          asked = true; break;
        }
      }
      if (!asked && turn.speaker !== "Narrator") {
        warns.push(
          `${label}: spelling appears without a prior "could you spell that?" / letter-confirm request — real IELTS has the listener ask first`,
        );
      }
      // HARD FAIL: a second full letter-chain (4+) of the same spelling within 2 turns
      // (e.g. Caller spells → Receptionist re-spells). Real IELTS spells once; confirm spoken name only.
      // Numbers may still be read back digit-by-digit — that uses COMMA_DIGIT_RE, not letter chains.
      if (nLetters >= 4 && turn.speaker !== "Narrator") {
        const myKeys = new Set(comma.map(spellChainKey).filter((k) => k.length >= 4));
        for (let j = i - 1; j >= 0 && j >= i - 2; j--) {
          if (turns[j].speaker === "Narrator") continue;
          // Same speaker continuing a split long name (9+ letters across two turns) is OK.
          if (turns[j].speaker === turn.speaker) continue;
          const prev = findSpellMatches(String(turns[j].text || ""));
          if (maxCommaSpellLen(prev.comma) < 4) continue;
          for (const p of prev.comma.map(spellChainKey)) {
            if (p.length < 4) continue;
            for (const mine of myKeys) {
              if (isForbiddenLetterRespell(p, mine)) {
                errs.push(
                  `${label}: re-spells the full letter chain from turn ${j} (${turns[j].speaker}) — ` +
                    `spell ONCE, then the other speaker asks the last 3–4 letters only (or echoes the spoken name). ` +
                    `A second full A, B, C… chain is not IELTS.`,
                );
                break;
              }
            }
          }
        }
      }
      // After a FULL spell (4+ letters), prefer spoken full-name echo (not letter re-spell).
      if (nLetters >= 4) {
        let sawNameEcho = false;
        for (let j = i + 1; j < turns.length && j <= i + 4; j++) {
          if (turns[j].speaker === "Narrator") continue;
          const next = String(turns[j].text || "");
          const nextSpell = findSpellMatches(next);
          // A following full letter re-spell is already an ERROR above — don't treat it as a valid close.
          if (maxCommaSpellLen(nextSpell.comma) >= 4) continue;
          // Full-name / acknowledgment close (preferred)
          if (/got it|thank you|lovely|perfect|right[,.]|ok(ay)?[,.]|excellent/i.test(next)) {
            sawNameEcho = true;
            break;
          }
          // Short letter re-confirm still counts if author used it, but not required
          if (maxCommaSpellLen(nextSpell.comma) > 0 && maxCommaSpellLen(nextSpell.comma) <= 3) {
            sawNameEcho = true;
            break;
          }
        }
        if (!sawNameEcho) {
          warns.push(
            `${label}: after a letter-spelling, close with the spoken full name (e.g. "Fairchild — thank you") — do not require a second letter re-spell`,
          );
        }
      }
    }

    if (hasCommaDigits && !comma.length) {
      // Digit dictation without a name-spelling on the same turn.
      if (gap == null || gap < 500) {
        errs.push(
          `${label}: digit-by-digit number needs "gapAfterMs": 500+ (got ${gap == null ? "none" : gap}) so the listener can write`,
        );
      }
    }
  }

  checkCodeEcho(turns, errs);
}

/**
 * Real IELTS: one full phone/postcode dictation, then last 4–5 digits / inward
 * postcode. Triple "I spell — you spell — I spell again" is not the exam.
 */
/**
 * `sfxAfter` cues — the ring and its kin, defined in scripts/tts/sfx.mjs.
 *
 * The cue lands inside the turn's own gap, so a gap too short to hold it would
 * squeeze the ring against the next voice; and a ring anywhere but the
 * narrator's pre-question pause is a phone going off mid-conversation, which is
 * a different (and worse) drill than the one that was written.
 *
 * The "phone call with no ring" case is a warning, not an error: 400-odd
 * published scripts predate cues and must keep validating.
 */
function checkSfxCues(s, turns, errs, warns) {
  let cued = 0;
  for (let i = 0; i < turns.length; i++) {
    const cue = turns[i].sfxAfter;
    if (cue == null) continue;
    const label = `turn ${i} (${turns[i].speaker || "?"})`;
    if (!SFX_CUES.includes(cue)) {
      errs.push(`${label}: unknown "sfxAfter": "${cue}" — known cues: ${SFX_CUES.join(", ")}`);
      continue;
    }
    cued++;
    if (turns[i].speaker !== "Narrator") {
      errs.push(`${label}: "sfxAfter" belongs on the Narrator turn — a ring between two speakers is a phone going off mid-call`);
    }
    if ((turns[i].gapAfterMs ?? 0) < 1500) {
      errs.push(`${label}: a turn carrying "sfxAfter" needs "gapAfterMs": 1500+ (got ${turns[i].gapAfterMs ?? "none"}) so the cue has room before the next voice`);
    }
  }
  if (cued > 1) errs.push(`${cued} turns carry "sfxAfter" — one scene cue per drill`);
  const ctx = String(s.context || "");
  if (!cued && /\bphone|\bphones\b|\bcall(?:s|ing)?\b|telephone/i.test(ctx)) {
    warns.push(`phone-call context with no scene cue — add "sfxAfter": "phone_ring" to the Narrator turn`);
  }
}

function checkCodeEcho(turns, errs) {
  const fullRuns = [];
  for (let i = 0; i < turns.length; i++) {
    if (turns[i].speaker === "Narrator") continue;
    const run = extractDigitRun(turns[i].text);
    if (!isFullDigitDictation(run)) continue;
    const digits = longestDigitKey(run);
    if (!digits) continue;
    fullRuns.push({
      i,
      speaker: turns[i].speaker,
      digits,
      wordLen: Math.max(run.wordDigits.length, run.singleDigits.length),
    });
  }

  const byPhone = new Map();
  for (const r of fullRuns) {
    const k = r.digits.replace(/^0+/, "").slice(-10);
    if (!k) continue;
    if (!byPhone.has(k)) byPhone.set(k, []);
    byPhone.get(k).push(r);
  }
  for (const [, runs] of byPhone) {
    const fullWord = runs.filter((r) => r.wordLen >= 8);
    if (fullWord.length >= 2) {
      const speakers = new Set(fullWord.map((r) => r.speaker));
      if (speakers.size >= 2 || fullWord.length >= 3) {
        errs.push(
          `turns ${fullWord.map((r) => r.i).join(", ")}: full phone/number dictated ${fullWord.length} times — ` +
            `IELTS spells ONCE, then the other speaker asks the last 4–5 digits only (not a second full read-back)`,
        );
      }
    }
    if (runs.length >= 3) {
      errs.push(
        `turns ${runs.map((r) => r.i).join(", ")}: same phone/code appears ${runs.length} times — ` +
          `one dictation + last-digit check, not a triple echo`,
      );
    }
  }

  const pcRe = /\b[A-Z]{1,2}\d{1,2}[A-Z]?\s*\d[A-Z]{2}\b/gi;
  const pcs = [];
  for (let i = 0; i < turns.length; i++) {
    if (turns[i].speaker === "Narrator") continue;
    for (const m of String(turns[i].text || "").matchAll(pcRe)) {
      pcs.push({
        i,
        speaker: turns[i].speaker,
        key: m[0].replace(/\s+/g, "").toUpperCase(),
      });
    }
  }
  const pcBy = new Map();
  for (const p of pcs) {
    if (!pcBy.has(p.key)) pcBy.set(p.key, []);
    pcBy.get(p.key).push(p);
  }
  for (const [k, hits] of pcBy) {
    if (hits.length >= 3) {
      const inward = k.slice(-3);
      errs.push(
        `turns ${hits.map((h) => h.i).join(", ")}: postcode ${k} said ${hits.length} times — ` +
          `say it once, then confirm the inward code only (e.g. "${inward}?")`,
      );
    }
  }
}

/** Token set for near-duplicate imagePrompt detection across scripts. */
function promptTokenSet(text) {
  const stop = new Set([
    "the", "a", "an", "and", "or", "of", "to", "on", "in", "at", "for", "with", "from",
    "is", "are", "do", "not", "only", "any", "no", "map", "plan", "ielts", "listening",
    "clean", "black", "line", "print", "letters", "letter", "circled", "placement",
    "write", "these", "words", "image", "transparent", "background", "png", "alpha",
    "paper", "texture", "solid", "white", "cream", "fill", "north", "arrow", "generic",
    "symbols", "exam", "handout", "style", "high", "contrast", "people", "path", "side",
  ]);
  return new Set(
    String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stop.has(w)),
  );
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * Ensure flow-chart / table / note contexts rotate UI layouts.
 * Students must practise different exam handout shapes, not one template.
 */
function checkCompletionLayoutVariety(g, type, errs, warns, filePath) {
  const classified = classifyGroupLayout(g);
  if (!classified) return;

  const allowed =
    classified.kind === "flow_chart"
      ? [...FLOW_CHART_LAYOUTS]
      : classified.kind === "table"
        ? [...TABLE_LAYOUTS]
        : classified.kind === "summary"
          ? [...SUMMARY_LAYOUTS]
          : [...NOTE_LAYOUTS];

  // Reading-style single-block summaries are overused — warn structural thinness
  if (type === "summary_completion" && classified.layout === "single-block") {
    warns.push(
      "summary_completion: single-block wall of text — prefer sectioned-prose (3–4 subheadings) like real IELTS",
    );
  }

  // Structural sanity for the shape the author intended
  if (type === "flow_chart_completion") {
    const ctx = String(g.context || "");
    if (!ctx.trim()) {
      errs.push("flow_chart_completion: missing group.context");
      return;
    }
    const hasSep = /↓|▼|⬇|→|->|⇒|\|/.test(ctx);
    if (!hasSep) {
      errs.push(
        "flow_chart_completion: context needs step separators (↓ vertical, → horizontal, or | branches)",
      );
    }
    // Require at least one pre-filled step (no blank) so the chart has body
    const steps = ctx
      .split(/\n\s*(?:↓|▼|⬇)\s*\n|\s*(?:→|->|⇒)\s*/)
      .map((s) => s.trim())
      .filter((s) => s && !/^(?:↓|▼|⬇|->|→|⇒)$/i.test(s));
    const filled = steps.filter((s) => !/\d+_{2,}|_{3,}/.test(s));
    if (steps.length >= 4 && filled.length < 1) {
      warns.push(
        "flow_chart_completion: every step has a blank — include 1–2 pre-filled steps (real IELTS charts mix known + gap steps)",
      );
    }
  }

  if (type === "table_completion") {
    const ctx = String(g.context || "");
    if (!ctx.includes("|")) {
      errs.push(
        "table_completion: context must use pipe `|` column separators (otherwise it renders as flat prose)",
      );
    }
  }

  const peers = loadPeerLayoutCounts({
    dir: path.dirname(filePath),
    selfPath: filePath,
    kind: classified.kind,
    extractGroups: (j) => {
      if (j.drill?.groups) return j.drill.groups;
      if (j.drill?.group) return j.drill.group;
      if (j.group) return j.group;
      if (j.groups) return j.groups;
      return null;
    },
    readFileSync: fs.readFileSync,
    readdirSync: fs.readdirSync,
    join: path.join,
    resolve: path.resolve,
  });

  // Variety ERROR only gates genuinely NEW ids, so re-validating the existing
  // inventory does not mass-fail.
  //
  // "Existing" has to mean *committed*, not merely wired into the corpus:
  // a script can be authored, committed and validated before its audio is
  // synthesised and its episode entry written, and two such scripts
  // (s1-volunteer-registration, s4-crossword-puzzle) were hard-failing a
  // whole-corpus run for a shape they were free to pick when they were written.
  // `isLegacyEasyInventory` already draws the line in that broader place; the
  // two rules were answering the same question two different ways.
  const scriptId = path.basename(filePath, ".json");
  // A rewrite saved as a new version (`<id>-v2`, `basedOn: <id>`) is the same
  // drill, not a new shape in the inventory — judge it as its original.
  let basedOn = null;
  try {
    basedOn = JSON.parse(fs.readFileSync(filePath, "utf8")).basedOn || null;
  } catch {
    /* unreadable here means it fails elsewhere */
  }
  const isNew = !isLegacyEasyInventory(basedOn || scriptId);

  const verdict = layoutVarietyVerdict(classified.kind, classified.layout, peers, allowed, {
    isNew,
  });
  if (!verdict) return;
  if (verdict.level === "error") errs.push(verdict.message);
  else warns.push(verdict.message);
}

/** True when this script id already has a published episode file. */
function isListeningDrillPublished(scriptId) {
  try {
    // `scriptId` is the file name for every episode but the two legacy
    // `tts-` prefixed drills, whose *file* is still named for the script —
    // so one direct read answers this without opening the corpus.
    if (loadEpisode(scriptId)) return true;
    return loadEpisodes().some((e) => e && (e.id === scriptId || e.scriptId === scriptId));
  } catch {
    return false;
  }
}

/** Script ids already committed under src/data/tts/scripts/ (legacy inventory). */
let trackedScriptIds = undefined;
function loadTrackedScriptIds() {
  if (trackedScriptIds !== undefined) return trackedScriptIds;
  try {
    const out = execFileSync("git", ["-C", ROOT, "ls-files", "src/data/tts/scripts/"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    trackedScriptIds = new Set(
      out
        .split("\n")
        .filter((l) => l.endsWith(".json"))
        .map((l) => path.basename(l, ".json")),
    );
  } catch {
    trackedScriptIds = null;
  }
  return trackedScriptIds;
}

/**
 * Beginner easy ERRORs apply only to brand-new untracked scripts.
 * Published + already-git-tracked easy drills stay as they are.
 */
function isLegacyEasyInventory(scriptId) {
  if (isListeningDrillPublished(scriptId)) return true;
  const tracked = loadTrackedScriptIds();
  if (tracked == null) return true;
  return tracked.has(scriptId);
}

/** Other map/diagram imagePrompts in the scripts folder (for uniqueness). */
function loadPeerMapPrompts(selfPath) {
  const dir = path.dirname(selfPath);
  const peers = [];
  // A drill and its own `-v2` rewrite share a venue on purpose — never peers.
  const selfId = path.basename(selfPath, ".json");
  let selfBasedOn = null;
  try {
    selfBasedOn = JSON.parse(fs.readFileSync(selfPath, "utf8")).basedOn || null;
  } catch {
    /* compared as-is */
  }
  let files;
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
  } catch {
    return peers;
  }
  for (const f of files) {
    const fp = path.join(dir, f);
    if (path.resolve(fp) === path.resolve(selfPath)) continue;
    try {
      const j = JSON.parse(fs.readFileSync(fp, "utf8"));
      const peerId = f.replace(/\.json$/, "");
      if (peerId === selfBasedOn || j.basedOn === selfId || (selfBasedOn && j.basedOn === selfBasedOn)) continue;
      const g = j.drill?.group || j.group;
      const types = j.drill?.groups?.map((x) => x.type) || (g?.type ? [g.type] : []);
      const isMap = types.some((t) => t === "map_labeling" || t === "diagram_labeling") ||
        Boolean(j.imagePrompt && /map_labeling|diagram_labeling/.test(JSON.stringify(j.drill || j)));
      if (!j.imagePrompt) continue;
      if (!isMap && !/map|harbour|harbor|park|garden|orchard|lighthouse|mill|plan|museum|zoo|marina|ferry|stadium/i.test(f + j.title)) {
        // still compare if imagePrompt exists and file looks map-like
        if (!/map|plan|diagram|layout|top-down|top down/i.test(j.imagePrompt)) continue;
      }
      peers.push({ file: f, id: j.id, title: j.title, prompt: j.imagePrompt });
    } catch {
      /* skip bad json */
    }
  }
  return peers;
}

/**
 * Map / diagram labelling — enforce logic so future drills need listening
 * and each generation has a distinct venue + imagePrompt.
 */
function checkMapDiagramGroup(s, g, answers, type, errs, warns, filePath) {
  const prompt = String(s.imagePrompt || "").trim();
  const items = g.items || [];
  const choices = g.choices || [];
  const title = String(s.title || "");

  if (!prompt) {
    errs.push(
      `${type}: missing top-level "imagePrompt" (admin AI image description; letter-only student map)`,
    );
  } else {
    if (prompt.length < 120) {
      warns.push(`${type}: imagePrompt thin (<120 chars) — layout + placement key needed`);
    }
    const antiPrint =
      /do\s*not\s+print|don'?t\s+print|only\s+(capital\s+)?letters|print\s+only|no\s+place\s+names|without\s+(any\s+)?(place\s+)?names|letters?\s+only/i.test(
        prompt,
      );
    if (!antiPrint) {
      errs.push(
        `${type}: imagePrompt must ban place-name text on the drawing ` +
          `(include e.g. "Print ONLY circled letters A–F. Do NOT print any place names on the map.")`,
      );
    }
    const transparent =
      /transparent|png\s*alpha|alpha\s*channel|no\s+solid\s+(white|cream)|no\s+paper\s+(texture|fill|background)/i.test(
        prompt,
      );
    if (!transparent) {
      warns.push(
        `${type}: imagePrompt should request a transparent background (PNG alpha) so the map matches the app UI`,
      );
    }
    const hasPlacement =
      /placement\s*\(|placement\s*:|do\s+not\s+write\s+these\s+words/i.test(prompt) ||
      (/\bA\s*=/.test(prompt) && /\bB\s*=/.test(prompt));
    if (!hasPlacement) {
      warns.push(
        `${type}: imagePrompt should include a placement key for the model ` +
          `("Placement (do not write these words on the image): A = …; B = …")`,
      );
    }
    // Old style that encourages the model to stamp "A: Beehives" on the art
    if (/\b[A-I]\s*:\s*[A-Za-z]{3,}/.test(prompt) && !antiPrint) {
      errs.push(
        `${type}: imagePrompt uses "A: PlaceName" style without a no-print rule — model will draw answer text on the map`,
      );
    }

    // Uniqueness vs other map scripts
    if (filePath) {
      const selfTokens = promptTokenSet(prompt);
      const peers = loadPeerMapPrompts(filePath);
      for (const peer of peers) {
        const sim = jaccard(selfTokens, promptTokenSet(peer.prompt));
        if (sim >= 0.55) {
          errs.push(
            `${type}: imagePrompt too similar to ${peer.file} (≈${Math.round(sim * 100)}% token overlap) — ` +
              `write a new venue + layout + placement key; do not clone prompts`,
          );
        } else if (sim >= 0.4) {
          warns.push(
            `${type}: imagePrompt resembles ${peer.file} (≈${Math.round(sim * 100)}% overlap) — prefer a more distinct venue`,
          );
        }
        // Title must not collide — every map generation needs a distinct card name
        const t1 = norm(title);
        const t2 = norm(peer.title || "");
        if (t1 && t2 && t1 === t2) {
          errs.push(
            `${type}: title "${title}" already used by ${peer.file} — invent a new venue name`,
          );
        } else if (t1 && t2 && (t1.includes(t2) || t2.includes(t1)) && t1.length > 8 && t2.length > 8) {
          warns.push(`${type}: title "${title}" collides with ${peer.file} ("${peer.title}")`);
        }
      }
    }
  }

  // Items should be place names / short nouns, not "Label A" / "Location 1"
  for (const it of items) {
    const p = String(it.prompt || "").trim();
    if (!p) {
      errs.push(`${type}: item ${it.number} missing prompt (use place name from audio)`);
      continue;
    }
    if (/^(label|location|place|point|site)\s*[A-I0-9]/i.test(p) || /^[A-I]$/.test(p)) {
      errs.push(
        `${type}: item ${it.number} prompt "${p}" should be a place name (e.g. "Beehives"), not a letter/location stub`,
      );
    }
  }

  // Answers must be single letters from the choice set / map
  const letterSet = new Set(
    (choices.length ? choices.map((c) => String(c.label || "").toUpperCase()) : []).filter((L) =>
      /^[A-I]$/.test(L),
    ),
  );
  for (const it of items) {
    const a = answers[String(it.number)] ?? answers[it.number];
    if (a == null) continue;
    const letter = String(Array.isArray(a) ? a[0] : a)
      .trim()
      .toUpperCase();
    if (!/^[A-I]$/.test(letter)) {
      errs.push(`${type}: answer ${it.number} must be a single map letter A–I (got "${a}")`);
    } else if (letterSet.size && !letterSet.has(letter)) {
      errs.push(`${type}: answer ${it.number} ("${letter}") not in group.choices labels`);
    }
  }

  // Identity leak: Q1=A, Q2=B… with item text === choice text for that letter → free without audio
  // if the student ever sees both (UI no longer shows choice text, but still a weak author pattern).
  if (choices.length && items.length) {
    let identityMatches = 0;
    for (const it of items) {
      const a = String(answers[String(it.number)] ?? answers[it.number] ?? "")
        .trim()
        .toUpperCase();
      const ch = choices.find((c) => String(c.label || "").toUpperCase() === a);
      if (!ch) continue;
      const pn = norm(it.prompt);
      const cn = norm(ch.text);
      if (pn && cn && (pn === cn || pn.includes(cn) || cn.includes(pn))) identityMatches++;
    }
    if (identityMatches === items.length && items.length >= 4) {
      warns.push(
        `${type}: every answer letter’s choice text matches the item prompt — ` +
          `ensure image has letters only (no names) and audio places each feature; UI must not show a name word-bank`,
      );
    }
  }

  if (type === "map_labeling" && !(s.section === 2 || s.section === 1)) {
    warns.push(`${type}: usually Section 2 (monologue + plan); section=${s.section}`);
  }
}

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
  // Card titles must be distinct topics — not the same lecture opener every time
  const title = String(s.title || "");
  const context = String(s.context || "");
  if (/^a\s+university\s+lecture\b/i.test(title) || /^section\s+\d+\s*[-—].*university\s+lecture/i.test(title)) {
    errs.push(
      `title is too generic ("${title.slice(0, 60)}") — use a unique topic name (e.g. "The Invention of Velcro"), not "A university lecture…"`,
    );
  }
  if (/^section\s+\d+\s*[-—]\s*a\s+university\s+lecture/i.test(context)) {
    warns.push(
      `context starts with "Section N — a university lecture…" — cards used to show only that; prefer short topic title (e.g. "Discovery of Vitamins")`,
    );
  }

  // ── cast + turns ──
  //
  // A script declares WHO speaks; WHICH voice each of them gets is a rendering
  // decision, made when the audio is produced. Authoring used to bake a
  // provider's voice ids into every script, which meant the generator picked
  // the TTS provider — so a script written today could not be rendered with a
  // different one without editing every speaker first.
  //
  // `speakers` is the roster: a plain list of names. `voices` is the older,
  // still-valid form (speaker → voice id) and every existing script uses it;
  // where it is present the ids are still checked, so nothing already written
  // loses its guard. One of the two is required — a script with neither has no
  // cast, and its turns reference nobody.
  const voices = s.voices || {};
  const speakers = Array.isArray(s.speakers)
    ? s.speakers.map((x) => (typeof x === "string" ? x : x?.name)).filter(Boolean)
    : Object.keys(voices);
  if (!speakers.length) errs.push("no cast declared — needs `speakers` (names) or `voices`");
  for (const [sp, name] of Object.entries(voices)) {
    if (!voiceResolves(name)) errs.push(`voice "${name}" (speaker ${sp}) is not a Gemini voice or known legacy alias`);
  }
  const cast = new Set(speakers);
  const turns = s.turns || [];
  if (!turns.length) errs.push("no turns");
  for (let i = 0; i < turns.length; i++) {
    if (!turns[i].speaker || !cast.has(turns[i].speaker)) errs.push(`turn ${i} speaker "${turns[i].speaker}" not in the cast`);
    if (!String(turns[i].text || "").trim()) errs.push(`turn ${i} has empty text`);
  }
  // Optional per-turn delivery hint, rendered as a Fish S2 tag ("[uncertain] …").
  // Sparse on purpose: a tag on every line makes speakers sound acted.
  {
    const TONES = new Set(["happy","calm","confident","surprised","curious","uncertain","doubtful","confused","hesitant","relieved","apologetic","worried","amused","thoughtful","warm","friendly","excited","disappointed","sighing","chuckling","soft","emphasis","hurried","polite"]);
    const toned = turns.filter((t) => t.tone != null);
    for (const [i, t] of turns.entries()) {
      if (t.tone == null) continue;
      if (t.speaker === "Narrator") errs.push(`turn ${i}: the Narrator never takes a tone`);
      else if (!TONES.has(String(t.tone).toLowerCase())) errs.push(`turn ${i}: tone "${t.tone}" is not one of ${[...TONES].join(", ")}`);
      if (/\[[a-z -]+\]/i.test(String(t.text))) errs.push(`turn ${i}: put delivery in "tone", never as [tags] inside text (the transcript shows text verbatim)`);
    }
    const speaking = turns.filter((t) => t.speaker !== "Narrator").length;
    if (speaking && toned.length > Math.ceil(speaking / 5)) {
      warns.push(`${toned.length} toned turns of ${speaking} — keep "tone" to moments that need it (≤ 1 in 5)`);
    }
  }
  const transcript = turns.map((t) => t.text || "").join(" ");
  // Answers are heard in the dialogue, never in the Narrator's "questions 1 to 10"
  // boilerplate — exclude Narrator turns so that intro text can't false-match
  // (e.g. answer "ten" colliding with "questions one to ten") or skew ordering.
  const nonNarrTurns = turns.filter((t) => t.speaker !== "Narrator");
  const answerText = nonNarrTurns.map((t) => t.text || "").join(" ");
  // For counting how often an answer is spoken: drop digit-by-digit dictation
  // ("zero, seven, seven, zero…"), or an answer of "seven" is counted inside
  // every phone number and the drill can never pass.
  const DIGIT_WORD = "(?:zero|oh|nought|one|two|three|four|five|six|seven|eight|nine|double|\\d)";
  const countText = answerText.replace(new RegExp(`\\b${DIGIT_WORD}(?:\\s*,\\s*${DIGIT_WORD}){2,}\\b`, "gi"), " ");
  const nonNarrWords = answerText.split(/\s+/).filter(Boolean).length;
  const difficulty = ["easy", "medium", "hard"].includes(s.difficulty) ? s.difficulty : "easy";
  const scriptId = path.basename(file, ".json");
  // A `-v2` rewrite (`basedOn`) stands in the inventory where its original does.
  const inventoryId = s.basedOn || scriptId;
  const isBeginnerGate = difficulty === "easy" && !isLegacyEasyInventory(inventoryId);
  // Quality rules added after the Cambridge 14-19 study gate on this: brand-new
  // scripts must meet them, existing published/tracked inventory only warns.
  const isNewScript = !isLegacyEasyInventory(inventoryId);
  // --strict (used by the rewrite pipeline): a rewritten script is new work and
  // must meet every quality rule a brand-new script does. Length stays on the
  // legacy footing — the rewrite keeps each drill's existing duration.
  const qualityGate = isNewScript || STRICT;
  /** Per-answer spoken counts, for the script-level repetition nudge below. */
  const answerHits = [];

  // Brand-new easy scripts = IELTS beginner ~3 min. Git-tracked / published easy stay as-is.
  // medium = 5–6 min exam practice.
  if (difficulty === "easy") {
    if (isBeginnerGate) {
      if (nonNarrWords > 480) {
        errs.push(
          `easy: non-narrator transcript is ${nonNarrWords} words (max 480 for new beginner drills) — trim toward 320–420 or tag medium`,
        );
      } else if (nonNarrWords && nonNarrWords < 320) {
        warns.push(`easy: non-narrator only ${nonNarrWords} words — target 320–420 (~3 min)`);
      }
      if (s.section === 3 || s.section === 4) {
        errs.push(
          `easy: Section ${s.section} is too hard for IELTS beginners — tag medium (easy is S1 everyday, or a simple S2 tour)`,
        );
      }
    } else if (nonNarrWords > 1100) {
      errs.push(
        `easy: non-narrator transcript is ${nonNarrWords} words (max 1100) — trim toward 750–950 or tag medium`,
      );
    }
  } else if (difficulty === "medium") {
    if (nonNarrWords && nonNarrWords < 480) {
      warns.push(`medium: non-narrator only ${nonNarrWords} words — thin for a drill (target 560–740)`);
    }
  } else {
    if (nonNarrWords && nonNarrWords < 680) {
      warns.push(`hard: non-narrator only ${nonNarrWords} words — thin for 5–6 min`);
    }
    if (nonNarrWords > 1200) warns.push(`hard: non-narrator ${nonNarrWords} words — long`);
  }

  // Spelling / digit dictation pacing (hyphen letter-chains fail; comma form needs write gaps)
  checkSpellingPacing(turns, errs, warns);

  // Scene cues (sfxAfter → scripts/tts/sfx.mjs)
  checkSfxCues(s, turns, errs, warns);

  // ── drill / group ──
  const drill = s.drill || {};
  const groups = drill.groups || (drill.group ? [drill.group] : []);
  const answers = drill.answers || {};

  if (!groups.length) {
    errs.push("missing drill.group or drill.groups");
  }

  let expected = [];
  for (const g of groups) {
    const type = g.type;
    if (!type) {
      errs.push("missing group type");
      continue;
    }
    if (!ALLOWED_TYPES.has(type)) {
      errs.push(`group type "${type}" not a listening type`);
    }

    // Map/diagram: imagePrompt + anti-cheat structure (students must listen).
    // Pass file so imagePrompt uniqueness is checked against peer scripts.
    if (type === "map_labeling" || type === "diagram_labeling") {
      checkMapDiagramGroup(s, g, answers, type, errs, warns, file);
    }

    // Sentence completion prints a bold handout heading above the sentences, the
    // way the paper does. Every other completion type carries that title as the
    // first line of `context`; sentence completion has no context to hold it, so
    // it must set `group.title` or the drill renders headless.
    if (type === "sentence_completion") {
      const hasContextTitle = /\S/.test(String(g.context || ""));
      if (!String(g.title || "").trim() && !hasContextTitle) {
        errs.push(
          'sentence_completion: missing group.title — the paper prints a heading above the sentences (e.g. "Bird Sanctuary Tour")',
        );
      }
    }

    // Completion UI layout variety — stop every flow chart / summary looking identical.
    if (
      type === "flow_chart_completion" ||
      type === "table_completion" ||
      type === "note_completion" ||
      type === "form_completion" ||
      type === "summary_completion"
    ) {
      checkCompletionLayoutVariety(g, type, errs, warns, file);
    }

    const range = g.range;
    const items = g.items || [];
    if (!Array.isArray(range) || range.length !== 2) {
      errs.push("group.range must be [start,end]");
      continue;
    }
    const isMulti = type === "multiple_choice_multi";

    for (let n = range[0]; n <= range[1]; n++) expected.push(n);

    const rangeSize = range[1] - range[0] + 1;

    // New easy = beginner 4–5 Q. Published inventory may be longer.
    if (difficulty === "easy" && rangeSize > 5) {
      const msg = `easy: ${rangeSize} questions in range [${range[0]},${range[1]}] — max 5 for beginner drills (or tag medium)`;
      if (isBeginnerGate) errs.push(msg);
      else if (rangeSize > 10) {
        errs.push(`easy: ${rangeSize} questions in range [${range[0]},${range[1]}] — max 10`);
      } else {
        warns.push(`${msg} — existing inventory kept`);
      }
    }

    if (isBeginnerGate && HARDER_BEGINNER_TYPES.has(type)) {
      warns.push(
        `easy + ${type}: a stretch for beginners — prefer note/table/sentence/MC, or tag medium`,
      );
    }

    if (!isMulti) {
      for (const n of expected.filter(num => num >= range[0] && num <= range[1])) {
        if (!(String(n) in answers)) errs.push(`answer ${n} missing`);
      }
      if (items.length && items.length !== rangeSize) {
        errs.push(`items(${items.length}) != range size(${rangeSize})`);
      }
    }

    // ── letter-key balance ── a student who notices "it's usually A" stops listening.
    {
      const letters = Object.values(answers).flat().map((a) => String(a).trim().toUpperCase()).filter((a) => /^[A-H]$/.test(a));
      if (letters.length >= 4 && type !== "map_labeling" && type !== "diagram_labeling") {
        const tally = {};
        for (const l of letters) tally[l] = (tally[l] || 0) + 1;
        const [top, n] = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
        if (n > letters.length / 2) {
          (STRICT ? errs : warns).push(`answer key leans on ${top} (${n} of ${letters.length}) — spread the correct letters so no letter is the key for more than half`);
        }
      }
    }

    // ── per-type answer validity ──
    if (type === "multiple_choice") {
      for (const it of items) {
        const labels = new Set((it.options || []).map((o) => norm(o.label)));
        const a = answers[it.number];
        if (a != null && !labels.has(norm(a))) {
          errs.push(`answer ${it.number} ("${a}") not in item options ${[...labels].join("/").toUpperCase()}`);
        }
        // Easy: keep options short and scannable
        if (difficulty === "easy") {
          for (const o of it.options || []) {
            const ow = wordCount(o.text || "");
            const cap = isBeginnerGate ? 10 : 14;
            const target = isBeginnerGate ? "4–8" : "6–12";
            if (ow > cap) {
              warns.push(
                `easy MC Q${it.number} option ${o.label} is ${ow} words — target ${target} for beginner drills`,
              );
            }
          }
        }
      }
    } else if (isMulti) {
      const labels = new Set((g.choices || []).map((c) => norm(c.label)));
      for (let n = range[0]; n <= range[1]; n++) {
        const a = answers[String(n)];
        if (a == null) {
          errs.push(`answer ${n} missing for multi-select`);
          continue;
        }
        const arr = Array.isArray(a) ? a : [a];
        if (arr.length < 2) errs.push(`answer ${n} must list ≥2 letters for multi-select`);
        for (const one of arr) if (!labels.has(norm(one))) errs.push(`answer ${n} ("${one}") not in group.choices`);
      }
    } else if (FROM_TRANSCRIPT.has(type)) {
      const tNorm = norm(answerText);
      const tDigits = answerText.replace(/[^\d]/g, "");
      const spoken = spokenNumbers(answerText);
      for (let n = range[0]; n <= range[1]; n++) {
        const v = answers[String(n)];
        if (v == null) continue;
        const vals = Array.isArray(v) ? v : [v];
        // text confirmation: at least one variant spoken verbatim
        const textHit = vals.some((one) => tNorm.includes(norm(one)));
        if (!textHit) {
          // numeric fallback: a digit-bearing variant whose number is spoken
          const numerics = vals.filter(hasDigit).map(digitsOf).filter(Boolean);
          const numHit = numerics.some((d) => spoken.has(d) || (d && tDigits.includes(d)));
          if (numerics.length && numHit) {
            warns.push(`answer ${n} ("${vals.join('" / "')}") not verbatim but the number is spoken — confirm it's the right value`);
          } else {
            errs.push(`answer ${n} ("${vals.join('" / "')}") is never spoken in the transcript`);
          }
        }
        // word-limit: at least one variant must be writable within the limit
        const max = wordLimitMax(g.wordLimit);
        if (max != null && !vals.some((one) => wordCount(one) <= max)) {
          errs.push(`answer ${n} ("${vals.join('" / "')}") exceeds the word limit (${g.wordLimit})`);
        }

        // How many times the answer is spoken — graded by difficulty.
        //
        // Real Cambridge says each completion answer ONCE (93% of official
        // answers, measured across Cambridge 14-19). Repeating it three or four
        // times is the loudest "this was generated" tell and it removes the
        // difficulty, so over-repetition is an ERROR, not a style note.
        //   easy   -> once, with a short echo on 3–4 answers (a third of them)
        //   medium -> exactly 1   hard -> exactly 1
        // Codes dictated digit-by-digit (phones, postcodes, refs) use the
        // last-few-digits confirm pattern instead, so they are exempt.
        if (type !== "map_labeling" && type !== "diagram_labeling") {
          const letterOnly = vals.every((one) => /^[A-Ha-h]$/.test(String(one).trim()));
          const looksLikeCode = vals.some(
            (one) => /\d{4,}/.test(String(one)) || /[A-Z]{1,2}\d/i.test(String(one)),
          );
          if (!letterOnly && !looksLikeCode) {
            let bestHits = 0;
            for (const one of vals) {
              const raw = String(one).trim();
              if (!raw || wordCount(raw) > 3) continue;
              const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const hits = (countText.match(new RegExp(`\\b${escaped}\\b`, "gi")) || []).length;
              if (hits > bestHits) bestHits = hits;
              if (hasDigit(raw)) {
                const d = digitsOf(raw);
                if (d) {
                  // Bounded, so the answer "4" is not counted inside a postcode ("NR4") or a longer number.
                  const digitHits = (countText.match(new RegExp(`(?<![A-Za-z0-9])${d}(?![A-Za-z0-9])`, "g")) || []).length;
                  if (digitHits > bestHits) bestHits = digitHits;
                }
              }
            }
            // This is a practice app, not the exam. Cambridge says an answer once
            // (92.7% of official answers), but easy and medium are allowed to be
            // kinder than that — the problem being fixed here is the 4-6x
            // repetition that made scripts read as generated, not a second
            // mention that helps a learner catch the word.
            //
            //   easy   target 1 (echo 3–4 of them), free up to 3, ERROR at 4+
            //   medium target 1, free up to 2, ERROR at 3+
            //   hard   target 1, free up to 2, ERROR at 3+   (exam-real)
            // Easy used to echo EVERY answer ("Flat — thanks." / "Accountant —
            // thank you." ten times over); a learner hears the pattern by the
            // third question and it reads as generated. Which answers get the
            // echo is the writer's call — the script-level average below keeps
            // it to about a third.
            // The "free" headroom exists for incidental hits (answer "library" vs
            // "a notice in the library"), not for a state → echo → confirm chain.
            const ceiling = difficulty === "easy" ? 3 : 2;
            const label = `answer ${n} ("${vals.join('" / "')}")`;
            answerHits.push(bestHits);
            if (bestHits > ceiling) {
              const msg =
                `${difficulty}: ${label} is spoken ${bestHits}x — at most ${ceiling}x. ` +
                `Repeating an answer four or five times is the loudest generated-script tell; ` +
                `state it, let one speaker react, move on.`;
              (qualityGate ? errs : warns).push(msg);
            }
          }
        }
      }

    }
  }

  // ── answers revealed in ascending spoken order (the hard IELTS rule) ──────
  //
  // "The questions are in the same order as the information in the recording"
  // (ielts.org). Unlike Reading, where several types are explicitly unordered,
  // this holds for EVERY listening type — which is why the check runs over the
  // whole script here rather than inside the completion branch it used to live
  // in. Multiple choice, matching and map labelling were never order-checked at
  // all before; 180 letter-answer groups shipped unverified.
  //
  // The test is "does an ascending reading EXIST", not "is the first occurrence
  // of each answer ascending". That distinction is the whole check: run over
  // this corpus, first-occurrence matching flags 184 of 467 scripts and every
  // single one is a false positive — an answer like "ten" matching inside
  // "questions one to ten", or a place name mentioned in passing before the
  // question that turns on it. Greedy earliest-occurrence-after-the-previous
  // flags 0 of 467, which is the true figure.
  {
    const T = norm(answerText);
    const STOP = new Set(
      "the a an and or of to in for on at is are was were be been with that this it as by from you your we they not but if then than so all any one two three".split(" "),
    );
    const occurrencesOf = (needle) => {
      const out = [];
      const n = norm(needle);
      if (!n || !T) return out;
      let i = T.indexOf(n);
      while (i >= 0) { out.push(i); i = T.indexOf(n, i + 1); }
      return out;
    };

    const seq = [];
    for (const g of groups) {
      const [lo, hi] = Array.isArray(g.range) ? g.range : [];
      if (lo == null) continue;
      const items = g.items || [];
      for (let n = lo; n <= hi; n++) {
        const v = answers[String(n)];
        if (v == null) continue;
        const vals = Array.isArray(v) ? v : [v];
        let occ = [];
        let exact = false;
        if (FROM_TRANSCRIPT.has(g.type) && g.type !== "map_labeling" && g.type !== "diagram_labeling") {
          // The key is spoken verbatim — the strongest anchor there is.
          occ = [...new Set(vals.flatMap(occurrencesOf))].sort((a, b) => a - b);
          exact = occ.length > 0;
        } else {
          // A letter answer names no spoken words, so anchor on the text of the
          // option it points at. Content words only: an option sharing "the
          // museum" with three others locates nothing.
          const item = items.find((it) => String(it.number) === String(n));
          const pool = item?.options || g.choices || [];
          const hits = [];
          for (const one of vals) {
            const opt = pool.find(
              (o) => String(o.label).toUpperCase() === String(one).trim().toUpperCase(),
            );
            for (const w of norm(opt?.text || "")
              .replace(/[^a-z0-9' ]+/g, " ")
              .split(/\s+/)
              .filter((w) => w.length >= 5 && !STOP.has(w)))
              hits.push(...occurrencesOf(w));
          }
          occ = [...new Set(hits)].sort((a, b) => a - b);
        }
        if (occ.length) seq.push({ n, occ, exact, type: g.type });
      }
    }

    if (seq.length >= 4) {
      let prev = -1, firstBad = null;
      for (const q of seq) {
        // >= not > : two questions may be settled by the same turn, so the
        // rule is non-decreasing, not strictly increasing.
        const next = q.occ.find((p) => p >= prev);
        if (next === undefined) { firstBad = q; break; }
        prev = next;
      }
      if (firstBad) {
        const msg =
          `Q${firstBad.n} (${firstBad.type}) is answered earlier in the recording than a question before it — ` +
          `official: "the questions are in the same order as the information in the recording". ` +
          `Move the turn that gives it, or renumber the questions to match the script.`;
        // Only fail on exact anchors. A letter answer is located by the words of
        // its option, which can legitimately appear early for another reason, so
        // that reading is reported for a human rather than trusted.
        if (seq.every((q) => q.exact)) (qualityGate ? errs : warns).push(msg);
        else warns.push(`${msg} (located via option wording — confirm against the script)`);
      }
    }
  }

  if (!Object.keys(answers).length) errs.push("no answers");
  for (const [k, v] of Object.entries(answers)) {
    const empty = v === "" || v == null || (Array.isArray(v) && v.filter((x) => String(x).trim()).length === 0);
    if (empty) errs.push(`answer ${k} is empty`);
  }

  // ── traps heuristic ──
  // Spelled-out trap must be comma-space form only — hyphen chains are ERRORs above,
  // not a successful trap signal.
  const trapSignals = [
    /\b(sorry|actually|no,|i mean|let me correct|rather|on second thought)\b/i, // self-correction
    COMMA_SPELL_RE,                                                              // spelled-out word (B, R, E, N…)
    /\bnot\b.+\b(it'?s|but)\b/i,                                                 // rejected distractor
  ];
  // A drill can stay under the per-answer ceiling and still repeat everything
  // (every answer stated, echoed and confirmed = 3x across the board). That is
  // the pattern learners notice, so it is an ERROR for new scripts.
  //
  // Easy aims for ~1.35x — each answer said once, a short echo on 3–4 of ten —
  // and allows up to 1.6x, which is still well short of "every answer echoed"
  // (2.0x). An easy script with no echo at all is only a warning: it is exam-real,
  // just less kind than easy is meant to be.
  if (answerHits.length >= 3) {
    const avg = answerHits.reduce((a, b) => a + b, 0) / answerHits.length;
    const [target, ceiling] = difficulty === "easy" ? [1.35, 1.6] : [1, 1.4];
    if (avg > ceiling) {
      (qualityGate ? errs : warns).push(
        `answers are repeated ${avg.toFixed(1)}x on average (target ~${target}x for ${difficulty}) — ` +
          (difficulty === "easy"
            ? `echo only 3–4 answers and say the rest once; echoing every answer is a pattern learners hear`
            : `real IELTS says each answer about once; trim the extra echoes`),
      );
    } else if (difficulty === "easy" && answerHits.length >= 4 && avg < 1.1) {
      warns.push(
        `easy: no answer is echoed (${avg.toFixed(1)}x on average) — give 3–4 of them a short reaction ("Thursday — got it.")`,
      );
    }
  }

  // ── Length band — a drill is not a mock section, and not a snippet ────────
  //
  // Both ends are errors. Enforcing only the ceiling made scripts collapse to
  // 1:28; enforcing only the floor made them pad to 7:02. The retry loop reacts
  // to errors, so a drill needs a floor AND a ceiling to land in the band.
  //
  // Measured as playing time the way the pipeline does it — 2.2 words/sec plus
  // inter-turn gaps plus the intro — because that is what the student sits through.
  //     easy   2:15 – 4:00   (aim ~3:00)
  //     medium 4:00 – 6:00   (aim ~5:00)
  {
    const gapSec = turns.reduce((n, t) => n + (Number(t.gapAfterMs) || 350) / 1000, 0);
    const estSec = Math.round(nonNarrWords / 2.2 + gapSec + 8);
    const mmss = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`;
    const floor = difficulty === "easy" ? 135 : 240;
    const ceiling = difficulty === "easy" ? 240 : 360;
    if (estSec > ceiling) {
      (isNewScript ? errs : warns).push(
        `${difficulty}: drill runs about ${mmss(estSec)} — over the ${mmss(ceiling)} ceiling. ` +
          `A drill is one practice unit, not a mock section; cut turns, do not cut answers`,
      );
    } else if (estSec < floor) {
      (isNewScript ? errs : warns).push(
        `${difficulty}: drill runs about ${mmss(estSec)} — under the ${mmss(floor)} floor. ` +
          `Too thin to practise with; add conversation and detail, not more questions`,
      );
    } else if (estSec > ceiling - 30) {
      warns.push(`${difficulty}: drill runs about ${mmss(estSec)} — close to the ${mmss(ceiling)} ceiling`);
    } else if (estSec < floor + 30) {
      warns.push(`${difficulty}: drill runs about ${mmss(estSec)} — close to the ${mmss(floor)} floor`);
    }
  }

  // ── Speech texture — does this sound spoken, or written? ──────────────────
  //
  // Baselines measured across Cambridge 14-19 (96 official sections, 34k spoken
  // words) against our generated inventory:
  //     contractions   official 50.3 / 1000 words   ours was  6.6
  //     short replies  official 13% of turns        ours was  2%
  //     hedging        official 45.7 / 10k words    ours was  2.7
  //     gush words     official  8.8 / 10k words    ours was 24.1
  // Thresholds sit well below the official figure so a good script passes
  // comfortably and only prose-in-disguise trips them.
  if (nonNarrWords >= 120) {
    const contractions = (answerText.match(/\b[A-Za-z]+['\u2019](?:s|t|re|ve|ll|d|m)\b/g) || []).length;
    const per1000 = (1000 * contractions) / nonNarrWords;
    if (per1000 < 18) {
      const msg =
        `speech reads as written prose — ${per1000.toFixed(1)} contractions per 1000 words ` +
        `(real IELTS ~50, floor 18). Use I'm / that's / we'll / don't instead of ` +
        `"I am phoning", "That is fine", "I will pay"`;
      (qualityGate ? errs : warns).push(msg);
    } else if (per1000 < 28) {
      warns.push(`only ${per1000.toFixed(1)} contractions per 1000 words — real IELTS speech runs ~50`);
    }

    // Uncontracted formal forms in dialogue are the specific offenders.
    const stiff = (answerText.match(/\b(?:I am|that is|it is|I will|we will|you are|do not|does not|cannot|I have|we have)\b/g) || []).length;
    if (1000 * stiff / nonNarrWords > 12) {
      (STRICT ? errs : warns).push(
        `${stiff} uncontracted forms ("I am", "that is", "I will") — contract them unless the speaker is emphasising`,
      );
    }

    // Real conversations breathe: about one turn in eight is a short reply.
    // A lecture or tour (one speaker) has no one to reply to — skip it there.
    const talkers = new Set(nonNarrTurns.map((t) => t.speaker));
    if (nonNarrTurns.length >= 12 && talkers.size >= 2) {
      const short = nonNarrTurns.filter(
        (t) => String(t.text || "").trim().split(/\s+/).filter(Boolean).length <= 4,
      ).length;
      const pct = (100 * short) / nonNarrTurns.length;
      if (pct < 5) {
        (STRICT ? errs : warns).push(
          `only ${pct.toFixed(0)}% of turns are short replies (real IELTS ~13%) — ` +
            `add "Right.", "Sure.", "Oh, lovely.", "Sorry?"`,
        );
      }
    }

    // Nobody in a real recording is certain about everything.
    const hedges = (answerText.match(/\b(?:I think|I'?m not sure|maybe|probably|perhaps|presumably|I suppose|I'?d say|sort of|kind of|roughly|something like|or so|a bit|quite a|more or less|I guess)\b/gi) || []).length;
    if (hedges === 0) {
      (STRICT ? errs : warns).push('no hedging anywhere ("I think", "maybe", "about") — every speaker sounds scripted');
    }

    // Over-enthusiasm is a generated-script signature.
    const gush = (answerText.match(/\b(?:perfect|wonderful|excellent|fantastic|brilliant)\b/gi) || []).length;
    if (gush > 2) {
      (STRICT ? errs : warns).push(
        `${gush}x "perfect/wonderful/excellent/fantastic/brilliant" — real IELTS uses these sparingly, keep to 2`,
      );
    }

    // Staff narrating their own paperwork never happens in real recordings.
    const adminNarration = (answerText.match(/\blet me (?:mark|log|put you down|note|record) \b/gi) || []).length;
    if (adminNarration) {
      (STRICT ? errs : warns).push(`${adminNarration}x admin narration ("Let me mark you down…") — real staff just say "Right, beginners."`);
    }
  }

  const hasTranscriptTarget = groups.some(g => FROM_TRANSCRIPT.has(g.type) || g.type === "multiple_choice");
  if (hasTranscriptTarget) {
    const trapCount = trapSignals.filter((re) => re.test(transcript)).length;
    if (trapCount === 0) {
      warns.push(
        difficulty === "easy"
          ? "no listening traps detected — 0 is OK on beginner easy; one obvious self-correction is nicer"
          : "no listening traps detected (self-correction / spelled-out / rejected option)",
      );
    } else if (difficulty === "easy" && trapCount > (isBeginnerGate ? 2 : 3)) {
      warns.push(`easy: ${trapCount} trap signals — keep to ${isBeginnerGate ? "0–1" : "1–2"} so the drill stays light`);
    }
  }

  return { errs, warns };
}

// ── collect files ──
let args = process.argv.slice(2).filter((a) => a !== "--strict");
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
