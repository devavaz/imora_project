#!/usr/bin/env node
/**
 * Rewrite an existing listening drill script via agy CLI — expand transcript,
 * diversify blanks, fix IELTS spelling, re-synth + upload. Keeps the same id.
 *
 *   node scripts/tts/rewrite.mjs s1-tool-library-membership
 *   node scripts/tts/rewrite.mjs s1-tool-library-membership --provider=fish
 *   node scripts/tts/rewrite.mjs s1-tool-library-membership --dry
 *   node scripts/tts/rewrite.mjs s1-tool-library-membership --no-synth
 *   node scripts/tts/rewrite.mjs s1-tool-library-membership --profile='{"brief":"..."}'
 */
import { readFileSync, writeFileSync, existsSync, unlinkSync, rmSync, mkdirSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { runCoursesCli, coursesCliName } from "../courses/cli.mjs";
import { withLock } from "./lock.mjs";
import { lengthErrors, nonNarrWords, estimateDurationSec } from "./script-length.mjs";
import { EPISODES_DIR, loadEpisode, loadEpisodes, saveEpisodes } from "../lib/tts-episodes.mjs";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");

// GEMINI_API_KEY for COURSES_CLI=gemini-api. Same order as synth.mjs: .env,
// then .env.local wins; anything already in the shell env wins over both.
const SHELL_ENV_KEYS = new Set(Object.keys(process.env));
for (const file of [".env", ".env.local"]) {
  try {
    for (const line of readFileSync(join(ROOT, file), "utf-8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#") || !t.includes("=")) continue;
      const k = t.slice(0, t.indexOf("=")).trim();
      let v = t.slice(t.indexOf("=") + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (!SHELL_ENV_KEYS.has(k)) process.env[k] = v;
    }
  } catch {
    /* no such file */
  }
}
const AGENT_PATH = join(HERE, "AGENT.md");
const QUEUE_PATH = join(HERE, "s1-note-fish-queue.json");

/** Episode/manifest id → script file id (strip -kokoro, polly- prefix, etc.) */
function resolveScriptId(rawId) {
  const candidates = [
    rawId,
    rawId.replace(/-kokoro$/, ""),
    rawId.replace(/^polly-/, "s1-"),
    rawId.replace(/^tts-/, ""),
  ];
  for (const c of [...new Set(candidates)]) {
    if (existsSync(join(SCRIPTS_DIR, `${c}.json`))) return c;
  }
  return rawId;
}

function argVal(k) {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : "";
}

const rawArg = process.argv.find(
  (a) => !a.startsWith("-") && !a.endsWith(".mjs") && !a.includes("/"),
);
const dry = process.argv.includes("--dry");
const noSynthFlag = process.argv.includes("--no-synth");
const forceBeginner = process.argv.includes("--beginner");
// --quality: the 2026-09 corpus pass. Keeps each drill's current length (durations
// were already right), validates with --strict, feeds the script's own validator
// findings back to the author, bumps rev, and never touches the live episode.
const qualityPass = process.argv.includes("--quality");
// COURSES_CLI=gemini-api: author through the Gemini REST API with the repo's
// GEMINI_API_KEY instead of a CLI subscription. --model picks the model.
const GEMINI_API = (process.env.COURSES_CLI || "").toLowerCase() === "gemini-api";
const authorModel =
  argVal("model") || process.env.REWRITE_MODEL || (GEMINI_API ? "gemini-3.8-flash" : "");
const authorName = GEMINI_API ? "Gemini API" : coursesCliName();
// --as=<new-id>: write the rewrite as a NEW drill next to the original, which is
// never modified. Owner, 2026-09-26: "do not delete old ones … add new ones
// with new label". Audio for it is made from the admin console, like --quality.
const asId = argVal("as");
// Audio for the quality pass is made from the admin console, not here.
const noSynth = noSynthFlag || qualityPass || Boolean(asId);
const provider = (argVal("provider") || process.env.TTS_PROVIDER || "fish").toLowerCase();
const maxAttempts = 6;

if (!rawArg || rawArg === "rewrite.mjs") {
  console.error(
    "Usage: node scripts/tts/rewrite.mjs <script-id> [--provider=fish|kokoro|gemini] [--dry] [--no-synth] [--beginner] [--profile='{...}']",
  );
  process.exit(1);
}
const id = resolveScriptId(rawArg);
if (id !== rawArg) console.log(`  (resolved ${rawArg} → ${id})`);

const scriptPath = join(SCRIPTS_DIR, `${id}.json`);
if (!existsSync(scriptPath)) {
  console.error(`✗ No script at ${scriptPath}`);
  process.exit(1);
}
// Where the rewrite lands: the original file, or a new drill under --as.
const outId = asId || id;
const outPath = join(SCRIPTS_DIR, `${outId}.json`);
if (asId && existsSync(outPath)) {
  console.error(`✗ ${outId}.json already exists — not overwriting it`);
  process.exit(1);
}

/** Optional diversity profile from --profile= JSON or s1-note-fish-queue.json */
function loadProfile() {
  const inline = argVal("profile");
  if (inline) {
    try {
      return JSON.parse(inline);
    } catch {
      console.error("✗ --profile must be JSON");
      process.exit(1);
    }
  }
  if (existsSync(QUEUE_PATH)) {
    try {
      const q = JSON.parse(readFileSync(QUEUE_PATH, "utf8"));
      return (q.items || []).find((x) => x.id === id || x.id === rawArg) || null;
    } catch {
      return null;
    }
  }
  return null;
}

const profile = loadProfile();
const originalText = readFileSync(scriptPath, "utf8");
const existing = JSON.parse(originalText);
const AGENT = readFileSync(AGENT_PATH, "utf8");
const currentQ =
  existing.drill?.group?.range?.[1] - existing.drill?.group?.range?.[0] + 1 || 5;
const qType = existing.drill?.group?.type || "note_completion";

function targetQuestionCount(script) {
  const type = script.drill?.group?.type || "";
  const range = script.drill?.group?.range;
  const current = range ? range[1] - range[0] + 1 : currentQ;
  if (forceBeginner) {
    if (type === "multiple_choice_multi") return 2;
    if (type === "map_labeling" || type === "diagram_labeling") return 5;
    if (current <= 5) return Math.max(4, current);
    return 5;
  }
  if (type === "multiple_choice_multi") return current; // "Which TWO" stays 2
  if (type === "map_labeling" || type === "diagram_labeling") return Math.max(5, Math.min(6, current));
  if (script.section === 4) return Math.min(6, Math.max(5, current));
  if (type === "multiple_choice") return Math.min(6, Math.max(4, current));
  return current; // lengthen audio, do not inflate the paper
}
const targetQ = targetQuestionCount(existing);

const existingDifficulty = ["easy", "medium", "hard"].includes(existing.difficulty)
  ? existing.difficulty
  : "easy";
const isEasy = existingDifficulty === "easy";
const isLegacyLongEasy = isEasy && nonNarrWords(existing) >= 680;
const beginnerLength = forceBeginner || (isEasy && !isLegacyLongEasy);
const existingWords = nonNarrWords(existing);
// Length: keep what the drill has, with a floor and a ceiling on playing time.
// Floor 3:00 (owner, 2026-09-26: "at least 3–4 minutes") — short drills are
// lengthened to ~3:30. Ceiling 6:00 (a drill, not a mock section).
const MIN_SEC = 180, MAX_SEC = 360;
const existingSec = estimateDurationSec(existing);
const wordsPerSec = existingWords / Math.max(1, existingSec); // this drill's own words-per-second of playing time
const keepWords =
  existingSec < MIN_SEC
    ? [Math.round(MIN_SEC * wordsPerSec * 1.02), Math.round(270 * wordsPerSec)] // 3:00–4:30; aim ~3:30
    : existingSec > MAX_SEC
      ? [Math.round(270 * wordsPerSec), Math.round(350 * wordsPerSec)] // 4:30–5:50
      : [Math.round(existingWords * 0.88), Math.round(existingWords * 1.12)];
const lengthNote =
  existingSec < MIN_SEC
    ? `it runs only ~${Math.floor(existingSec / 60)}:${String(existingSec % 60).padStart(2, "0")} now — LENGTHEN it to about 3:30 with more real conversation (a complication, a detail worth hearing), never by repeating answers or adding questions`
    : existingSec > MAX_SEC
      ? `it runs ~${Math.floor(existingSec / 60)}:${String(existingSec % 60).padStart(2, "0")} now — TRIM it under 6:00 by cutting padding, never answers`
      : `the duration is already right; do not pad or cut to hit other numbers in AGENT.md`;

/** Validator findings (strict) for the script as it stands — the author's to-do list. */
function currentFindings() {
  try {
    execFileSync("node", [join(HERE, "validate.mjs"), id, "--strict"], { cwd: ROOT, encoding: "utf8", stdio: "pipe" });
    return [];
  } catch (e) {
    return `${e.stdout || ""}`.split("\n").filter((l) => /ERROR:|warn:/.test(l)).map((l) => `- ${l.trim()}`);
  }
}
const findingsBefore = qualityPass ? currentFindings() : [];

const sectionHints = beginnerLength
  ? [
      "EASY BEGINNER CONTRACT — do NOT pad to 5–6 minutes:",
      "- 320–420 non-narrator words (~3–3.5 min). Hard cap 480.",
      "- 4–5 questions. High-frequency adult English, short sentences.",
      "- Answer words a beginner can spell (Thursday, kitchen, park, 6.30). Not enrolment/refurbishment.",
      "- Each completion answer stated ONCE; only 1–2 of them get one short reaction (\"Thursday — got it.\"). Do NOT echo every answer.",
      "  NEVER a third mention (no state → echo → \"Yes, Thursday\" chain). gapAfterMs 600–800 after answer turns.",
      "- 0–1 obvious trap. Keep difficulty easy. Do not retag medium unless the user asked.",
    ].join("\n")
  : existing.section === 4
    ? [
        "SECTION 4 LECTURE — 5–6 MINUTE CONTRACT:",
        "- One Lecturer + Narrator. Split the lecture into 40–60 SHORT turns (one idea each).",
        "- NEVER one giant monologue turn. Signpost: First… / Moving on… / Finally…",
        "- 750–950 lecturer words. Dates, names, examples around every answer.",
        "- wordLimit ONE WORD ONLY. gapAfterMs 600–800 after answer-bearing turns.",
        "- note_completion layout: outline-notes or two-block (NOT sectioned-form).",
      ].join("\n")
    : existing.section === 3
      ? [
          "SECTION 3 TUTORIAL — 5–6 MINUTE CONTRACT:",
          "- 3–4 speakers, 50–70 short turns. Cooperative tutorial — tutor guides, students confirm.",
          "- 750–950 non-narrator words. Every answer said plainly (no hedging that hides it).",
          "- gapAfterMs 500–700 on answer turns. Real IELTS S3 register — not baby-talk.",
        ].join("\n")
      : existing.section === 2
        ? [
            "SECTION 2 MONOLOGUE — 5–6 MINUTE CONTRACT:",
            "- One public speaker (Guide/Presenter) + Narrator. 40–60 short turns, NOT one blob.",
            "- 750–950 spoken words. Tour / announcement / radio-feature pacing with signposts.",
            "- Maps: cardinals + each place twice. Matching: distinctive clues, unused distractor OK.",
            "- gapAfterMs 500–700 after answer-bearing turns.",
          ].join("\n")
        : [
            "SECTION 1 TRANSACTION — 5–6 MINUTE CONTRACT:",
            "- 50–70 dialogue turns. Clarifications, a small complication, then resolve. Read-backs are for codes/names only.",
            "- 750–950 non-narrator words. Each completion answer spoken ONCE; a short echo on at most two answers.",
            "- Phones: digit-by-digit ONCE (gapAfterMs 500+), then last 4–5 digits only.",
            "- Postcodes: full code once, then inward half only (8RX?).",
            "- note_completion layout: mixed-fill or two-block (NOT sectioned-form).",
          ].join("\n");

function answerHints(script) {
  const answers = script.drill?.answers || {};
  const lines = [];
  for (const [n, v] of Object.entries(answers)) {
    const vals = (Array.isArray(v) ? v : [v]).map(String);
    const joined = vals.join(" ");
    if (/07\d|07700|\d{5,}/.test(joined) || /[A-Z]{1,2}\d/.test(joined)) {
      lines.push(
        `Q${n}: current key has "${vals.join(" / ")}" — speak it in turns (digit-by-digit for phones) OR replace in both answers and audio.`,
      );
    }
  }
  return lines.length ? ["\nMandatory — these answers must be audible:", ...lines].join("\n") : "";
}

function noteLayoutHint() {
  if (profile?.layout) {
    return `note_completion context layout MUST be "${profile.layout}" (assigned diversity profile — NOT sectioned-form).`;
  }
  try {
    const out = execFileSync("node", [join(ROOT, "scripts/lib/layout-inventory.mjs"), "note"], {
      encoding: "utf8",
    });
    const unused = out.match(/(\S+) ← unused/);
    if (unused) {
      return `note_completion context layout MUST be "${unused[1]}" (see layout inventory — NOT sectioned-form).`;
    }
  } catch {}
  return 'note_completion context layout MUST be "mixed-fill" or "outline-notes" (NOT sectioned-form).';
}

function diversityBrief() {
  if (!profile) {
    return [
      "DIVERSITY / BLANK PROFILE (default — prefer NO surname):",
      "- Prefer NO surname / first-name / full-name blanks unless the topic truly requires it.",
      "- Rotate answer types: day, time, fee, venue, level, equipment, postcode, booking ref.",
    ].join("\n");
  }
  return [
    "DIVERSITY / BLANK PROFILE (MANDATORY — follow exactly):",
    `- primaryFamily: ${profile.primaryFamily}`,
    `- allowSurname: ${profile.allowSurname ? "YES" : "NO"}`,
    `- layout: ${profile.layout}`,
    `- brief: ${profile.brief}`,
    profile.allowSurname
      ? "- You MAY include ONE surname blank. Letter-spell at most once (see SPELLING)."
      : "- You MUST NOT include surname, first name, last name, or full name as answer blanks. Remove them from context/items/answers.",
  ].join("\n");
}

function craftBrief() {
  const shared = beginnerLength
    ? [
        "CRAFT — IELTS BEGINNER easy (A2–low B1). NEVER hard. NEVER a 5–6 minute exam paper.",
        "- Adult UK phone call, SHORT sentences, high-frequency words.",
        "- Form labels / stems / gaps use the EXACT words the speakers say.",
        "- 0–1 obvious trap (Tuesday? No — Thursday).",
        "- Answer words a beginner can spell: Thursday, kitchen, park, hall, swimming, 6.30, fifteen, cash.",
        "- FORBIDDEN answers: enrolment, refurbishment, questionnaire, laboratory, membership (unless the form label is that word and it is echoed twice).",
        "- FORBIDDEN: multi-hop inference, maps/matching complexity, academic S3/S4 debate.",
      ]
    : [
        "CRAFT — real IELTS paper, EASY landing (every question type). NEVER hard.",
        "- Sounds like a Cambridge recording (UK English, narrator, write-pauses, form/table/map UI).",
        "- Challenge = attention + note-taking, not buried paraphrase or Band-8 traps.",
        "- Form labels / stems / gaps use the SAME words the speakers say (one light synonym OK).",
        "- 1–2 obvious traps max (Tuesday? No — Thursday). Never 3-way debates or late buried reveals.",
        "- Answers are everyday exam words students can spell from the audio.",
        "- FORBIDDEN: multi-hop inference, all options equally plausible, relative-only map directions,",
        "  word-limit traps, hedging that hides the answer, S3 position-tracking fights.",
      ];
  const byType = {
    note_completion:
      "note/form: label ≈ speech; ordinary answers echoed once; phones/postcodes = one dictation + last 4 digits / inward code.",
    form_completion:
      "form: label ≈ speech; ordinary answers echoed once; phones/postcodes = one dictation + last 4 digits / inward code.",
    table_completion:
      "table: header words appear in the audio; wrong cell value is said then clearly rejected; each answer heard clearly.",
    sentence_completion:
      "sentence: the gap word is the EXACT word spoken (S1-style). Do not force a paraphrase.",
    summary_completion:
      "summary: notes follow talk order; blank = a clear content word from the audio, not a nominalisation.",
    multiple_choice:
      "MC: correct option near-speech; one option explicitly rejected; one weak/absent. 6–12 word options. Not a triple debate.",
    multiple_choice_multi:
      "Which TWO: both correct confirmed in plain language; one distractor dismissed; others can be unmentioned.",
    matching_information:
      "Matching: each statement has one distinctive fact; choice labels are short and near-speech; 1 unused letter OK.",
    matching_features:
      "Matching features: short names → keyword-close descriptors; one clear clue each; 1 unused choice OK.",
    map_labeling:
      "Map: place name + a cardinal (north/south/left of entrance). Say each place twice. No relative-only mazes.",
    diagram_labeling:
      "Diagram: name the part in the audio the same way as the item prompt; one clear locator.",
    flow_chart_completion:
      "Flow chart: first / then / finally. Answer word is spoken verbatim (or a letter if word-bank).",
    short_answer:
      "Short answer: the answer phrase is spoken clearly and may be echoed once. No buried inference.",
  };
  const typeLine = byType[qType] || "Keep answers near-speech and easy to catch.";
  return [...shared, "", `This drill is ${qType}: ${typeLine}`].join("\n");
}

function spellingBrief() {
  return [
    "IELTS SPELLING / NUMBERS (HARD RULES — validator ERRORs on violations):",
    "",
    "Letters (names / unusual places) — ONE full spell only:",
    '- Caller: "Sure — F, A, I, R, C, H, I, L, D." (gapAfterMs 600)',
    '- Receptionist: "Could I just check the last four letters?"',
    '- Caller: "H, I, L, D."  OR receptionist echoes the spoken name: "Fairchild — thank you."',
    "- FORBIDDEN: second speaker repeating the FULL letter chain.",
    "- FORBIDDEN: three-turn loop (spell → full re-spell → spell again).",
    "- FORBIDDEN: hyphen spelling (W-E-S-T). Use comma-space only.",
    "",
    "Phones / booking refs / long numbers — ONE full dictation, then last 4–5 digits:",
    '- Caller: "zero, seven, seven, zero, zero, nine, zero, zero, four, one, two." (gapAfterMs 500+)',
    '- Receptionist: "Sorry — could I take the last four digits again?"',
    '- Caller: "Zero, four, one, two."',
    "- You MAY write the compact form ONCE (07700 900412) on the first turn or as the clerk types it.",
    "- FORBIDDEN: receptionist reading back the ENTIRE number.",
    "- FORBIDDEN: caller then repeating the entire number a third time.",
    "",
    "Postcodes — say the full code once, then confirm the inward half only:",
    '- Caller: "It\'s ME14 8RX."',
    '- Receptionist: "The second half — 8RX?"',
    '- Caller: "Yes, 8RX."',
    "- FORBIDDEN: ME14 8RX said three times in a row.",
    "",
    "Ordinary words (Thursday, beginners, showcase) may still be echoed once. Codes are different.",
  ].join("\n");
}

function buildPrompt(fixNote) {
  if (qualityPass) return buildQualityPrompt(fixNote);
  return [
    "You are rewriting a Get9 IELTS Listening drill. Follow /gen-drill exactly.",
    "BEFORE writing JSON, read these files from disk (this repo):",
    "  1. .agents/skills/gen-drill/SKILL.md   ← /gen-drill protocol, types, layouts, IELTS standard",
    "  2. .claude/commands/gen-drill.md       ← how /gen-drill is invoked",
    "Then obey scripts/tts/AGENT.md (included below) for the exact question JSON shape.",
    "If you cannot open the skill file, still follow AGENT.md + the length/section contract.",
    "",
    "--- scripts/tts/AGENT.md ---",
    AGENT,
    "---",
    "REWRITE TASK — rewrite an EXISTING drill (same id, same topic). Output ONLY raw JSON.",
    "",
    `Script id (MUST stay exactly): ${id}`,
    `Title (keep or lightly polish): ${existing.title}`,
    `Section: ${existing.section}`,
    `Question type: ${qType}`,
    currentQ !== targetQ
      ? `REDUCE question count from ${currentQ} to ${targetQ} (range [1, ${targetQ}]). Drop extra blanks from context, items, and answers.`
      : `Keep question count at ${targetQ} (range [1, ${targetQ}]). Do not add extra blanks just to fill time.`,
    "",
    sectionHints,
    "",
    "AUDIO LENGTH:",
    beginnerLength
      ? "- Easy beginner: 320–420 non-Narrator words (~3–3.5 min). Over 480 is an automatic fail. Do NOT pad to 5–6 minutes."
      : "- Exam practice: 700–950 non-Narrator words. Under 700 words is an automatic fail.",
    "- Many short turns (one idea each). Never a single 800-word blob.",
    beginnerLength
      ? "- Extra write-pauses: gapAfterMs 600–800 on answer turns; narrator open 4000, close 800."
      : "- IELTS write-pauses: gapAfterMs 500–700 on answer turns; narrator open 4000, close 800.",
    "",
    diversityBrief(),
    "",
    craftBrief(),
    "",
    spellingBrief(),
    "",
    "Goals:",
    `1. ${currentQ !== targetQ ? `REDUCE to ${targetQ} questions (range [1, ${targetQ}]) — drop extra blanks.` : `Keep ${targetQ} questions (range [1, ${targetQ}]) unless the type contract forbids that count.`}`,
    beginnerLength
      ? "2. Keep beginner length (~3 min, 320–420 non-narrator words). Do not lengthen to 5–6 minutes."
      : "2. Lengthen speech to 5–6 minutes (700–950 non-narrator words). Short scripts fail.",
    beginnerLength
      ? "3. Beginner TASK: 0–1 obvious trap. Labels/stems match the audio. Everyday spellable answers."
      : "3. Real exam SHAPE, easy TASK: 1–2 obvious traps. Labels/stems match the audio.",
    "   Ordinary answers: said once; easy echoes only 3–4 of ten (vary the echo). Never a third mention.",
    "   Phones/postcodes/names: one dictation + last 4–5.",
    "4. Padding is small-talk and signposts — not extra inference.",
    beginnerLength
      ? `5. Keep difficulty ${existingDifficulty}. Easy stays beginner-short. Never hard.`
      : `5. Tag difficulty ${existingDifficulty}. Real exam shape. Never hard. Never bury an answer.`,
    "6. VOICES — rotate Kokoro British ids (bm_george narrator; do not clone the last cast).",
    "   Palette: bm_george, bm_daniel, bm_fable, bm_lewis, bf_emma, bf_alice, bf_isabella, bf_lily.",
    "7. Context JSON must match the type (see /gen-drill + AGENT.md). group (singular) never groups.",
    "8. Narrator opens with Get9 [type] practice — never say Section.",
    "9. Fresh proper nouns — do not recycle surnames/phones from other drills.",
    "10. Do not generate audio. JSON only.",
    "",
    noteLayoutHint(),
    answerHints(existing),
    "",
    "Existing script to rewrite (preserve topic/setting/characters where possible,",
    "but CHANGE blanks to match the diversity profile — drop surname fields if allowSurname=NO):",
    JSON.stringify(existing, null, 2),
    "",
    "CRITICAL — answers vs transcript:",
    "- Read drill.answers; EVERY value must appear verbatim in turns.",
    "- If an existing answer (phone/postcode) cannot be spoken naturally, CHANGE it",
    "  in both answers and transcript — do not keep silent answers.",
    "- Phone numbers: caller speaks digit-by-digit ONCE (gapAfterMs 500+).",
    "  Receptionist asks the last four or five digits only. Caller repeats those only.",
    "  Do NOT have both speakers read the whole number.",
    "- Postcodes: speak as one token or letter+digit chunks that match the answer key.",
    "- Never use hyphen letter spelling (W-E-S-T) — use comma-space (W, E, S, T).",
    fixNote
      ? `\nPrevious attempt FAILED validation. Fix every error and re-output full JSON:\n${fixNote}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * The --quality prompt. One source of truth (AGENT.md) plus this drill's own
 * problems, with no second copy of the length/section numbers to contradict it.
 */
function buildQualityPrompt(fixNote) {
  const d = existingDifficulty;
  const repeat = d === "easy"
    ? "EASY: each completion answer is heard TWO times IN TOTAL — stated once, then ONE short natural reaction from the other speaker (\"The fourteenth — lovely.\"). Never a third mention: no state → echo → confirm chain."
    : "MEDIUM/HARD: each completion answer is heard ONCE. At most two answers in the whole drill may get a short echo.";
  return [
    "You are a senior IELTS Listening item writer revising one Get9 practice drill.",
    "Students use these drills to improve week by week, so every line must be exam-true and fair.",
    "Output ONLY the full revised script as raw JSON (no markdown, no commentary).",
    "",
    "--- scripts/tts/AGENT.md (the protocol — obey it exactly) ---",
    AGENT,
    "--- end AGENT.md ---",
    "",
    "THIS REVISION",
    `- id: ${id} (must not change) · section ${existing.section} · type ${qType} · difficulty ${d} (must not change)`,
    `- Title: keep "${existing.title}" unless it breaks the title rules.`,
    currentQ !== targetQ
      ? `- Questions: ${targetQ} (range [1, ${targetQ}]) — drop the extra blanks from context, items and answers.`
      : `- Questions: keep ${targetQ} (range [1, ${targetQ}]).`,
    `- LENGTH: ${keepWords[0]}–${keepWords[1]} non-Narrator words (it has ${existingWords} now) — ${lengthNote}.`,
    `- ${repeat}`,
    "- Keep the topic, setting and characters. Improve how they talk, not what the drill is about.",
    "- Rewrite the conversation so it sounds recorded: contractions, short replies, a little hedging,",
    "  a small real complication, two interesting details that are not answers. No gushing, no admin narration.",
    "- Check each question the way a student meets it: the stem/label on screen matches what is heard,",
    "  the answer fits the word limit, it arrives in question order, the distractor is clearly rejected,",
    "  and nothing on screen gives the answer away.",
    "- Letter-answer types (MC, matching, maps): every option is grounded in the audio as AGENT.md requires;",
    "  the correct option is settled at one clear moment; options are parallel and similar length.",
    "- DELIVERY (optional): a speaking turn may carry \"tone\" — ONE of: uncertain, hesitant, surprised,",
    "  curious, apologetic, relieved, amused, thoughtful, warm, friendly, worried, confident, calm, polite,",
    "  doubtful, confused, disappointed, sighing, chuckling, soft, emphasis. Use it on at most 1 turn in 5,",
    "  where a real speaker would audibly change (a self-correction, a surprise). Never on the Narrator.",
    "  Never put [tags] inside \"text\" — text is shown to students verbatim.",
    "- Letter answers: spread the correct letters (A/B/C…) — no letter may be the key for more than half the questions.",
    "- Keep \"voices\" as they are. Keep narrator lines in the exact AGENT.md form.",
    "",
    findingsBefore.length
      ? ["PROBLEMS the validator found in the CURRENT script — every one must be gone:", ...findingsBefore].join("\n")
      : "The current script passes the validator; still apply every rule above.",
    answerHints(existing),
    "",
    "CURRENT SCRIPT:",
    JSON.stringify(existing, null, 2),
    fixNote ? `\nYour previous attempt FAILED these checks. Fix every one and output the full JSON again:\n${fixNote}` : "",
  ].filter(Boolean).join("\n");
}

/** Deterministic varied Kokoro cast so scripts don't all ship bm_george/bf_emma/bm_fable. */
function assignDiverseVoices(scriptId, voices) {
  if (!voices || typeof voices !== "object") return voices;
  const males = ["bm_daniel", "bm_fable", "bm_lewis"];
  const females = ["bf_emma", "bf_alice", "bf_isabella", "bf_lily"];
  let h = 2166136261;
  for (let i = 0; i < scriptId.length; i++) {
    h ^= scriptId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h >>>= 0;
  const used = new Set(["bm_george"]);
  const pick = (pool, salt) => {
    for (let k = 0; k < pool.length; k++) {
      const v = pool[(salt + k) % pool.length];
      if (!used.has(v)) {
        used.add(v);
        return v;
      }
    }
    return pool[salt % pool.length];
  };
  const out = { ...voices };
  const speakers = Object.keys(out).sort((a, b) =>
    a === "Narrator" ? -1 : b === "Narrator" ? 1 : a.localeCompare(b),
  );
  speakers.forEach((sp, idx) => {
    if (sp === "Narrator") {
      out[sp] = "bm_george";
      return;
    }
    const cur = String(out[sp] || "").toLowerCase();
    const female = cur.startsWith("bf_") || ["kore", "aoede", "leda", "despina"].includes(cur);
    out[sp] = pick(female ? females : males, (h + idx * 19) % (female ? females : males).length);
  });
  return out;
}

function extractJson(text) {
  if (!text?.trim()) throw new Error("empty agy output");
  const cleaned = text.trim().replace(/^```(json)?/i, "").replace(/```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error(`no JSON in output: ${cleaned.slice(0, 200)}`);
  const json = JSON.parse(cleaned.slice(start, end + 1));
  json.id = outId;
  if (asId) json.basedOn = id;
  json.section = existing.section;
  json.difficulty = forceBeginner ? "easy" : existingDifficulty;
  if (qualityPass) {
    // Same cast as before (admin voice choices survive); newest revision ranks first.
    if (existing.voices) json.voices = existing.voices;
    if (existing.speakers && !json.speakers) json.speakers = existing.speakers;
    json.rev = (typeof existing.rev === "number" ? existing.rev : 1) + 1;
  } else if (json.voices) json.voices = assignDiverseVoices(id, json.voices);
  return json;
}

function runValidate() {
  try {
    execFileSync("node", [join(HERE, "validate.mjs"), outId, ...(qualityPass ? ["--strict"] : [])], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: "pipe",
    });
    return { ok: true, errors: [] };
  } catch (e) {
    const out = `${e.stdout || ""}${e.stderr || ""}`;
    const errors = out
      .split("\n")
      .filter((l) => l.includes("ERROR:"))
      .map((l) => l.replace(/^.*ERROR:\s*/, "- ").trim());
    return { ok: false, errors, raw: out };
  }
}

/** Wipe prior local renders + studio cache so admin shows Generate, not stale play. */
function purgeOldAudio() {
  const clean = outId.replace(/-(kokoro|edge|both)$/, "");
  const files = [
    join(ROOT, "public", "drills", "audio", `${outId}.mp3`),
    join(ROOT, "public", "drills", "audio", `${clean}.mp3`),
    join(ROOT, "public", "tts-free", `${outId}.mp3`),
    join(ROOT, "public", "tts-free", `${clean}.mp3`),
    join(ROOT, "public", "tts-free", `${clean}-kokoro.mp3`),
    join(ROOT, "public", "tts-free", `${clean}-edge.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${outId}-kokoro.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${outId}-gemini.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${outId}-fish.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${outId}-polly.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${outId}-elevenlabs.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${clean}-kokoro.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${clean}-gemini.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${clean}-fish.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${clean}-polly.mp3`),
    join(ROOT, ".tmp", "tts-studio", `${clean}-elevenlabs.mp3`),
  ];
  let n = 0;
  for (const p of files) {
    if (existsSync(p)) {
      unlinkSync(p);
      n++;
    }
  }
  for (const dir of [
    join("/tmp/tts", outId),
    join("/tmp/tts", clean),
    join("/tmp/tts-free", outId),
    join("/tmp/tts-free", clean),
    join("/tmp/tts-free", `${clean}-kokoro`),
  ]) {
    if (existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
      n++;
    }
  }
  console.log(`▸ Purged old local audio/tmp/studio for ${outId}${n ? ` (${n} path(s))` : ""}`);
}

function markNeedsAudio() {
  // --quality leaves the live episode alone: students keep the current audio and
  // questions (a matched pair) until Generate in admin wires the new pair at once.
  if (!qualityPass && existsSync(EPISODES_DIR)) {
    const manifest = loadEpisodes();
    let hits = 0;
    for (const e of manifest) {
      const raw = String(e?.id || "");
      const drill = String(e?.drill?.id || "");
      if (raw !== outId && drill !== outId && raw.replace(/-(kokoro|edge)$/, "") !== outId) continue;
      e.needsAudio = true;
      e.durationSec = null;
      e.audioUrl = null;
      delete e.ttsProvider;
      if (e.drill?.listening) e.drill.listening.audioUrl = null;
      hits += 1;
    }
    if (hits) saveEpisodes(manifest);
  }

  const studioDir = join(ROOT, ".tmp", "tts-studio");
  mkdirSync(studioDir, { recursive: true });
  const metaPath = join(studioDir, "meta.json");
  // Same lock studio-generate takes — the quality batch runs several rewrites at once.
  withLock(join(studioDir, "meta.json.lock"), () => {
  let meta = { version: 1, drills: {} };
  try {
    meta = JSON.parse(readFileSync(metaPath, "utf8"));
    if (!meta.drills || typeof meta.drills !== "object") meta.drills = {};
  } catch {
    /* new sidecar */
  }
  meta.drills[outId] = {
    ...(meta.drills[outId] || {}),
    needsAudio: true,
    scriptRewrittenAt: new Date().toISOString(),
  };
  delete meta.drills[outId].publishedProvider;
  delete meta.drills[outId].kokoro;
  delete meta.drills[outId].gemini;
  delete meta.drills[outId].fish;
  delete meta.drills[outId].polly;
  delete meta.drills[outId].elevenlabs;
  meta.updatedAt = new Date().toISOString();
  writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n");
  });
}

function synthAndUpload() {
  purgeOldAudio();

  if (provider === "fish") {
    if (!process.env.FISH_API_KEY) {
      console.error("✗ FISH_API_KEY not set — required for --provider=fish");
      process.exit(1);
    }
    console.log("▸ Synth (fish) + wire …");
    execFileSync(
      "node",
      [join(HERE, "synth.mjs"), `--script=${id}`, "--provider=fish", "--wire"],
      {
        cwd: ROOT,
        stdio: "inherit",
        env: {
          ...process.env,
          FISH_TTS_MODEL: process.env.FISH_TTS_MODEL || "s2.1-pro-free",
        },
      },
    );
  } else if (provider === "gemini") {
    console.log("▸ Synth (gemini) + wire …");
    try {
      execFileSync(
        "node",
        [join(HERE, "synth.mjs"), `--script=${id}`, "--provider=gemini", "--wire"],
        { cwd: ROOT, stdio: "inherit", env: process.env },
      );
    } catch (e) {
      if (!process.env.FISH_API_KEY) throw e;
      console.warn("⚠ Gemini synth failed — falling back to Fish Audio");
      purgeOldAudio();
      execFileSync(
        "node",
        [join(HERE, "synth.mjs"), `--script=${id}`, "--provider=fish", "--wire"],
        {
          cwd: ROOT,
          stdio: "inherit",
          env: {
            ...process.env,
            FISH_TTS_MODEL: process.env.FISH_TTS_MODEL || "s2.1-pro-free",
          },
        },
      );
    }
  } else {
    console.log("▸ Synth (kokoro) + wire …");
    execFileSync(
      ".venv-tts/bin/python",
      [
        join(HERE, "synth-free.py"),
        `--script=${id}`,
        "--provider=kokoro",
        "--wire",
        "--overwrite",
      ],
      { cwd: ROOT, stdio: "inherit" },
    );
  }

  execFileSync(
    "node",
    [
      "-e",
      `
import('./scripts/lib/tts-episodes.mjs').then(({ loadEpisode }) => {
  const e = loadEpisode('${id}');
  console.log('wire check:', !!e?.drill?.group, '| broken groups?:', !!e?.drill?.groups);
  if (e?.drill?.groups) process.exit(1);
});
`,
    ],
    { cwd: ROOT, stdio: "inherit" },
  );

  console.log("▸ Upload R2 …");
  execFileSync("node", [join(HERE, "upload-r2.mjs"), id, "--purge-legacy"], {
    cwd: ROOT,
    stdio: "inherit",
  });
}

/** Undo a failed run: put the original back, or drop the half-made new drill. */
function restoreOriginal() {
  if (asId) {
    if (existsSync(outPath)) unlinkSync(outPath);
  } else writeFileSync(scriptPath, originalText);
}

/**
 * One prompt through the Gemini REST API. 429/5xx back off and retry here; a
 * spent daily quota is reported as "quota" so the batch pauses (exit 3).
 */
async function authorViaGeminiApi(prompt) {
  const key = String(process.env.GEMINI_API_KEY || "").split(",")[0].trim();
  if (!key) throw new Error("GEMINI_API_KEY not set (COURSES_CLI=gemini-api)");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${authorModel}:generateContent?key=${key}`;
  const body = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 1, maxOutputTokens: 65536 },
  });
  let last = "";
  for (let i = 1; i <= 5; i++) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    if (r.ok) {
      const data = await r.json();
      const cand = data?.candidates?.[0];
      const text = cand?.content?.parts?.map((p) => p.text || "").join("") ?? "";
      if (!text.trim()) throw new Error(`empty Gemini output (finishReason ${cand?.finishReason || "?"})`);
      if (cand?.finishReason && cand.finishReason !== "STOP") {
        throw new Error(`Gemini stopped early (finishReason ${cand.finishReason}, ${text.length} chars)`);
      }
      return text;
    }
    last = `${r.status}: ${(await r.text()).slice(0, 300)}`;
    // A spent daily quota or a hit spending cap will not clear on retry — "quota" makes the batch pause.
    if (r.status === 429 && /per.?day|daily|spending cap|billing/i.test(last)) throw new Error(`Gemini quota — ${last}`);
    if (![429, 500, 503].includes(r.status)) break;
    await new Promise((res) => setTimeout(res, 5000 * i));
  }
  throw new Error(`Gemini API ${last}`);
}

console.log(
  `▸ Rewriting ${id}${asId ? ` → new drill ${outId}` : ""} via ${authorName}${authorModel ? ` (${authorModel})` : ""} (${currentQ} → ${targetQ} questions)` +
    (forceBeginner ? " · beginner" : "") +
    (profile ? ` · family=${profile.primaryFamily} · surname=${profile.allowSurname}` : ""),
);
let fixNote = "";
let passed = false;
let emptyStreak = 0;

for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  let json;
  let raw = "";
  try {
    const t = Date.now();
    raw = GEMINI_API
      ? await authorViaGeminiApi(buildPrompt(fixNote))
      : runCoursesCli(buildPrompt(fixNote), { timeoutMs: 600_000, ...(authorModel ? { model: authorModel } : {}) });
    console.log(`  attempt ${attempt}: author replied in ${Math.round((Date.now() - t) / 1000)}s (${raw.length} chars)`);
    json = extractJson(raw);
  } catch (e) {
    // Keep what the author said — an unparseable answer is otherwise invisible.
    const dump = join(ROOT, ".tmp", "quality-pass", "raw", `${id}-${attempt}.txt`);
    mkdirSync(dirname(dump), { recursive: true });
    writeFileSync(dump, String(raw || e.stdout || ""));
    console.error(`  attempt ${attempt}: ${authorName} failed — ${String(e.message).slice(0, 300)} (raw → ${dump})`);
    // A usage cap will not clear on retry — stop now (exit 3) so the batch can pause.
    emptyStreak = /empty .*output/i.test(String(e.message)) ? emptyStreak + 1 : 0;
    // Two empty replies in a row = the author is throttled (agy returns nothing, no error text).
    if (/usage limit|rate limit|quota|try again at/i.test(String(e.message)) || emptyStreak >= 2) {
      restoreOriginal();
      process.exit(3);
    }
    if (attempt === maxAttempts) {
      restoreOriginal();
      process.exit(1);
    }
    continue;
  }
  writeFileSync(outPath, JSON.stringify(json, null, 2) + "\n");
  const wordsNow = nonNarrWords(json);
  const secNow = estimateDurationSec(json);
  const short = qualityPass
    ? wordsNow < keepWords[0] || wordsNow > keepWords[1]
      ? [`- length: ${wordsNow} non-Narrator words — must be ${keepWords[0]}–${keepWords[1]} (the drill had ${existingWords})`]
      : secNow < MIN_SEC
        ? [`- length: plays about ${Math.floor(secNow / 60)}:${String(secNow % 60).padStart(2, "0")} — a drill must run at least 3:00; add conversation, not answers`]
        : secNow > MAX_SEC
          ? [`- length: plays about ${Math.floor(secNow / 60)}:${String(secNow % 60).padStart(2, "0")} — keep it under 6:00`]
          : []
    : lengthErrors(
        beginnerLength ? json : { ...json, difficulty: json.difficulty === "hard" ? "hard" : "medium" },
      );
  const { ok, errors } = runValidate();
  const allErrors = [...short, ...errors];
  if (ok && short.length === 0) {
    const words = nonNarrWords(json);
    const est = estimateDurationSec(json);
    console.log(
      `  attempt ${attempt}: ✓ validation passed · ${words} words · ~${Math.floor(est / 60)}:${String(est % 60).padStart(2, "0")}`,
    );
    passed = true;
    break;
  }
  console.log(
    `  attempt ${attempt}: ✗ ${allErrors.length} error(s)${attempt < maxAttempts ? " — retrying" : ""}`,
  );
  for (const er of allErrors) console.log(`      ${er}`);
  fixNote = [
    ...allErrors,
    "",
    "While fixing these, do not break anything that already passed. The final script must ALSO have:",
    `- ${keepWords[0]}–${keepWords[1]} non-Narrator words (count them)`,
    "- contractions throughout, some hedging (I think / maybe / probably / about), and — in a conversation — short replies (Right. / Sure. / Sorry?) on at least 1 turn in 8",
    "- each answer heard the right number of times for its difficulty, and in question order",
  ].join("\n");
}

if (!passed) {
  // Each attempt is written to disk to validate it; put the original back so a
  // failed rewrite never leaves a drill holding a script that fails validation.
  restoreOriginal();
  console.error(`\n✗ Could not rewrite ${id} after ${maxAttempts} attempts (${asId ? `${outId} not created` : "original restored"}).`);
  process.exit(1);
}

const written = JSON.parse(readFileSync(outPath, "utf8"));
const q = written.drill?.group?.range;
const w = nonNarrWords(written);
const est = estimateDurationSec(written);
console.log(
  `✓ Wrote ${outPath} (Q${q?.[0]}–${q?.[1]} · ${w} words · ~${Math.floor(est / 60)}:${String(est % 60).padStart(2, "0")})`,
);

if (dry) {
  console.log("\n(dry) Skipped synth. Run synth + upload manually.");
  process.exit(0);
}

if (noSynth) {
  purgeOldAudio();
  markNeedsAudio();
  const script = JSON.parse(readFileSync(outPath, "utf8"));
  const words = nonNarrWords(script);
  const est = estimateDurationSec(script);
  console.log(
    `▸ Marked ${outId} needsAudio in ${qualityPass ? "studio meta (live episode untouched)" : "content/tts/episodes + studio meta"} (${words} words, ~${Math.floor(est / 60)}:${String(est % 60).padStart(2, "0")})`,
  );
  process.exit(0);
}

synthAndUpload();

const ep = loadEpisode(id);
const dur = ep?.durationSec || "?";
const nQ = ep?.drill?.group?.range?.[1] - ep?.drill?.group?.range?.[0] + 1;
const nameYN = profile?.allowSurname ? "Y" : "N";
console.log(
  `\n✅ ${id} · note_completion · medium · layout=${profile?.layout || "?"} · name?=${nameYN} · ${nQ}Q · ${dur}s · provider=${provider} · /drills/note-completion?skill=listening&id=${id}`,
);
