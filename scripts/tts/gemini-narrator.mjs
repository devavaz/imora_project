/**
 * The one exam narrator.
 *
 * A Cambridge recording has an announcer who is not one of the speakers — the
 * same calm voice opens and closes every part. Fish carries the conversation
 * well, but its narrator changes voice per drill (rotated casts) and per take,
 * so the "You will hear…" line sounded different on every drill. This renders
 * every Narrator line with a single fixed Gemini voice and a single prompt, so
 * the announcer is identical across the whole library.
 *
 * Used by synth.mjs (`--narrator=gemini`, fresh renders) and narrator-swap.mjs
 * (splicing the narrator into audio that is already live). Both go through
 * `geminiNarratorWav`, so the two paths cannot drift apart.
 *
 * Clips are cached by (model, voice, prompt version, text) in .tmp/tts-narrator/
 * — the outro line is the same on ~500 drills and is rendered once.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, statSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE_DIR = join(ROOT, ".tmp", "tts-narrator");

export const NARRATOR_VOICE = process.env.TTS_NARRATOR_VOICE || "Charon";
const NARRATOR_STYLE = "in a calm, clear, authoritative tone, like an IELTS exam announcer";
// Bump when the prompt changes, so cached clips from the old prompt are not reused.
const PROMPT_VERSION = 2;

function geminiKeys() {
  const multi = (process.env.GEMINI_API_KEYS || "").split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
  const single = process.env.GEMINI_API_KEY ? [process.env.GEMINI_API_KEY.trim()] : [];
  return [...new Set(multi.length ? multi : single)];
}

function model() {
  return process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
}

// Pace is fixed regardless of drill difficulty — the announcer should sound
// the same on an easy drill and a hard one.
function prompts(line) {
  return [
    `Read the following line aloud in a natural British English accent, ${NARRATOR_STYLE}, at a clear and measured pace. Speak only the line, nothing else:\n\n${line}`,
    `Speak the following line in British English, ${NARRATOR_STYLE}. Do not add extra words:\n\n${line}`,
    line,
  ];
}

function cachePath(text) {
  const h = createHash("sha1")
    .update(`${model()}|${NARRATOR_VOICE}|${PROMPT_VERSION}|${text.trim()}`)
    .digest("hex")
    .slice(0, 20);
  return join(CACHE_DIR, `${NARRATOR_VOICE.toLowerCase()}-${h}.wav`);
}

// The product the narrator names is Get9 — never the old "Imora" brand, even
// if a script still carries it.
const spoken = (text) => String(text).replace(/\bImora\b/gi, "Get9").trim();

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

async function synth(text) {
  const keys = geminiKeys();
  if (!keys.length) throw new Error("GEMINI_API_KEY or GEMINI_API_KEYS not set");
  let keyIdx = 0;
  let last = "";
  const is38 = model().startsWith("gemini-3.8-");
  const variants = is38 ? [text] : prompts(text);
  const maxAttempts = 6 * keys.length;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const prompt = variants[Math.min(variants.length - 1, Math.floor((attempt - 1) / 2))];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent?key=${keys[keyIdx]}`;
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt, ...(is38 ? { speech_metadata: { style: `Natural British English (en-GB) pronunciation; ${NARRATOR_STYLE}; clear, measured exam pace. Keep the delivery consistent across every recording.` } } : {}) }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: NARRATOR_VOICE } } },
        },
      }),
    });
    if (r.ok) {
      const j = await r.json();
      const part = (j.candidates?.[0]?.content?.parts || []).find((p) => (p.inlineData || p.inline_data)?.data);
      const audio = part && (part.inlineData || part.inline_data);
      if (audio) {
        const buf = Buffer.from(audio.data, "base64");
        const mime = audio.mimeType || audio.mime_type || "";
        if (/audio\/wav/i.test(mime) || buf.toString("ascii", 0, 4) === "RIFF") return { audio: buf, kind: "wav" };
        const rate = mime.match(/rate=(\d+)/)?.[1] || "24000";
        return { audio: buf, kind: "pcm", rate };
      }
      last = `no audio (finishReason ${j.candidates?.[0]?.finishReason || "?"})`;
      await sleep(4000 * Math.min(attempt, 3));
      continue;
    }
    const body = await r.text();
    last = `${r.status}: ${body.slice(0, 200)}`;
    if (/prepayment credits are depleted/i.test(body)) throw new Error("Gemini prepaid credits are empty");
    if (![429, 500, 503].includes(r.status)) break;
    if (r.status === 429 && keys.length > 1) {
      keyIdx = (keyIdx + 1) % keys.length;
      if (keyIdx !== 0) continue; // try the next key right away; wait after a full cycle
    }
    const waitMs = r.status === 429 ? 12000 * Math.min(attempt, 4) : 1500 * attempt;
    console.log(`    …narrator ${last.slice(0, 60)} — retrying in ${Math.round(waitMs / 1000)}s`);
    await sleep(waitMs);
  }
  throw new Error(`Gemini narrator failed: ${last}`);
}

/**
 * One Narrator line → a loudness-normalised 44.1k mono wav (same -16 LUFS the
 * per-turn renders in synth.mjs use, so the narrator sits at the speakers' level).
 * Returns the cached file path.
 */
export async function geminiNarratorWav(line) {
  const text = spoken(line);
  const out = cachePath(text);
  if (existsSync(out) && statSync(out).size > 1000) return out;
  mkdirSync(CACHE_DIR, { recursive: true });
  const { audio, kind, rate } = await synth(text);
  const raw = `${out}.${kind}`;
  const tmp = `${out}.part.wav`;
  writeFileSync(raw, audio);
  execFileSync(
    "ffmpeg",
    ["-y", ...(kind === "pcm" ? ["-f", "s16le", "-ar", rate, "-ac", "1"] : []), "-i", raw,
     "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "44100", "-ac", "1", "-f", "wav", tmp],
    { stdio: "ignore" },
  );
  renameSync(tmp, out);
  rmSync(raw, { force: true });
  return out;
}
