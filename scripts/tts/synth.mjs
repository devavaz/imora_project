/**
 * TTS → IELTS listening audio. Supports three providers:
 *   - gemini      (default) — Gemini 2.5 TTS, accent forced via a style prompt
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
 *   node scripts/tts/synth.mjs --script=<id> --provider=elevenlabs # elevenlabs
 *   node scripts/tts/synth.mjs --script=<id> --provider=polly      # amazon polly
 *   GEMINI_TTS_MODEL=gemini-2.5-pro-preview-tts node scripts/tts/synth.mjs --script=<id>
 */

import { readFileSync, mkdirSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";

function loadEnv(file, { override = false } = {}) {
  try {
    for (const line of readFileSync(resolve(process.cwd(), file), "utf-8").split("\n")) {
      const t = line.trim(); if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("="); if (i === -1) continue;
      const k = t.slice(0, i).trim(); let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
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
if (!["gemini", "elevenlabs", "polly"].includes(PROVIDER)) { console.error(`✗ unknown --provider "${PROVIDER}" (gemini|elevenlabs|polly)`); process.exit(1); }
// --wire = product mode: write the render to public/drills/audio/<id>.mp3 and a
// CLEAN episodes.json entry (drill.id=<id>, source=listening/<id>, no "tts" /
// no provider name), then leave the R2 upload to scripts/tts/upload-r2.mjs.
// Mirrors synth-free.py --wire so the Gemini path produces the same product
// branding as the Kokoro path. Without --wire, legacy self-upload behaviour
// (key tts/<id>.mp3) is preserved.
const WIRE = process.argv.includes("--wire");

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
// Gemini voice → a British ElevenLabs voice (so Gemini-named scripts render on EL).
const GEMINI_TO_ELEVEN = {
  charon: "Daniel", algenib: "Daniel", iapetus: "Daniel",
  puck: "George", orus: "Brian", fenrir: "Brian", enceladus: "Brian",
  kore: "Lily", zephyr: "Lily", aoede: "Alice", leda: "Matilda", despina: "Alice",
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

function resolveGeminiVoice(name) {
  const n = String(name).trim().toLowerCase();
  if (GEMINI_VOICES.has(n)) return name;
  if (LEGACY_TO_GEMINI[n]) return LEGACY_TO_GEMINI[n];
  return null;
}
function toElevenName(name) {
  const n = String(name).trim().toLowerCase();
  return GEMINI_TO_ELEVEN[n] || name; // assume already an ElevenLabs name otherwise
}

const scriptPath = join(process.cwd(), "src/data/tts/scripts", `${scriptId}.json`);
if (!existsSync(scriptPath)) { console.error(`✗ No script at ${scriptPath}`); process.exit(1); }
const script = JSON.parse(readFileSync(scriptPath, "utf8"));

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

const tmp = `/tmp/tts/${scriptId}`; mkdirSync(tmp, { recursive: true });

// ── resolve voices per provider ─────────────────────────────────────────────
let GEMINI_KEY, GEMINI_MODEL, EL_KEY, EL_MODEL, pollyClient, voiceRef = {};
if (PROVIDER === "gemini") {
  GEMINI_KEY = process.env.GEMINI_API_KEY;
  GEMINI_MODEL = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
  if (!GEMINI_KEY) { console.error("✗ GEMINI_API_KEY not set in .env"); process.exit(1); }
  for (const [sp, name] of Object.entries(script.voices)) {
    const v = resolveGeminiVoice(name);
    if (!v) { console.error(`✗ Voice "${name}" (${sp}) is not a Gemini voice or known alias`); process.exit(1); }
    voiceRef[sp] = v;
  }
} else if (PROVIDER === "polly") {
  const region = process.env.AWS_REGION || "us-east-1";
  pollyClient = new PollyClient({ region });
  console.log(`Using Amazon Polly (region: ${region})`);
  for (const [sp, name] of Object.entries(script.voices)) {
    const n = String(name).trim().toLowerCase();
    const pollyVoice = KOKORO_TO_POLLY[n] || GEMINI_TO_POLLY[n];
    if (!pollyVoice) { console.error(`✗ No Polly mapping for voice "${name}" (${sp}). Add it to KOKORO_TO_POLLY.`); process.exit(1); }
    voiceRef[sp] = pollyVoice;
  }
  const voices = [...new Set(Object.values(voiceRef))];
  console.log(`  Voice mapping: ${Object.entries(voiceRef).map(([k, v]) => `${k}→${v}`).join(", ")}`);
  console.log(`  Polly voices used: ${voices.join(", ")}`);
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

// ── one turn → audio buffer (kind: "pcm"+rate for gemini, "mp3" for el/polly) ─
async function ttsTurn(text, ref, style) {
  if (PROVIDER === "polly") {
    let last = "";
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const cmd = new SynthesizeSpeechCommand({
          Text: text, OutputFormat: "mp3",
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
    const body = { text, model_id: EL_MODEL, voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.15, use_speaker_boost: true } };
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
  // gemini — leading instruction steers accent + delivery (not spoken aloud)
  const prompt = `Read the following line aloud in a natural British English accent, ${style}, at a clear and measured pace. Speak only the line, nothing else:\n\n${text}`;
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: ref } } } },
  };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`;
  let last = "";
  for (let attempt = 1; attempt <= 6; attempt++) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok) {
      const j = await r.json();
      const part = (j.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData?.data);
      if (part) {
        const rate = (part.inlineData.mimeType || "audio/L16;rate=24000").match(/rate=(\d+)/)?.[1] || "24000";
        return { buf: Buffer.from(part.inlineData.data, "base64"), kind: "pcm", rate };
      }
      // 200 but no audio (finishReason OTHER) — transient for very short utterances; retry.
      last = `no audio (finishReason ${j.candidates?.[0]?.finishReason || "?"})`;
      console.log(`    …${last}, retrying (attempt ${attempt}/6)`);
      await new Promise((res) => setTimeout(res, 1200 * attempt));
      continue;
    }
    last = `${r.status}: ${(await r.text()).slice(0, 200)}`;
    if (![429, 500, 503].includes(r.status)) break;
    const waitMs = r.status === 429 ? 15000 * attempt : 1500 * attempt;
    console.log(`    …${r.status}, retrying in ${Math.round(waitMs / 1000)}s (attempt ${attempt}/6)`);
    await new Promise((res) => setTimeout(res, waitMs));
  }
  throw new Error(last);
}

// ── synth each turn → loudnorm wav (44.1k mono for a clean concat) ───────────
const parts = [];
for (let i = 0; i < script.turns.length; i++) {
  const turn = script.turns[i];
  const ref = voiceRef[turn.speaker];
  if (!ref) { console.error(`✗ Turn ${i} speaker "${turn.speaker}" not in voices map`); process.exit(1); }
  const wav = join(tmp, `${String(i).padStart(3, "0")}.wav`);

  const out = await ttsTurn(turn.text, ref, styleFor(turn.speaker));
  const inFile = join(tmp, `${String(i).padStart(3, "0")}.${out.kind}`);
  writeFileSync(inFile, out.buf);
  const inArgs = out.kind === "pcm" ? ["-f", "s16le", "-ar", out.rate, "-ac", "1", "-i", inFile] : ["-i", inFile];
  execFileSync("ffmpeg", ["-y", ...inArgs, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "44100", "-ac", "1", wav], { stdio: "ignore" });
  parts.push({ wav, gapAfterMs: turn.gapAfterMs ?? (turn.speaker === "Narrator" ? 700 : 350) });
  const label = typeof ref === "string" ? ref : ref.name;
  console.log(`  ✓ ${i + 1}/${script.turns.length}  ${turn.speaker} (${label}): "${turn.text.slice(0, 48)}…"`);
  // gentle inter-turn spacing (Gemini free tier per-minute caps); EL needs none
  const delay = Number(process.env.TTS_TURN_DELAY_MS ?? (PROVIDER === "gemini" ? 4000 : 0));
  if (delay > 0 && i < script.turns.length - 1) await new Promise((res) => setTimeout(res, delay));
}

// ── build a silence clip + concat list (turn, gap, turn, gap …) ─────────────
function silence(ms) {
  const f = join(tmp, `sil-${ms}.wav`);
  if (!existsSync(f)) execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", String(ms / 1000), f], { stdio: "ignore" });
  return f;
}
const seq = [silence(250)]; // small lead-in
for (const p of parts) { seq.push(p.wav); seq.push(silence(p.gapAfterMs)); }
seq.push(silence(400)); // tail

const listFile = join(tmp, "concat.txt");
writeFileSync(listFile, seq.map((f) => `file '${f}'`).join("\n"));
const finalMp3 = join(tmp, `${scriptId}.mp3`);
execFileSync("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-ar", "44100", "-b:a", "128k", finalMp3], { stdio: "ignore" });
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
const manifestPath = join(process.cwd(), "src/data/tts", "episodes.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : [];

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
    drill: {
      id: scriptId, skill: "listening", questionType,
      source: `listening/${scriptId}`, difficulty: script.difficulty || "medium",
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
  // Replace clean row or any legacy tts-… rows for this script.
  const legacyIds = new Set([scriptId, `tts-${scriptId}`]);
  const idx = manifest.findIndex((e) => legacyIds.has(e?.id) || legacyIds.has(e?.drill?.id));
  if (idx >= 0) manifest[idx] = entry; else manifest.push(entry);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Wrote clean manifest entry → src/data/tts/episodes.json (drill id / source without tts)`);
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
    : "Synthesized (Gemini TTS) — original script";
  const entry = {
    id: scriptId, title: script.title, section: script.section, durationSec: durSec, audioUrl, credit,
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
  const idx = manifest.findIndex((e) => e.id === scriptId);
  if (idx >= 0) manifest[idx] = entry; else manifest.push(entry);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`Wrote manifest entry → src/data/tts/episodes.json`);
}
