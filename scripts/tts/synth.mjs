/**
 * TTS → IELTS listening audio. Supports four providers:
 *   - gemini      (default) — Gemini 3.8 Flash TTS, British delivery metadata
 *   - fish                  — Fish Audio (s2.1-pro-free / s2.1-pro), British library voices
 *   - elevenlabs            — ElevenLabs, accent carried by British voices
 *   - polly                 — Amazon Polly Neural British voices
 *
 * Reads a speaker-labelled script (src/data/tts/scripts/<id>.json), synthesizes
 * each turn with that speaker's voice, loudness-normalizes every clip, stitches
 * them with measured inter-turn gaps, uploads the finished MP3 to R2, and writes
 * the episode (audio + drill) into the manifest. Audio is fully owned (your script
 * + your render), so it serves public.
 *
 * Per-turn single-speaker synth supports any number of voices (Gemini's
 * multiSpeakerVoiceConfig caps at 2) and keeps the IELTS inter-turn pacing.
 * Smoothness: distinct voices, EBU-R128 loudnorm so all speakers match volume,
 * measured gaps, clean concat.
 *
 * Needs ffmpeg + R2 env, plus the chosen provider's key. Run:
 *   node scripts/tts/synth.mjs --script=<id>                       # gemini
 *   node scripts/tts/synth.mjs --script=<id> --provider=fish       # fish.audio
 *   node scripts/tts/synth.mjs --script=<id> --provider=elevenlabs # elevenlabs
 *   node scripts/tts/synth.mjs --script=<id> --provider=polly      # amazon polly
 *   GEMINI_TTS_MODEL=gemini-2.5-pro-preview-tts node scripts/tts/synth.mjs --script=<id>
 *   FISH_TTS_MODEL=s2.1-pro-free FISH_API_KEY=… node scripts/tts/synth.mjs --script=<id> --provider=fish --wire
 *   node scripts/tts/synth.mjs --script=<id> --provider=fish --narrator=gemini  # fixed Gemini announcer
 */

import { readFileSync, mkdirSync, writeFileSync, existsSync, copyFileSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { withLock } from "./lock.mjs";
import { loadEpisodes, replaceAllEpisodes } from "../lib/tts-episodes.mjs";
import { sfxClip, roomToneMix, SFX_CUES } from "./sfx.mjs";
import { geminiNarratorWav, NARRATOR_VOICE } from "./gemini-narrator.mjs";

const SHELL_ENV_KEYS = new Set(Object.keys(process.env));
function loadEnv(file, { override = false } = {}) {
  try {
    for (const line of readFileSync(resolve(process.cwd(), file), "utf-8").split("\n")) {
      const t = line.trim(); if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("="); if (i === -1) continue;
      const k = t.slice(0, i).trim(); let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (SHELL_ENV_KEYS.has(k)) continue;
      if (override || process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
// .env.local wins (Next.js convention) so a stale .env key cannot shadow the real one.
loadEnv(".env"); loadEnv(".env.local", { override: true });

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const scriptId = arg("script", "");
if (!scriptId) { console.error("✗ --script=<id> required (file in src/data/tts/scripts/)"); process.exit(1); }
const PROVIDER = (arg("provider", process.env.TTS_PROVIDER || "gemini")).toLowerCase();
if (!["gemini", "fish", "elevenlabs", "polly"].includes(PROVIDER)) {
  console.error(`✗ unknown --provider "${PROVIDER}" (gemini|fish|elevenlabs|polly)`);
  process.exit(1);
}
// --wire = product mode: write the render to public/drills/audio/<id>.mp3 and a
// CLEAN episodes.json entry (drill.id=<id>, source=listening/<id>, no "tts" /
// no provider name), then leave the R2 upload to scripts/tts/upload-r2.mjs.
// Mirrors synth-free.py --wire so the Gemini path produces the same product
// branding as the Kokoro path. Without --wire, legacy self-upload behaviour
// (key tts/<id>.mp3) is preserved.
const WIRE = process.argv.includes("--wire");
// --local: render and stitch only — no upload, no episode write. For listening tests.
const LOCAL_ONLY = process.argv.includes("--local");
// --narrator=gemini: every Narrator turn is the one fixed Gemini announcer
// (gemini-narrator.mjs); the speakers stay on --provider. A failed narrator
// render must fail the job so a Fish-only recording is never published as a
// Fish + Gemini render.
const NARRATOR = String(arg("narrator", process.env.TTS_NARRATOR || "")).toLowerCase();

// Gemini's prebuilt voices (accent-flexible — the British accent comes from the
// per-turn style prompt). Scripts may name these directly or use a legacy alias.
const GEMINI_VOICES = new Set(
  ["Zephyr","Puck","Charon","Kore","Fenrir","Leda","Orus","Aoede","Callirrhoe",
   "Autonoe","Enceladus","Iapetus","Umbriel","Algieba","Despina","Erinome",
   "Algenib","Rasalgethi","Laomedeia","Achernar","Alnilam","Schedar","Gacrux",
   "Pulcherrima","Achird","Zubenelgenubi","Vindemiatrix","Sadachbia",
   "Sadaltager","Sulafat"].map((v) => v.toLowerCase()),
);
// Legacy ElevenLabs alias → a distinct Gemini voice (male/female preserved).
const LEGACY_TO_GEMINI = {
  daniel: "Charon", george: "Puck", eric: "Puck", brian: "Orus",
  lily: "Kore", sarah: "Kore", alice: "Aoede", matilda: "Leda",
};
// Kokoro British voice ids → Gemini (so existing scripts re-render without voice edits).
const KOKORO_TO_GEMINI = {
  bm_george: "Puck", bm_daniel: "Charon", bm_fable: "Fenrir", bm_lewis: "Orus",
  bf_alice: "Aoede", bf_emma: "Kore", bf_isabella: "Leda", bf_lily: "Despina",
};
// Gemini voice → a British ElevenLabs voice (so Gemini-named scripts render on EL).
const GEMINI_TO_ELEVEN = {
  charon: "Daniel", algenib: "Daniel", iapetus: "Daniel",
  puck: "George", orus: "Brian", fenrir: "Brian", enceladus: "Brian",
  kore: "Lily", zephyr: "Lily", aoede: "Alice", leda: "Matilda", despina: "Alice",
};
// Kokoro British ids → the same ElevenLabs British set.
const KOKORO_TO_ELEVEN = {
  bm_george: "George",
  bm_daniel: "Daniel",
  bm_fable: "Brian",
  bm_lewis: "Brian",
  bf_alice: "Alice",
  bf_emma: "Lily",
  bf_isabella: "Matilda",
  bf_lily: "Lily",
};

// Kokoro voice → Amazon Polly British Neural voice ID.
// Polly has 4 British Neural voices: Brian (M), Amy (F), Emma (F), Arthur (M).
const KOKORO_TO_POLLY = {
  bm_george:  "Brian",   // deep, formal → Brian
  bm_daniel:  "Arthur",  // neutral, calm → Arthur
  bm_fable:   "Brian",   // casual, friendly → Brian (no 3rd male option)
  bm_lewis:   "Arthur",  // confident, measured → Arthur
  bf_alice:   "Amy",     // warm, mid-register → Amy
  bf_emma:    "Emma",    // clear, authoritative → Emma
  bf_isabella:"Amy",     // younger, energetic → Amy
  bf_lily:    "Emma",    // soft, thoughtful → Emma
};
// Also accept Gemini voice names in scripts (via legacy alias path).
const GEMINI_TO_POLLY = {
  charon: "Brian", algenib: "Brian", iapetus: "Brian", puck: "Brian",
  orus: "Brian", fenrir: "Brian", enceladus: "Brian",
  kore: "Emma", zephyr: "Amy", aoede: "Amy", leda: "Emma", despina: "Amy",
};
// Scripts may already name a Polly Neural en-GB voice.
const POLLY_NEURAL_GB = {
  brian: "Brian", amy: "Amy", emma: "Emma", arthur: "Arthur",
};

// Kokoro / Gemini / short aliases → Fish Audio British library reference_ids.
// Scripts may also pass a raw 32-char hex model id.
const FISH_BRITISH = {
  // Narrator / formal male
  bm_george: "65c0b8155c464a648161af8877404f11", // Brian British
  puck: "65c0b8155c464a648161af8877404f11",
  brian: "65c0b8155c464a648161af8877404f11",
  narrator: "65c0b8155c464a648161af8877404f11",
  // Clear / authoritative female
  bf_emma: "7da08ad79a8a4492b2c6b54091499922", // british female
  kore: "7da08ad79a8a4492b2c6b54091499922",
  lily: "7da08ad79a8a4492b2c6b54091499922",
  // Warm / younger female
  bf_alice: "a30df91a10b346b9bcb2512010d2cb44", // British woman 1
  bf_isabella: "a30df91a10b346b9bcb2512010d2cb44",
  aoede: "a30df91a10b346b9bcb2512010d2cb44",
  leda: "a30df91a10b346b9bcb2512010d2cb44",
  // Soft thoughtful female
  bf_lily: "8a6bdd6f059f40c4ab33beee0e483f1c", // British Female Assent
  despina: "8a6bdd6f059f40c4ab33beee0e483f1c",
  // Neutral / calm male
  bm_daniel: "e5f3047b09ab468da84ca21e3f511680", // british male calm
  charon: "e5f3047b09ab468da84ca21e3f511680",
  // Casual conversational male
  bm_fable: "538f05d40ae34e25ad563531e1f57e0c", // Conversational British Male
  fenrir: "538f05d40ae34e25ad563531e1f57e0c",
  // Measured senior male
  bm_lewis: "1c591f7947194c7da9f0fc76ea924bc0", // british voice over 2.0
  orus: "1c591f7947194c7da9f0fc76ea924bc0",
};

/** Larger British cast pools — rotated per script id so drills don't all sound identical. */
const FISH_MALE_POOL = [
  { id: "65c0b8155c464a648161af8877404f11", label: "Brian British" },
  { id: "538f05d40ae34e25ad563531e1f57e0c", label: "Conversational British Male" },
  { id: "1c591f7947194c7da9f0fc76ea924bc0", label: "british voice over 2.0" },
  { id: "72324f5951924b2eb27faaf5630153b4", label: "David British Storyteller" },
  { id: "55f0cafef00f4e16808bcd75c4b41a6f", label: "Henry British Narrator" },
  { id: "c7882ea59889473cb667d3c7b16cd6f1", label: "British Reporter" },
  { id: "e5f3047b09ab468da84ca21e3f511680", label: "british male calm" },
  { id: "fe2cbfe8efe0440cb80634b2f6c67ab5", label: "man british" },
];
const FISH_FEMALE_POOL = [
  { id: "7da08ad79a8a4492b2c6b54091499922", label: "british female" },
  { id: "a30df91a10b346b9bcb2512010d2cb44", label: "British woman 1" },
  { id: "8a6bdd6f059f40c4ab33beee0e483f1c", label: "British Female Assent" },
  { id: "91f2fedea8bc4465a6c668b2776be809", label: "British Female" },
  { id: "00866e8eac9f42e8ae7c8ba9a29c6060", label: "British female 1" },
  { id: "6a4538c3ff9048649b0956519fd5e58c", label: "British Female News Reader" },
  { id: "aa48618fd40249c3869bef0aa89a0041", label: "British Female Traveller" },
  { id: "89f41ea230034706881f85a8227d6ab9", label: "British female narrator" },
  { id: "dfe57d0b70bc4fc786c797ebc1b6e7cd", label: "Young British Female" },
  { id: "b7e280a9212a46a6874ef9639825bd44", label: "Confident British Female" },
];
const GEMINI_MALE_POOL = ["Puck", "Charon", "Fenrir", "Orus", "Algenib", "Iapetus", "Enceladus"];
const GEMINI_FEMALE_POOL = ["Kore", "Aoede", "Leda", "Despina", "Zephyr"];

function hashId(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function isFemaleVoiceName(name) {
  const n = String(name).trim().toLowerCase();
  if (/^[a-f0-9]{32}$/i.test(n)) return false; // raw id — gender unknown
  if (n === "female") return true;
  if (n === "male") return false;
  if (n.startsWith("bf_") || n.startsWith("af_")) return true;
  if (n.startsWith("bm_") || n.startsWith("am_")) return false;
  return ["kore", "aoede", "leda", "despina", "zephyr", "emma", "alice", "isabella", "lily"].includes(n);
}

/**
 * A script declares its cast, not a provider's voice ids.
 *
 * New scripts carry `speakers` — name, gender hint, role — so one script can be
 * rendered with any provider; the older `voices` form hard-codes one provider's
 * ids and cannot. Every cast assigner below still works off the `voices` shape,
 * so a `speakers` script is normalised into it here, with the gender hint
 * standing in for the voice name that `isFemaleVoiceName` would have read.
 * Without this the fish and elevenlabs paths crash on `Object.keys(undefined)`
 * — which is how a script that validated cleanly still failed to synthesise.
 */
function castFromSpeakers(speakers) {
  const out = {};
  for (const sp of speakers ?? []) {
    if (!sp?.name) continue;
    out[sp.name] = String(sp.gender ?? "").toLowerCase() === "female" ? "female" : "male";
  }
  return out;
}

function pickFromPool(pool, start, used) {
  for (let k = 0; k < pool.length; k++) {
    const c = pool[(start + k) % pool.length];
    const key = typeof c === "string" ? c : c.id;
    if (!used.has(key)) {
      used.add(key);
      return c;
    }
  }
  return pool[start % pool.length];
}

/** Rotate British casts per script so consecutive drills don't share the same 3 voices. */
function assignRotatedFishCast(id, voices) {
  const h = hashId(id);
  const used = new Set();
  const out = {};
  const speakers = Object.keys(voices);
  speakers.sort((a, b) => (a === "Narrator" ? -1 : b === "Narrator" ? 1 : a.localeCompare(b)));
  speakers.forEach((sp, idx) => {
    const name = voices[sp];
    if (/^[a-f0-9]{32}$/i.test(String(name).trim())) {
      out[sp] = { id: String(name).trim(), name: String(name) };
      used.add(out[sp].id);
      return;
    }
    const female = isFemaleVoiceName(name);
    const pool = female ? FISH_FEMALE_POOL : FISH_MALE_POOL;
    const start = (h + idx * 41 + hashId(sp)) % pool.length;
    const pick = pickFromPool(pool, start, used);
    out[sp] = { id: pick.id, name: pick.label };
  });
  return out;
}

function assignRotatedGeminiCast(id, voices) {
  const h = hashId(id);
  const used = new Set();
  const out = {};
  const speakers = Object.keys(voices);
  speakers.sort((a, b) => (a === "Narrator" ? -1 : b === "Narrator" ? 1 : a.localeCompare(b)));
  speakers.forEach((sp, idx) => {
    const name = voices[sp];
    const resolved = resolveGeminiVoice(name);
    const female =
      isFemaleVoiceName(name) ||
      (resolved && GEMINI_FEMALE_POOL.map((x) => x.toLowerCase()).includes(resolved.toLowerCase()));
    const pool = female ? GEMINI_FEMALE_POOL : GEMINI_MALE_POOL;
    const start = (h + idx * 37 + hashId(sp)) % pool.length;
    out[sp] = pickFromPool(pool, start, used);
  });
  return out;
}

function resolveFishVoice(name) {
  const raw = String(name).trim();
  const n = raw.toLowerCase();
  if (/^[a-f0-9]{32}$/i.test(raw)) return raw; // raw Fish model id
  if (FISH_BRITISH[n]) return FISH_BRITISH[n];
  return null;
}

function resolveGeminiVoice(name) {
  const raw = String(name).trim();
  const n = raw.toLowerCase();
  if (GEMINI_VOICES.has(n)) return raw; // already a Gemini voice name
  if (KOKORO_TO_GEMINI[n]) return KOKORO_TO_GEMINI[n];
  if (LEGACY_TO_GEMINI[n]) return LEGACY_TO_GEMINI[n];
  return null;
}

// Gemini TTS often returns HTTP 200 + finishReason OTHER and no audio for
// compact phone numbers ("Yes, 07700 900412 is correct.") and long
// comma-digit dictation. Same text can succeed on a later attempt. Vary the
// spoken form (not the script / transcript) and back off like a soft 429.
const GEMINI_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const GEMINI_COMMA_DIGIT_RE = new RegExp(
  String.raw`\b(?:(?:zero|oh|nought|one|two|three|four|five|six|seven|eight|nine),\s*){2,}(?:zero|oh|nought|one|two|three|four|five|six|seven|eight|nine)\.?\b`,
  "i",
);

function extractGeminiAudio(j) {
  const parts = j.candidates?.[0]?.content?.parts || [];
  for (const p of parts) {
    const data = p.inlineData || p.inline_data;
    if (data?.data) return data;
  }
  return null;
}

function expandDigitRuns(text) {
  return String(text).replace(/\b\d[\d\s]{5,}\d\b/g, (m) => {
    const digits = m.replace(/\D/g, "");
    if (digits.length < 6 || digits.length > 16) return m;
    const words = [...digits].map((d) => GEMINI_ONES[Number(d)] ?? d);
    if (digits.length === 11) return `${words.slice(0, 5).join(" ")}, ${words.slice(5).join(" ")}`;
    return words.join(" ");
  });
}

function periodizeCommaDigits(text) {
  return String(text).replace(new RegExp(GEMINI_COMMA_DIGIT_RE.source, "gi"), (m) => {
    const words = m.replace(/\./g, "").split(/,\s*/).map((s) => s.trim()).filter(Boolean);
    return `${words.join(". ")}.`;
  });
}

function geminiSpeakVariants(text) {
  const seen = new Set();
  const out = [];
  const add = (s) => {
    const t = String(s || "").trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };
  add(text);
  add(periodizeCommaDigits(text));
  add(expandDigitRuns(text));
  add(periodizeCommaDigits(expandDigitRuns(text)));
  return out;
}

function geminiPromptVariants(line, style) {
  // Gemini has no numeric rate control — the pace phrase is the knob.
  const pace = SPEED < 1 ? "at a slow, deliberate pace" : "at a clear and measured pace";
  return [
    `Read the following line aloud in a natural British English accent, ${style}, ${pace}. Speak only the line, nothing else:\n\n${line}`,
    `Read this dialogue line aloud in a natural British English accent, ${style}, clearly and ${pace}. Speak only the line:\n\n${line}`,
    `Speak the following line in British English, ${style}. Do not add extra words:\n\n${line}`,
    line,
  ];
}

function toElevenName(name) {
  const n = String(name).trim().toLowerCase();
  return KOKORO_TO_ELEVEN[n] || GEMINI_TO_ELEVEN[n] || name;
}

const scriptPath = join(process.cwd(), "src/data/tts/scripts", `${scriptId}.json`);
if (!existsSync(scriptPath)) { console.error(`✗ No script at ${scriptPath}`); process.exit(1); }
const script = JSON.parse(readFileSync(scriptPath, "utf8"));
if (!script.voices) script.voices = castFromSpeakers(script.speakers);

// ── delivery rate ───────────────────────────────────────────────────────────
// Every script renders at the voice's natural pace, whatever its difficulty —
// slowing down is the listener's choice, via the player's speed control. A
// one-off run can still pass TTS_SPEED=0.95; it uses each provider's own rate
// control (Fish prosody, Polly SSML, ElevenLabs voice speed, a Gemini pace
// prompt) — never a post-hoc ffmpeg time-stretch — so fidelity is untouched.
const SPEED = Number(process.env.TTS_SPEED || 1);
if (!Number.isFinite(SPEED) || SPEED < 0.7 || SPEED > 1.2) {
  console.error(`✗ speed ${SPEED} out of range (0.7–1.2)`);
  process.exit(1);
}
if (SPEED !== 1) console.log(`▸ speaking at ${Math.round(SPEED * 100)}% rate`);

// Studio jobs skip the general validator, so protect the spoken product opener
// here as well. The narrator clip is the first clip in the final MP3.
if (script.turns?.[0]?.speaker !== "Narrator" || !/^Get9\b/i.test(script.turns[0].text.trim())) {
  throw new Error(`Script ${scriptId} must start with a Narrator line saying Get9`);
}

// ── gate on the validator (warnings are fine; ERRORs abort) ─────────────────
if (!process.argv.includes("--skip-validate")) {
  try {
    execFileSync("node", [join(process.cwd(), "scripts/tts/validate.mjs"), scriptPath], { stdio: "inherit" });
  } catch {
    console.error("\n✗ Validation failed — fix the ERRORs above, or re-run with --skip-validate to override.");
    process.exit(1);
  }
}

// Per-speaker delivery style (Gemini only — EL gets accent from the voice itself).
const DEFAULT_STYLE = { Narrator: "in a calm, clear, authoritative tone, like an IELTS exam announcer" };
const styleFor = (sp) => (script.styles && script.styles[sp]) || DEFAULT_STYLE[sp] || "in a natural, warm, conversational tone";

// Provider-scoped tmp so Gemini resume wavs never mix into Fish/Polly renders.
const tmp = `/tmp/tts/${scriptId}/${PROVIDER}`; mkdirSync(tmp, { recursive: true });
// Resume reuses cached turn wavs — drop them when the speed changed, or a
// re-render at a new rate would silently stitch old-rate audio back in.
const speedMarker = join(tmp, ".speed");
const renderVersion = `${SPEED}|${PROVIDER === "gemini" ? (process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts") : PROVIDER}|3.8-raw-wav-v2|fish-wav-qg-trim-natural-pace-v8`;
const cachedSpeed = existsSync(speedMarker) ? readFileSync(speedMarker, "utf8").trim() : null;
if (cachedSpeed !== null && cachedSpeed !== renderVersion) {
  console.log("▸ render settings changed; clearing cached turns");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
}
writeFileSync(speedMarker, renderVersion);

// ── resolve voices per provider ─────────────────────────────────────────────
let GEMINI_KEYS = [], geminiKeyIdx = 0, geminiRotateStreak = 0, GEMINI_MODEL;
let FISH_KEY, FISH_MODEL, EL_KEY, EL_MODEL, pollyClient, voiceRef = {};
const geminiKey = () => GEMINI_KEYS[geminiKeyIdx];
/** Rotate to next key on 429. After a full cycle of exhausted keys, cool down before retrying. */
const rotateGeminiKey = async (reason) => {
  if (GEMINI_KEYS.length <= 1) return false;
  const from = geminiKeyIdx;
  geminiKeyIdx = (geminiKeyIdx + 1) % GEMINI_KEYS.length;
  geminiRotateStreak += 1;
  console.log(`    …rotating Gemini key ${from + 1}→${geminiKeyIdx + 1}/${GEMINI_KEYS.length} (${reason})`);
  if (geminiRotateStreak >= GEMINI_KEYS.length) {
    geminiRotateStreak = 0;
    // Don't sit in a long cool-down loop — let the caller fall back to Fish.
    console.log("    …all keys 429'd this round — aborting Gemini (caller may fall back)");
    return false;
  }
  return true;
};
if (PROVIDER === "gemini") {
  const multi = (process.env.GEMINI_API_KEYS || "").split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
  const single = process.env.GEMINI_API_KEY ? [process.env.GEMINI_API_KEY] : [];
  GEMINI_KEYS = [...new Set(multi.length ? multi : single)];
  GEMINI_MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
  if (!GEMINI_KEYS.length) { console.error("✗ GEMINI_API_KEY or GEMINI_API_KEYS not set in .env"); process.exit(1); }
  console.log(`Gemini TTS model=${GEMINI_MODEL} · keys=${GEMINI_KEYS.length}`);
  if (process.env.TTS_FIXED_CAST === "1") {
    for (const [sp, name] of Object.entries(script.voices)) {
      const v = resolveGeminiVoice(name);
      if (!v) { console.error(`✗ Voice "${name}" (${sp}) is not a Gemini voice or known alias`); process.exit(1); }
      voiceRef[sp] = v;
    }
  } else {
    voiceRef = assignRotatedGeminiCast(scriptId, script.voices);
  }
  console.log(`  Voice mapping: ${Object.entries(voiceRef).map(([k, v]) => `${k}→${v}`).join(", ")}`);
} else if (PROVIDER === "polly") {
  const region = process.env.AWS_REGION || "us-east-1";
  pollyClient = new PollyClient({ region });
  console.log(`Using Amazon Polly (region: ${region})`);
  for (const [sp, name] of Object.entries(script.voices)) {
    const n = String(name).trim().toLowerCase();
    const pollyVoice = KOKORO_TO_POLLY[n] || GEMINI_TO_POLLY[n] || POLLY_NEURAL_GB[n];
    if (!pollyVoice) { console.error(`✗ No Polly mapping for voice "${name}" (${sp}). Add it to KOKORO_TO_POLLY.`); process.exit(1); }
    voiceRef[sp] = pollyVoice;
  }
  const voices = [...new Set(Object.values(voiceRef))];
  console.log(`  Voice mapping: ${Object.entries(voiceRef).map(([k, v]) => `${k}→${v}`).join(", ")}`);
  console.log(`  Polly voices used: ${voices.join(", ")}`);
} else if (PROVIDER === "fish") {
  FISH_KEY = process.env.FISH_API_KEY;
  FISH_MODEL = process.env.FISH_TTS_MODEL || "s2.1-pro-free";
  if (!FISH_KEY) { console.error("✗ FISH_API_KEY not set"); process.exit(1); }
  console.log(`Fish Audio model=${FISH_MODEL}`);
  if (process.env.TTS_FIXED_CAST === "1") {
    for (const [sp, name] of Object.entries(script.voices)) {
      const id = resolveFishVoice(name);
      if (!id) {
        console.error(`✗ Voice "${name}" (${sp}) has no Fish British mapping. Pass a 32-char fish model id or a known alias.`);
        process.exit(1);
      }
      voiceRef[sp] = { id, name: String(name) };
    }
  } else {
    voiceRef = assignRotatedFishCast(scriptId, script.voices);
  }
  console.log(`  Voice mapping: ${Object.entries(voiceRef).map(([k, v]) => `${k}→${v.name}`).join(", ")}`);
} else {
  EL_KEY = process.env.ELEVENLABS_API_KEY;
  EL_MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
  if (!EL_KEY) { console.error("✗ ELEVENLABS_API_KEY not set in .env"); process.exit(1); }
  console.log("Resolving ElevenLabs voices…");
  const vres = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": EL_KEY } });
  if (!vres.ok) { console.error(`✗ /v1/voices ${vres.status}: ${await vres.text()}`); process.exit(1); }
  const library = (await vres.json()).voices || [];
  const byName = new Map();
  for (const v of library) {
    byName.set(v.name.toLowerCase(), v.voice_id);
    byName.set(v.name.split(" - ")[0].trim().toLowerCase(), v.voice_id); // base name before " - descriptor"
  }
  for (const [sp, name] of Object.entries(script.voices)) {
    const elName = toElevenName(name);
    const id = byName.get(String(elName).toLowerCase());
    if (!id) {
      console.error(`✗ Voice "${name}"→"${elName}" (${sp}) not in your ElevenLabs library.`);
      console.error(`  Available: ${library.map((v) => v.name).join(", ")}`);
      process.exit(1);
    }
    voiceRef[sp] = { id, name: elName };
  }
}

function ssmlRate(text, speed) {
  const escaped = String(text)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  return `<speak><prosody rate="${Math.round(speed * 100)}%">${escaped}</prosody></speak>`;
}

// ── one turn → audio buffer (kind: "pcm"+rate for gemini, "mp3" for el/polly) ─
// ── Fish spoken form ────────────────────────────────────────────────────────
// The transcript keeps the printed form (ME14 8RX, BK4492); Fish gets the form a
// person would say. Measured with whisper: Fish reads "ME14" as the word "me" +
// fourteen, so a student never hears the letters the answer needs. Digits go as
// English words too: after "M, E," the voice read "14, 8" as the French
// "quatorze, huit" (s1-adult-ballet-enrolment, whisper-checked).
const FISH_TONES = new Set([
  "happy", "calm", "confident", "surprised", "curious", "uncertain", "doubtful", "confused",
  "hesitant", "relieved", "apologetic", "worried", "amused", "thoughtful", "warm", "friendly",
  "excited", "disappointed", "sighing", "chuckling", "soft", "emphasis", "hurried", "polite",
]);
const spellLetters = (s) => s.split("").map((c) => (/[A-Z]/.test(c) ? `${c},` : c)).join(" ").replace(/\s+/g, " ");
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
// A postcode district number the way a Briton says it: 4 → "four", 14 → "fourteen".
const districtWord = (n) => {
  const v = Number(n);
  if (n.length === 1) return ONES[v];
  if (v >= 10 && v < 20) return TEENS[v - 10];
  if (n[0] !== "0") return v % 10 ? `${TENS[Math.floor(v / 10)]}-${ONES[v % 10]}` : TENS[v / 10];
  return n.split("").map((c) => ONES[+c]).join(", ");
};
const digitWords = (n) => n.split("").map((c) => ONES[+c]).join(", ");
export function fishSpokenText(text, tone) {
  let t = String(text)
    // Full UK postcode: ME14 8RX → "M, E, fourteen, eight, R, X"
    .replace(/\b([A-Z]{1,2})(\d{1,2})([A-Z]?) ?(\d)([A-Z]{2})\b/g,
      (_, a, d, x, n, b) => [spellLetters(a), districtWord(d), x, ONES[+n], spellLetters(b)].filter(Boolean).join(", ").replace(/,(\s*,)+/g, ",").replace(/,\s*$/, ""))
    // Inward half on its own ("The second half — 8RX?")
    .replace(/\b(\d)([A-Z]{2})\b/g, (_, n, b) => `${ONES[+n]}, ${spellLetters(b).replace(/,\s*$/, "")}`)
    // Letter+digit refs: BK4492 → "B, K, four, four, nine, two"
    .replace(/\b([A-Z]{2,3})(\d{2,})\b/g, (_, a, d) => `${spellLetters(a)} ${digitWords(d)}`)
    // Any other capitals-and-digits code, one character at a time: WEST8BP →
    // "W, E, S, T, eight, B, P"
    // Clock times ("10PM") are words, not codes: leave them for the voice.
    .replace(/\b(?=[A-Z\d]*\d)(?=[A-Z\d]*[A-Z])[A-Z\d]{3,}\b/g, (m) => (/^\d{1,4}[AP]M$/.test(m) ? m : m.split("").map((c) => (/\d/.test(c) ? ONES[+c] : c)).join(", ")))
    // Digits inside an already-spelled code: "C, O, 7, 9, B, J" → "C, O, seven, nine, B, J"
    .replace(/\b[A-Z\d](?:, ?[A-Z\d]\b)+/g, (m) => (/\d/.test(m) && /[A-Z]/.test(m) ? m.replace(/\d/g, (c) => ONES[+c]) : m));
  const tag = String(tone || "").trim().toLowerCase();
  if (tag && FISH_TONES.has(tag)) t = `[${tag}] ${t}`;
  return t;
}

async function ttsTurn(text, ref, style, tone) {
  if (PROVIDER === "polly") {
    let last = "";
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        // Neural Polly honours <prosody rate> but not pitch — plain text at full rate.
        const cmd = new SynthesizeSpeechCommand({
          Text: SPEED === 1 ? text : ssmlRate(text, SPEED),
          TextType: SPEED === 1 ? "text" : "ssml",
          OutputFormat: "mp3",
          VoiceId: ref, Engine: "neural", LanguageCode: "en-GB",
        });
        const res = await pollyClient.send(cmd);
        const chunks = [];
        for await (const chunk of res.AudioStream) chunks.push(chunk);
        return { buf: Buffer.concat(chunks), kind: "mp3" };
      } catch (err) {
        last = err.message || String(err);
        if (!["ThrottlingException", "ServiceUnavailableException"].includes(err.name)) break;
        await new Promise((res) => setTimeout(res, 2000 * attempt));
      }
    }
    throw new Error(last);
  }
  if (PROVIDER === "elevenlabs") {
    const body = {
      text,
      model_id: EL_MODEL,
      voice_settings: {
        stability: 0.45, similarity_boost: 0.75, style: 0.15, use_speaker_boost: true,
        ...(SPEED === 1 ? {} : { speed: Number(SPEED.toFixed(2)) }),
      },
    };
    let last = "";
    for (let attempt = 1; attempt <= 4; attempt++) {
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ref.id}?output_format=mp3_44100_128`, {
        method: "POST", headers: { "xi-api-key": EL_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (r.ok) return { buf: Buffer.from(await r.arrayBuffer()), kind: "mp3" };
      last = `${r.status}: ${(await r.text()).slice(0, 200)}`;
      if (![429, 500, 503].includes(r.status)) break;
      await new Promise((res) => setTimeout(res, 2000 * attempt));
    }
    throw new Error(last);
  }
  if (PROVIDER === "fish") {
    // Accent comes from the British library voice; keep delivery measured for IELTS.
    // WAV, not MP3: every turn is decoded, normalised and re-encoded into the
    // final MP3, so an MP3 here meant two lossy passes. quality-guard is Fish's
    // server-side reliability check (free on every tier).
    const body = {
      text: fishSpokenText(text, tone),
      reference_id: ref.id,
      format: "wav",
      features: ["quality-guard"],
      normalize: true,
      temperature: 0.55,
      top_p: 0.7,
      prosody: { speed: Number(SPEED.toFixed(2)), volume: 0, normalize_loudness: true },
    };
    let last = "";
    const MAX = 6;
    for (let attempt = 1; attempt <= MAX; attempt++) {
      let waitMs = 0;
      try {
        const r = await fetch("https://api.fish.audio/v1/tts", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${FISH_KEY}`,
            "Content-Type": "application/json",
            model: FISH_MODEL,
          },
          body: JSON.stringify(body),
        });
        if (r.ok) return { buf: Buffer.from(await r.arrayBuffer()), kind: "wav" };
        last = `${r.status}: ${(await r.text()).slice(0, 200)}`;
        if (![429, 500, 503].includes(r.status)) break;
        waitMs = r.status === 429 ? 8000 * attempt : 1500 * attempt;
      } catch (e) {
        // Network-level failure: UND_ERR_HEADERS_TIMEOUT / UND_ERR_BODY_TIMEOUT
        // / ECONNRESET. fetch() *throws* these rather than returning a
        // response, so the status checks above never see them — without this
        // catch a single API blip aborts the whole drill mid-render and the
        // turns synthesized so far are wasted.
        last = `network ${e?.cause?.code || e?.message || e}`;
        waitMs = 3000 * attempt;
      }
      if (attempt === MAX) break;
      console.log(`    …${last}, retrying in ${Math.round(waitMs / 1000)}s (attempt ${attempt}/${MAX})`);
      await new Promise((res) => setTimeout(res, waitMs));
    }
    throw new Error(last);
  }
  // Gemini 3.8 treats text as the verbatim transcript. Keep legacy prompt
  // variants only when an older model is explicitly selected.
  const is38 = GEMINI_MODEL.startsWith("gemini-3.8-");
  const speakVariants = is38 ? [text] : geminiSpeakVariants(text);
  let last = "";
  // attempts × key rotations — when one key's daily/minute quota is exhausted, try the next.
  const maxAttempts = 8 * Math.max(1, GEMINI_KEYS.length);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const speak = speakVariants[(attempt - 1) % speakVariants.length];
    const wraps = is38 ? [speak] : geminiPromptVariants(speak, style);
    const prompt = wraps[Math.floor((attempt - 1) / speakVariants.length) % wraps.length];
    const pace = SPEED < 1 ? "slightly slower, with natural pauses" : "at a clear, measured exam pace";
    const body = {
      contents: [{ parts: [{ text: prompt, ...(is38 ? { speech_metadata: { style: `Natural British English (en-GB) pronunciation; ${style}; ${pace}. Keep the recording conversational and intelligible.` } } : {}) }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: ref } } } },
    };
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${geminiKey()}`;
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok) {
      const j = await r.json();
      const audio = extractGeminiAudio(j);
      if (audio) {
        geminiRotateStreak = 0; // success — reset exhaustion streak
        const buf = Buffer.from(audio.data, "base64");
        const mime = audio.mimeType || audio.mime_type || "";
        if (/audio\/wav/i.test(mime) || buf.toString("ascii", 0, 4) === "RIFF") {
          return { buf, kind: "wav" };
        }
        const rate = mime.match(/rate=(\d+)/)?.[1] || "24000";
        return { buf, kind: "pcm", rate };
      }
      // 200 but no audio (finishReason OTHER) — flake / soft rate-limit, especially
      // on phone numbers and digit dictation. Same request often works after a pause
      // or with digits expanded to words.
      const cand = j.candidates?.[0] || {};
      const reason = cand.finishReason || cand.finish_reason || j.promptFeedback?.blockReason || "?";
      last = `no audio (finishReason ${reason})`;
      const waitMs = 5000 * Math.min(attempt, 4);
      const rewritten = speak !== text ? ", rewritten digits" : "";
      console.log(`    …${last}, retrying in ${Math.round(waitMs / 1000)}s (attempt ${attempt}/${maxAttempts}${rewritten})`);
      await new Promise((res) => setTimeout(res, waitMs));
      continue;
    }
    const errText = await r.text();
    last = `${r.status}: ${errText.slice(0, 280)}`;
    if (/prepayment credits are depleted/i.test(errText)) {
      console.error(
        "    ✗ Gemini prepaid credits are empty. Add credit at https://ai.studio/projects — then retry Generate.",
      );
      break;
    }
    if (![429, 500, 503].includes(r.status)) break;
    // On 429, rotate to the next key (per-key daily/minute caps).
    if (r.status === 429 && (await rotateGeminiKey("429 quota"))) {
      continue;
    }
    const waitMs = r.status === 429 ? 15000 * Math.min(attempt, 6) : 1500 * Math.min(attempt, 6);
    const waitSec = Math.round(waitMs / 1000);
    if (r.status === 429) {
      console.log(
        `    …Gemini quota (429) — still generating. Waiting ${waitSec}s then retry ${attempt}/${maxAttempts}`,
      );
    } else {
      console.log(`    …${r.status}, retrying in ${waitSec}s (attempt ${attempt}/${maxAttempts})`);
    }
    await new Promise((res) => setTimeout(res, waitMs));
  }
  throw new Error(last);
}

// ── Gemini announcer first, before any turn is stitched ────────────────────
const narratorWavs = new Map();
if (NARRATOR === "gemini") {
  for (let i = 0; i < script.turns.length; i++) {
    if (script.turns[i].speaker !== "Narrator") continue;
    narratorWavs.set(i, await geminiNarratorWav(script.turns[i].text));
  }
  if (!narratorWavs.size) throw new Error("Gemini narrator requested, but the script has no Narrator turns");
  console.log(`▸ narrator: Gemini ${NARRATOR_VOICE} (${narratorWavs.size} line(s))`);
}
// studio-generate reads this to record which announcer the render has.
writeFileSync(join(tmp, ".narrator"), narratorWavs.size ? "gemini" : PROVIDER);

// ── synth each turn → loudnorm wav (44.1k mono for a clean concat) ───────────
// Resume: reuse existing loudnorm wavs in /tmp/tts/<id>/ (survives mid-run quota hits).
const parts = [];
for (let i = 0; i < script.turns.length; i++) {
  const turn = script.turns[i];
  const ref = voiceRef[turn.speaker];
  if (!ref) { console.error(`✗ Turn ${i} speaker "${turn.speaker}" not in voices map`); process.exit(1); }
  const wav = join(tmp, `${String(i).padStart(3, "0")}.wav`);
  const label = typeof ref === "string" ? ref : ref.name;

  const gapAfterMs = turn.gapAfterMs ?? (turn.speaker === "Narrator" ? 700 : 350);
  const sfxAfter = typeof turn.sfxAfter === "string" ? turn.sfxAfter : null;

  const narratorWav = narratorWavs.get(i);
  if (narratorWav) {
    parts.push({ wav: narratorWav, gapAfterMs, sfxAfter });
    console.log(`  ✓ ${i + 1}/${script.turns.length}  Narrator (Gemini ${NARRATOR_VOICE}): "${turn.text.slice(0, 48)}…"`);
    continue;
  }

  if (existsSync(wav) && readFileSync(wav).length > 1000) {
    parts.push({ wav, gapAfterMs, sfxAfter });
    console.log(`  ↩ ${i + 1}/${script.turns.length}  ${turn.speaker} (${label}): resume existing wav`);
    continue;
  }

  console.log(`  → ${i + 1}/${script.turns.length}  ${turn.speaker} (${label}): calling ${PROVIDER}…`);
  const out = await ttsTurn(turn.text, ref, styleFor(turn.speaker), turn.tone);
  // Gemini 3.8 may return WAV. Keep the API payload separate from the
  // normalised WAV: ffmpeg refuses to read and overwrite the same path.
  const inFile = join(tmp, `${String(i).padStart(3, "0")}.raw.${out.kind}`);
  writeFileSync(inFile, out.buf);
  const inArgs = out.kind === "pcm" ? ["-f", "s16le", "-ar", out.rate, "-ac", "1", "-i", inFile] : ["-i", inFile];
  // Fish pads every clip with 120–250 ms of silence at each end, which silently
  // lengthened every scripted gap. Trim it (keeping ~40 ms of air) for Fish.
  const trim = PROVIDER === "fish"
    ? "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.06,areverse,"
    : "";
  // Two-pass loudnorm: measure, then apply one constant gain (linear=true).
  // Single-pass undershoots on short clips — measured on a Fish render, the
  // 1–2 s replies ("The fourteenth — got it.", i.e. the answer echoes) landed
  // 2–3 dB under the turns around them.
  const LN = "loudnorm=I=-16:TP=-1.5:LRA=11";
  let lnFilter = LN;
  try {
    const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...inArgs, "-af", `${trim}${LN}:print_format=json`, "-f", "null", "-"], { encoding: "utf8" });
    // ffmpeg prints a status line after the JSON block — cut the block out.
    const err = String(r.stderr);
    const from = err.lastIndexOf("{");
    const m = JSON.parse(err.slice(from, err.indexOf("}", from) + 1));
    // loudnorm's linear mode stops short when the gain would breach true peak,
    // which is exactly the short, punchy clip. Apply the full gain and let a
    // limiter catch the peaks (0.79 ≈ -2 dBFS, headroom for the room tone + MP3 encode) instead.
    const inI = Number(m.input_i);
    if (Number.isFinite(inI) && inI > -70) {
      const gain = Math.max(-12, Math.min(10, -16 - inI));
      lnFilter = `volume=${gain.toFixed(2)}dB,alimiter=limit=0.79:level=false:attack=3:release=40`;
    }
  } catch {}
  execFileSync("ffmpeg", ["-y", ...inArgs, "-af", `${trim}${lnFilter}`, "-ar", "44100", "-ac", "1", wav], { stdio: "ignore" });
  parts.push({ wav, gapAfterMs, sfxAfter });
  console.log(`  ✓ ${i + 1}/${script.turns.length}  ${turn.speaker} (${label}): "${turn.text.slice(0, 48)}…"`);
  // gentle inter-turn spacing (Gemini / Fish free-tier rate caps); EL/Polly need none
  const defaultDelay = PROVIDER === "gemini" ? 4000 : PROVIDER === "fish" ? 800 : 0;
  const delay = Number(process.env.TTS_TURN_DELAY_MS ?? defaultDelay);
  if (delay > 0 && i < script.turns.length - 1) await new Promise((res) => setTimeout(res, delay));
}

// ── build a silence clip + concat list (turn, gap, turn, gap …) ─────────────
function silence(ms) {
  const f = join(tmp, `sil-${ms}.wav`);
  if (!existsSync(f)) execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", String(ms / 1000), f], { stdio: "ignore" });
  return f;
}
const seq = [silence(250)]; // small lead-in
for (const p of parts) {
  seq.push(p.wav);
  // A cue lands *inside* the turn's gap, near its end — not in place of it. On
  // the narrator's 4s pre-question pause that means the student still gets the
  // reading time, and the phone rings just before the conversation opens, which
  // is the order a real paper uses. Putting the ring first would tell them to
  // start reading at the moment the talking begins.
  const clip = p.sfxAfter ? sfxClip(tmp, p.sfxAfter, scriptId) : null;
  if (p.sfxAfter && !clip) console.warn(`  ⚠ unknown sfxAfter "${p.sfxAfter}" — skipping cue (known: ${SFX_CUES.join(", ")})`);
  if (clip) {
    const tail = Math.min(300, Math.round(p.gapAfterMs * 0.25));
    seq.push(silence(Math.max(0, p.gapAfterMs - tail)), clip, silence(tail));
  } else {
    seq.push(silence(p.gapAfterMs));
  }
}
seq.push(silence(400)); // tail

const listFile = join(tmp, "concat.txt");
writeFileSync(listFile, seq.map((f) => `file '${f}'`).join("\n"));
const dryWav = join(tmp, `${scriptId}-dry.wav`);
execFileSync("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-ar", "44100", "-ac", "1", dryWav], { stdio: "ignore" });
// Room tone under the finished stitch — see sfx.mjs. Opt out with TTS_ROOM_TONE=0
// if a drill ever needs a clinically dead floor.
const finalMp3 = join(tmp, `${scriptId}.mp3`);
if (process.env.TTS_ROOM_TONE === "0") {
  execFileSync("ffmpeg", ["-y", "-i", dryWav, "-ar", "44100", "-b:a", "128k", finalMp3], { stdio: "ignore" });
} else {
  execFileSync("ffmpeg", ["-y", "-i", dryWav, "-filter_complex", `[0:a]anull[dry];${roomToneMix()}`, "-map", "[out]", "-ar", "44100", "-b:a", "128k", finalMp3], { stdio: "ignore" });
}
const durSec = Math.round(Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", finalMp3]).toString().trim()));
console.log(`\nStitched → ${finalMp3} (${Math.floor(durSec / 60)}:${String(durSec % 60).padStart(2, "0")})`);

// Normalize legacy / loose types to the app's QuestionType union so badges & filters work.
const TYPE_ALIASES = {
  form_completion: "note_completion",
  // Product label "Matching" = matching_information (not matching_features).
  matching: "matching_information",
};
const rawType = script.drill.group.type;
const questionType = TYPE_ALIASES[rawType] || rawType;
const group = { ...script.drill.group, type: questionType };
const transcript = script.turns.map((t) => `${t.speaker}: ${t.text}`).join("\n");
const manifestLock = join(process.cwd(), ".tmp", "episodes.json.lock");
/**
 * Read-modify-write the corpus under the same lock upload-r2.mjs takes, so
 * concurrent studio jobs (the admin console runs up to 4) cannot clobber each
 * other's entries. `mutate` gets a freshly-read manifest and mutates in place;
 * `replaceAllEpisodes` writes back only the files that changed and removes any
 * entry the mutation dropped.
 */
function patchManifest(mutate) {
  withLock(manifestLock, () => {
    const manifest = loadEpisodes();
    mutate(manifest);
    replaceAllEpisodes(manifest);
  });
}

if (LOCAL_ONLY) {
  console.log(`(local) Render kept at ${finalMp3} — nothing uploaded, no episode written.`);
  process.exit(0);
}

if (WIRE) {
  // ── product mode: clean local render + clean manifest; upload via upload-r2.mjs ──
  const publicDir = join(process.cwd(), "public", "drills", "audio");
  mkdirSync(publicDir, { recursive: true });
  const publicMp3 = join(publicDir, `${scriptId}.mp3`);
  copyFileSync(finalMp3, publicMp3);
  const audioUrl = `/drills/audio/${scriptId}.mp3`;
  console.log(`Public → ${publicMp3}`);

  const entry = {
    id: scriptId, title: script.title, section: script.section, durationSec: durSec, audioUrl,
    credit: "Get9 · original IELTS listening practice",
    ttsProvider: PROVIDER,
    drill: {
      id: scriptId, skill: "listening", questionType,
      source: `listening/${scriptId}`, difficulty: script.difficulty || "medium",
      ...(typeof script.rev === "number" ? { rev: script.rev } : {}),
      listening: {
        audioUrl,
        transcript,
        context: script.context,
        ...(script.mapImageUrl ? { mapImageUrl: script.mapImageUrl } : {}),
        ...(script.imagePrompt ? { imagePrompt: script.imagePrompt } : {}),
      },
      group, answers: script.drill.answers,
    },
  };
  // Replace clean row or any legacy tts-… / *-kokoro / *-edge rows for this script.
  const legacyIds = new Set([
    scriptId,
    `tts-${scriptId}`,
    `${scriptId}-kokoro`,
    `${scriptId}-edge`,
    `tts-${scriptId}-kokoro`,
    `tts-${scriptId}-edge`,
  ]);
  patchManifest((manifest) => {
    const matches = [];
    for (let i = 0; i < manifest.length; i++) {
      const e = manifest[i];
      if (legacyIds.has(e?.id) || legacyIds.has(e?.drill?.id)) matches.push(i);
    }
    if (matches.length) {
      // Keep the first match, drop duplicate legacy rows (e.g. clean + -kokoro).
      manifest[matches[0]] = entry;
      for (let j = matches.length - 1; j >= 1; j--) manifest.splice(matches[j], 1);
    } else {
      manifest.push(entry);
    }
  });
  console.log(`Wrote clean episode file → content/tts/episodes/ (drill id / source without tts)`);
  console.log(`Next: node scripts/tts/upload-r2.mjs ${scriptId}`);
} else {
  // ── legacy mode: self-upload to R2 (key tts/<id>.mp3) + tts-prefixed drill id ──
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, NEXT_PUBLIC_R2_PUBLIC_URL } = process.env;
  const key = `tts/${scriptId}.mp3`;
  let audioUrl = `/${key}`;
  if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET) {
    const client = new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
    const buf = readFileSync(finalMp3);
    await client.send(new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, Body: buf, ContentLength: buf.length,
      ContentType: "audio/mpeg", CacheControl: "public, max-age=31536000, immutable" }));
    audioUrl = `${(NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/+$/, "")}/${key}`;
    console.log(`Uploaded → ${audioUrl}`);
  } else {
    console.log("R2 not configured — skipped upload (audio stays local).");
  }
  const credit = PROVIDER === "elevenlabs" ? "Synthesized (ElevenLabs) — original script"
    : PROVIDER === "polly" ? "Synthesized (Amazon Polly) — original script"
    : PROVIDER === "fish" ? "Synthesized (Fish Audio) — original script"
    : "Synthesized (Gemini TTS) — original script";
  const entry = {
    id: scriptId, title: script.title, section: script.section, durationSec: durSec, audioUrl, credit,
    ttsProvider: PROVIDER,
    drill: {
      id: `tts-${scriptId}`, skill: "listening", questionType,
      source: `tts/${scriptId}`, difficulty: script.difficulty || "medium",
      listening: {
        audioUrl, transcript, context: script.context,
        ...(script.mapImageUrl ? { mapImageUrl: script.mapImageUrl } : {}),
        ...(script.imagePrompt ? { imagePrompt: script.imagePrompt } : {}),
      },
      group, answers: script.drill.answers,
    },
  };
  patchManifest((manifest) => {
    const idx = manifest.findIndex((e) => e.id === scriptId);
    if (idx >= 0) manifest[idx] = entry; else manifest.push(entry);
  }, { trailingNewline: false });
  console.log(`Wrote episode file → content/tts/episodes/`);
}
