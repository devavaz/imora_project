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
import { readFileSync, writeFileSync, existsSync, unlinkSync, rmSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { runCoursesCli } from "../courses/cli.mjs";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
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
const noSynth = process.argv.includes("--no-synth");
const provider = (argVal("provider") || process.env.TTS_PROVIDER || "fish").toLowerCase();
const maxAttempts = 6;

if (!rawArg || rawArg === "rewrite.mjs") {
  console.error(
    "Usage: node scripts/tts/rewrite.mjs <script-id> [--provider=fish|kokoro|gemini] [--dry] [--no-synth] [--profile='{...}']",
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
const existing = JSON.parse(readFileSync(scriptPath, "utf8"));
const AGENT = readFileSync(AGENT_PATH, "utf8");
const currentQ =
  existing.drill?.group?.range?.[1] - existing.drill?.group?.range?.[0] + 1 || 5;
const targetQ = Math.min(10, currentQ + (currentQ <= 5 ? 5 : 3));
const sectionHints =
  existing.section === 4
    ? [
        "SECTION 4 LECTURE — critical length rules:",
        "- Single Lecturer monologue but split into 40–60 short turns (not 10 long blocks).",
        "- Minimum 600 lecturer words; signpost each section (First… / Moving on… / Finally…).",
        "- Elaborate with examples, dates, names; every answer word appears twice with context.",
        "- gapAfterMs 600–800 after each answer-bearing turn.",
        "- wordLimit ONE WORD ONLY for all answers.",
        "- note_completion layout: use outline-notes or two-block (NOT sectioned-form).",
      ].join("\n")
    : existing.section === 3
      ? [
          "SECTION 3 DISCUSSION — critical length rules:",
          "- 3–4 speakers, 50+ turns; cooperative academic dialogue with clear confirms.",
          "- Minimum 500 non-narrator words; tutor probes, students build on each other.",
          "- Every answer spoken clearly; gapAfterMs 500–700 on answer turns.",
        ].join("\n")
      : [
          "SECTION 1 PHONE CALL — critical length rules:",
          "- 50–70 dialogue turns; back-and-forth with read-backs, clarifications, small talk.",
          "- Minimum 500 non-narrator words total across Coordinator + Caller.",
          "- Every form field answer spoken twice; gapAfterMs 500–700 on answer turns.",
          "- Phone numbers: speak digit-by-digit with gapAfterMs 500+ AND read back in groups.",
          "- note_completion layout: use mixed-fill or two-block (NOT sectioned-form — overused).",
          "- Every answer value MUST appear verbatim in turns (check phone numbers, dates, names).",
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

function spellingBrief() {
  return [
    "IELTS LETTER SPELLING (HARD RULES — validator ERRORs on violations):",
    "- Default: say the name/place clearly; listener echoes the SPOKEN word only",
    '  e.g. Caller: "The surname is Fairchild." → Receptionist: "Fairchild — thank you."',
    "- Optional ONCE per drill (uncommon names only): ask → spell once (comma-space letters,",
    '  gapAfterMs 600) → confirm with spoken name only. Example close: "Fairchild — got it."',
    "- FORBIDDEN: second speaker re-spells the same letter chain (H, E, N… again).",
    '- FORBIDDEN: "last three letters again?" + second letter chain.',
    "- FORBIDDEN: hyphen spelling (W-E-S-T). Use comma-space only (W, E, S, T).",
    "- Digits (phone/prices): digit-by-digit + read-back confirmation is OK and encouraged.",
  ].join("\n");
}

function buildPrompt(fixNote) {
  return [
    AGENT,
    "---",
    "REWRITE TASK — rewrite an EXISTING drill (same id, same topic). Output ONLY raw JSON.",
    "",
    `Script id (MUST stay exactly): ${id}`,
    `Title (keep or lightly polish): ${existing.title}`,
    `Section: ${existing.section}`,
    `Question type: ${existing.drill?.group?.type || "note_completion"}`,
    "",
    sectionHints,
    "",
    diversityBrief(),
    "",
    spellingBrief(),
    "",
    "Goals:",
    `1. Expand from ${currentQ} to ${targetQ} questions (range [1, ${targetQ}]).`,
    "2. Lengthen the transcript heavily: minimum 500 non-narrator words; target 6–7 min audio",
    "   (~40 seconds per question — e.g. ~400s for 10Q). Short scripts fail the rewrite.",
    "3. Richer dialogue: mini-story arc, 2–4 traps, EVERY completion answer spoken twice",
    "   (direct statement + echo/read-back) with gapAfterMs 500–700 on answer turns.",
    "4. Add natural padding: clarifying questions, brief chit-chat, operational details,",
    "   read-backs of numbers/dates — like a real 6-minute IELTS Section 1 call.",
    "5. Set difficulty to medium.",
    "6. VOICES — vary the cast (do NOT default every drill to bm_george/bf_emma/bm_fable).",
    "   Pick a DISTINCT trio from: bm_george, bm_daniel, bm_fable, bm_lewis,",
    "   bf_emma, bf_alice, bf_isabella, bf_lily. Narrator = any bm_*.",
    "   Staff vs caller must differ in gender or voice id. Rotate across rewrites.",
    "7. note_completion context: sections, bullets, pre-filled fields (see AGENT.md).",
    "8. Narrator opens with Get9 note completion practice — never say Section.",
    "9. Use group (singular) not groups.",
    "10. Fresh proper nouns — do not recycle surnames/phones from other drills.",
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
    "- Phone numbers: caller speaks digit-by-digit (zero, seven, seven, zero, zero…)",
    "  with gapAfterMs 500+, then receptionist read-back in groups.",
    "- Postcodes: speak as one token or letter+digit chunks that match the answer key.",
    "- Never use hyphen letter spelling (W-E-S-T) — use comma-space (W, E, S, T).",
    fixNote
      ? `\nPrevious attempt FAILED validation. Fix every error and re-output full JSON:\n${fixNote}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Deterministic varied Kokoro cast so scripts don't all ship bm_george/bf_emma/bm_fable. */
function assignDiverseVoices(scriptId, voices) {
  if (!voices || typeof voices !== "object") return voices;
  const males = ["bm_george", "bm_daniel", "bm_fable", "bm_lewis"];
  const females = ["bf_emma", "bf_alice", "bf_isabella", "bf_lily"];
  let h = 2166136261;
  for (let i = 0; i < scriptId.length; i++) {
    h ^= scriptId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h >>>= 0;
  const used = new Set();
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
  json.id = id;
  json.section = existing.section;
  if (json.voices) json.voices = assignDiverseVoices(id, json.voices);
  return json;
}

function runValidate() {
  try {
    execFileSync("node", [join(HERE, "validate.mjs"), id], {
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

/** Wipe prior local renders + /tmp work so re-synth never stitches stale clips. */
function purgeOldAudio() {
  const clean = id.replace(/-(kokoro|edge|both)$/, "");
  const files = [
    join(ROOT, "public", "drills", "audio", `${id}.mp3`),
    join(ROOT, "public", "drills", "audio", `${clean}.mp3`),
    join(ROOT, "public", "tts-free", `${id}.mp3`),
    join(ROOT, "public", "tts-free", `${clean}.mp3`),
    join(ROOT, "public", "tts-free", `${clean}-kokoro.mp3`),
    join(ROOT, "public", "tts-free", `${clean}-edge.mp3`),
  ];
  let n = 0;
  for (const p of files) {
    if (existsSync(p)) {
      unlinkSync(p);
      n++;
    }
  }
  for (const dir of [
    join("/tmp/tts", id),
    join("/tmp/tts", clean),
    join("/tmp/tts-free", id),
    join("/tmp/tts-free", clean),
    join("/tmp/tts-free", `${clean}-kokoro`),
  ]) {
    if (existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
      n++;
    }
  }
  console.log(`▸ Purged old local audio/tmp for ${id}${n ? ` (${n} path(s))` : ""}`);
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
const e=require('./src/data/tts/episodes.json').find(x=>x.id==='${id}');
console.log('wire check:', !!e?.drill?.group, '| broken groups?:', !!e?.drill?.groups);
if (e?.drill?.groups) process.exit(1);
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

console.log(
  `▸ Rewriting ${id} via agy (${currentQ} → ${targetQ} questions)` +
    (profile ? ` · family=${profile.primaryFamily} · surname=${profile.allowSurname}` : ""),
);
let fixNote = "";
let passed = false;

for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  let json;
  try {
    const raw = runCoursesCli(buildPrompt(fixNote), { timeoutMs: 600_000 });
    json = extractJson(raw);
  } catch (e) {
    console.error(`  attempt ${attempt}: agy failed — ${e.message}`);
    if (attempt === maxAttempts) process.exit(1);
    continue;
  }
  writeFileSync(scriptPath, JSON.stringify(json, null, 2) + "\n");
  const { ok, errors } = runValidate();
  if (ok) {
    console.log(`  attempt ${attempt}: ✓ validation passed`);
    passed = true;
    break;
  }
  console.log(
    `  attempt ${attempt}: ✗ ${errors.length} error(s)${attempt < maxAttempts ? " — retrying" : ""}`,
  );
  for (const er of errors) console.log(`      ${er}`);
  fixNote = errors.join("\n");
}

if (!passed) {
  console.error(`\n✗ Could not rewrite ${id} after ${maxAttempts} attempts.`);
  process.exit(1);
}

const q = JSON.parse(readFileSync(scriptPath, "utf8")).drill?.group?.range;
console.log(`✓ Wrote ${scriptPath} (Q${q?.[0]}–${q?.[1]})`);

if (dry) {
  console.log("\n(dry) Skipped synth. Run synth + upload manually.");
  process.exit(0);
}

if (noSynth) process.exit(0);

synthAndUpload();

const ep = JSON.parse(readFileSync(join(ROOT, "src/data/tts/episodes.json"), "utf8")).find(
  (e) => e.id === id,
);
const dur = ep?.durationSec || "?";
const nQ = ep?.drill?.group?.range?.[1] - ep?.drill?.group?.range?.[0] + 1;
const nameYN = profile?.allowSurname ? "Y" : "N";
console.log(
  `\n✅ ${id} · note_completion · medium · layout=${profile?.layout || "?"} · name?=${nameYN} · ${nQ}Q · ${dur}s · provider=${provider} · /drills/note-completion?skill=listening&id=${id}`,
);
