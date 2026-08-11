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
 *   - difficulty=easy hard limits: ≤5 questions, ≤750 non-narrator words (≈4+ min),
 *     completion answers spoken twice (short-but-fun practice drills)
 *
 * Usage:
 *   node scripts/tts/validate.mjs <id|file.json> [more ...]
 *   node scripts/tts/validate.mjs            # validates every script in the dir
 *
 * Exit 0 = all valid, 1 = at least one ERROR (so it can gate tts:synth).
 */
import fs from "node:fs";
import path from "node:path";
import {
  FLOW_CHART_LAYOUTS,
  TABLE_LAYOUTS,
  NOTE_LAYOUTS,
  SUMMARY_LAYOUTS,
  classifyGroupLayout,
  layoutVarietyVerdict,
  loadPeerLayoutCounts,
} from "../lib/context-layout.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const DIR = path.join(ROOT, "src/data/tts/scripts");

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

// ── number-word → digit helpers (for numeric answer confirmation) ───────────
const ONES = { zero:0, oh:0, o:0, nought:0, one:1, two:2, three:3, four:4, five:5,
  six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13,
  fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19 };
const TENS = { twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };

// Build the set of numbers SPOKEN in the transcript, as canonical digit strings.
function spokenNumbers(transcript) {
  const out = new Set();
  const lc = transcript.toLowerCase();

  // 1) plain digit runs already written in the transcript
  for (const m of lc.matchAll(/\d[\d.:]*/g)) out.add(m[0].replace(/[^\d]/g, ""));

  // 2) clock times spoken in words → HMM canonical (e.g. "six thirty" → 630)
  const hour = "(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
  const toMin = (w) => ({ thirty:"30", fifteen:"15", "forty-five":"45", "forty five":"45", "o'clock":"00", oclock:"00" }[w] ?? null);
  for (const m of lc.matchAll(new RegExp(`${hour}\\s+(thirty|fifteen|forty-five|forty five|o'clock|oclock)`, "g"))) {
    const h = ONES[m[1]], mm = toMin(m[2]); if (h && mm) out.add(`${h}${mm}`);
  }
  for (const m of lc.matchAll(new RegExp(`half past ${hour}`, "g"))) out.add(`${ONES[m[1]]}30`);
  for (const m of lc.matchAll(new RegExp(`quarter past ${hour}`, "g"))) out.add(`${ONES[m[1]]}15`);
  for (const m of lc.matchAll(new RegExp(`quarter to ${hour}`, "g"))) { const h = ONES[m[1]] - 1; out.add(`${h <= 0 ? 12 : h}45`); }

  // 3) cardinal number words → integer (handles tens-units, hundreds, "and")
  const toks = lc.replace(/[^a-z\s-]/g, " ").split(/[\s-]+/).filter(Boolean);
  let cur = 0, run = 0, active = false;
  const flush = () => { if (active) { out.add(String(cur + run)); cur = 0; run = 0; active = false; } };
  for (const t of toks) {
    if (t in ONES) { run += ONES[t]; active = true; }
    else if (t in TENS) { run += TENS[t]; active = true; }
    else if (t === "hundred") { run = (run || 1) * 100; cur += run; run = 0; active = true; }
    else if (t === "thousand") { cur = (cur + run || 1) * 1000; run = 0; active = true; }
    else if (t === "and" && active) { /* keep accumulating */ }
    else flush();
  }
  flush();
  return out;
}

// Canonical digit form of an answer ("6.30"→"630", "20%"→"20", "£180"→"180").
const digitsOf = (s) => String(s).replace(/[^\d]/g, "");
const hasDigit = (s) => /\d/.test(String(s));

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
  /\b(spell|spelling|go through it|how do you (write|spell)|could you (spell|go through)|last (two|three|few) letters|was that [A-Z]|double [A-Z]|at the end|did that start|give me the last)\b/i;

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
              if (mine === p || mine.includes(p) || p.includes(mine)) {
                errs.push(
                  `${label}: re-spells letters already spelled in turn ${j} (${turns[j].speaker}) — ` +
                    `spell ONCE only, then confirm the spoken name (e.g. "Fairchild — thank you"). ` +
                    `Re-spelling the letter chain makes the blank too easy. Digit read-backs are OK; letter re-spells are not.`,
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

  // Published drills live in episodes.json — variety ERROR only gates NEW ids
  // so re-validating the existing inventory does not mass-fail.
  const scriptId = path.basename(filePath, ".json");
  const isNew = !isListeningDrillPublished(scriptId);

  const verdict = layoutVarietyVerdict(classified.kind, classified.layout, peers, allowed, {
    isNew,
  });
  if (!verdict) return;
  if (verdict.level === "error") errs.push(verdict.message);
  else warns.push(verdict.message);
}

/** True when this script id already has a wired episodes.json entry. */
function isListeningDrillPublished(scriptId) {
  const episodesPath = path.join(ROOT, "src/data/tts/episodes.json");
  try {
    const eps = JSON.parse(fs.readFileSync(episodesPath, "utf8"));
    if (!Array.isArray(eps)) return false;
    return eps.some((e) => e && (e.id === scriptId || e.scriptId === scriptId));
  } catch {
    return false;
  }
}

/** Other map/diagram imagePrompts in the scripts folder (for uniqueness). */
function loadPeerMapPrompts(selfPath) {
  const dir = path.dirname(selfPath);
  const peers = [];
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

  // ── voices + turns ──
  const voices = s.voices || {};
  if (!Object.keys(voices).length) errs.push("no voices declared");
  for (const [sp, name] of Object.entries(voices)) {
    if (!voiceResolves(name)) errs.push(`voice "${name}" (speaker ${sp}) is not a Gemini voice or known legacy alias`);
  }
  const turns = s.turns || [];
  if (!turns.length) errs.push("no turns");
  for (let i = 0; i < turns.length; i++) {
    if (!turns[i].speaker || !(turns[i].speaker in voices)) errs.push(`turn ${i} speaker "${turns[i].speaker}" not in voices`);
    if (!String(turns[i].text || "").trim()) errs.push(`turn ${i} has empty text`);
  }
  const transcript = turns.map((t) => t.text || "").join(" ");
  // Answers are heard in the dialogue, never in the Narrator's "questions 1 to 10"
  // boilerplate — exclude Narrator turns so that intro text can't false-match
  // (e.g. answer "ten" colliding with "questions one to ten") or skew ordering.
  const nonNarrTurns = turns.filter((t) => t.speaker !== "Narrator");
  const answerText = nonNarrTurns.map((t) => t.text || "").join(" ");
  const words = transcript.split(/\s+/).filter(Boolean).length;
  const nonNarrWords = answerText.split(/\s+/).filter(Boolean).length;
  const difficulty = ["easy", "medium", "hard"].includes(s.difficulty) ? s.difficulty : "easy";

  // Length targets are difficulty-aware. Easy drills target ~4+ minutes with IELTS dictation craft.
  if (difficulty === "easy") {
    if (nonNarrWords > 750) {
      errs.push(
        `easy: non-narrator transcript is ${nonNarrWords} words (max 750) — shorten the scene or tag medium`,
      );
    } else if (nonNarrWords > 700) {
      warns.push(`easy: non-narrator ${nonNarrWords} words — target 520–680 for ≈4+ min`);
    } else if (nonNarrWords && nonNarrWords < 480) {
      warns.push(`easy: non-narrator only ${nonNarrWords} words — may feel thin (target 520–680 to achieve ≥4:00)`);
    }
  } else if (difficulty === "medium") {
    if (words && words < 320) warns.push(`medium: transcript is ${words} words — thin (target ~350–500)`);
    if (words > 650) warns.push(`medium: transcript is ${words} words — long (consider hard or trim)`);
  } else {
    if (words && words < 400) warns.push(`hard: transcript is ${words} words — thin (target ~450–650)`);
    if (words > 800) warns.push(`hard: transcript is ${words} words — long`);
  }

  // Spelling / digit dictation pacing (hyphen letter-chains fail; comma form needs write gaps)
  checkSpellingPacing(turns, errs, warns);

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

    // Easy hard limit: mini-drills stay short (multi "Which TWO" is range size 2 — fine).
    if (difficulty === "easy" && rangeSize > 5) {
      errs.push(
        `easy: ${rangeSize} questions in range [${range[0]},${range[1]}] — max 5 (or retag difficulty medium)`,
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
            if (ow > 14) {
              warns.push(
                `easy MC Q${it.number} option ${o.label} is ${ow} words — target 6–12 for short fun drills`,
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

        // Easy: each completion answer should be heard twice (state + echo/confirm).
        // Skip pure letter answers (maps) and multi-word phrases longer than 3 words
        // (hard to double-echo cleanly). Numeric-only uses digit / word forms.
        if (difficulty === "easy" && type !== "map_labeling" && type !== "diagram_labeling") {
          const letterOnly = vals.every((one) => /^[A-Ha-h]$/.test(String(one).trim()));
          if (!letterOnly) {
            let bestHits = 0;
            for (const one of vals) {
              const raw = String(one).trim();
              if (!raw || wordCount(raw) > 3) continue;
              // Count whole-token occurrences in non-narrator text (case-insensitive).
              const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const re = new RegExp(`\\b${escaped}\\b`, "gi");
              const hits = (answerText.match(re) || []).length;
              if (hits > bestHits) bestHits = hits;
              // Numeric: also count digit form occurrences
              if (hasDigit(raw)) {
                const d = digitsOf(raw);
                if (d) {
                  const digitHits = (answerText.match(new RegExp(d.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length;
                  if (digitHits > bestHits) bestHits = digitHits;
                }
              }
            }
            if (bestHits === 1) {
              errs.push(
                `easy: answer ${n} ("${vals.join('" / "')}") is spoken only once — say it twice (state + echo) or retag medium`,
              );
            }
          }
        }
      }

      // ── answers revealed in ascending spoken order (hard IELTS rule) ──
      let prevPos = -1, ordered = true;
      for (const n of expected) {
        const v = answers[String(n)]; if (v == null) continue;
        const vals = Array.isArray(v) ? v : [v];
        const positions = vals.map((one) => tNorm.indexOf(norm(one))).filter((p) => p >= 0);
        if (!positions.length) continue; // numeric-only; skip ordering
        const pos = Math.min(...positions);
        if (pos < prevPos) ordered = false;
        prevPos = Math.max(prevPos, pos);
      }
      if (!ordered) warns.push("answers may not be revealed in ascending order (check spoken sequence)");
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
  const hasTranscriptTarget = groups.some(g => FROM_TRANSCRIPT.has(g.type) || g.type === "multiple_choice");
  if (hasTranscriptTarget) {
    const trapCount = trapSignals.filter((re) => re.test(transcript)).length;
    if (trapCount === 0) {
      warns.push(
        difficulty === "easy"
          ? "no listening traps detected — easy drills still want 1–2 fun ones (self-correction / rejected option)"
          : "no listening traps detected (self-correction / spelled-out / rejected option)",
      );
    } else if (difficulty === "easy" && trapCount > 3) {
      warns.push(`easy: ${trapCount} trap signals — keep to 1–2 fun traps so the drill stays light`);
    }
  }

  return { errs, warns };
}

// ── collect files ──
let args = process.argv.slice(2);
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
