#!/usr/bin/env tsx
/**
 * Render a Roadmap unit's audio — words, dictation talk, shadowing model.
 *
 *   npm run roadmap:audio                          # every unit, anything not rendered yet
 *   npm run roadmap:audio -- --unit=environment
 *   npm run roadmap:audio -- --unit=environment --force
 *   npm run roadmap:audio -- --dry-run             # synth + time, upload and write nothing
 *
 * One British woman reads everything, through the same Fish Audio voice the
 * Speaking shadowing drill uses (`scripts/tts/gen-shadowing.ts`), so a unit
 * sounds like one teacher rather than four. Three speeds, because the three
 * steps ask three different things of the ear:
 *
 *   words       0.80   one word or one sentence, heard to be copied
 *   dictation   0.72   ~165wpm — IELTS Listening Section 1 pace, not a narrator's 220
 *   shadowing   0.62   ~145wpm — slow enough to speak over, half a word behind
 *
 * The dictation talk and the shadowing answer are timed word by word against
 * the render with Whisper (`scripts/lib/word-align.mjs`): dictation cuts its
 * sentences out of the one clip by those times, and shadowing draws its
 * karaoke highlight and scores the reader's timing from them.
 *
 * Needs FISH_API_KEY, R2 env, `ffmpeg`/`ffprobe` and the `whisper` CLI.
 * Output: `content/roadmap/audio/<unit>.json`. MP3s go to R2 under `roadmap/<unit>/`.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import { anchorRatio, audioSeconds, scriptWords, timeLine, whisperWords } from "../lib/word-align.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UNITS_DIR = join(ROOT, "content/roadmap/units");
const AUDIO_DIR = join(ROOT, "content/roadmap/audio");
const WORK = join(tmpdir(), "imora-roadmap");

function loadEnv(file: string) {
  try {
    for (const line of readFileSync(join(ROOT, file), "utf8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {
    /* optional */
  }
}
loadEnv(".env");
loadEnv(".env.local");

const args = process.argv.slice(2);
const flag = (name: string) => (args.find((a) => a.startsWith(`--${name}=`)) ?? "").split("=")[1] ?? "";
const onlyUnit = flag("unit");
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");
const whisperModel = flag("model") || "base";

/** "British woman 1" — the shadowing drill's voice. See `gen-shadowing.ts`. */
const VOICE = { id: "a30df91a10b346b9bcb2512010d2cb44", label: "British woman 1" };
const SPEED = { words: 0.8, dictation: 0.72, shadowing: 0.62 };

const FISH_KEY = process.env.FISH_API_KEY ?? "";
const FISH_MODEL = process.env.FISH_TTS_MODEL || "s2.1-pro-free";

interface Unit {
  id: string;
  words: { word: string; example: string }[];
  dictation: { text: string };
  shadowing: { id: string; script: string };
}

interface TimedWord {
  word: string;
  start: number;
  end: number;
}

interface AudioFile {
  words: Record<string, { word: string; example: string }>;
  dictation?: {
    url: string;
    seconds: number;
    segments: { speaker: null; start: number; end: number; text: string; words: TimedWord[] }[];
  };
  shadowing?: { url: string; seconds: number; words: number[]; voice: string; match: number };
}

async function fishSynth(text: string, speed: number): Promise<Buffer> {
  const body = {
    text,
    reference_id: VOICE.id,
    format: "mp3",
    mp3_bitrate: 128,
    normalize: true,
    temperature: 0.55,
    top_p: 0.7,
    prosody: { speed, volume: 0, normalize_loudness: true },
  };
  let last = "";
  for (let attempt = 1; attempt <= 6; attempt++) {
    let waitMs = 0;
    try {
      const r = await fetch("https://api.fish.audio/v1/tts", {
        method: "POST",
        headers: { Authorization: `Bearer ${FISH_KEY}`, "Content-Type": "application/json", model: FISH_MODEL },
        body: JSON.stringify(body),
      });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      last = `${r.status}: ${(await r.text()).slice(0, 200)}`;
      if (![429, 500, 503].includes(r.status)) break;
      waitMs = r.status === 429 ? 8000 * attempt : 1500 * attempt;
    } catch (e) {
      const err = e as { cause?: { code?: string }; message?: string };
      last = `network ${err?.cause?.code ?? err?.message ?? e}`;
      waitMs = 3000 * attempt;
    }
    console.log(`    …${last}, retrying in ${Math.round(waitMs / 1000)}s (${attempt}/6)`);
    await new Promise((res) => setTimeout(res, waitMs));
  }
  throw new Error(last || "fish synth failed");
}

/** Trim Fish's leading silence (every time below is measured from byte zero) and normalise loudness. */
function master(src: string, dst: string) {
  execFileSync(
    "ffmpeg",
    ["-y", "-i", src,
     "-af", "silenceremove=start_periods=1:start_silence=0.06:start_threshold=-50dB,loudnorm=I=-16:TP=-1.5:LRA=11",
     "-codec:a", "libmp3lame", "-b:a", "128k", dst],
    { stdio: "pipe" },
  );
}

const r2 =
  process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY
    ? new S3Client({
        region: "auto",
        endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
      })
    : null;
const publicBase = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "").replace(/\/+$/, "");

async function upload(key: string, file: string): Promise<string> {
  if (dryRun) return `(dry-run)/${key}`;
  if (!r2 || !process.env.R2_BUCKET || !publicBase) {
    throw new Error("R2 env missing (R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET / NEXT_PUBLIC_R2_PUBLIC_URL)");
  }
  await r2.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET,
      Key: key,
      Body: readFileSync(file),
      ContentType: "audio/mpeg",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return `${publicBase}/${key}`;
}

/**
 * Render, master and upload one clip. Returns the public URL and the local file.
 *
 * The file name carries a hash of what was read and how fast, because R2 serves
 * these as `immutable`: a re-render under the same key would leave every
 * browser and edge that already fetched it playing the old take.
 */
async function clip(unit: string, name: string, text: string, speed: number, rerender = force) {
  const hash = createHash("sha1").update(`${VOICE.id}|${speed}|${text}`).digest("hex").slice(0, 8);
  const file = `${name}-${hash}`;
  const raw = join(WORK, unit, `${file}.raw.mp3`);
  const mp3 = join(WORK, unit, `${file}.mp3`);
  mkdirSync(dirname(raw), { recursive: true });
  if (rerender || !existsSync(mp3)) {
    writeFileSync(raw, await fishSynth(text, speed));
    master(raw, mp3);
  }
  const url = await upload(`roadmap/${unit}/${file}.mp3`, mp3);
  return { url, file: mp3 };
}

/** A time for every whitespace token of `text` — punctuation stays on its word, as the players draw it. */
function tokenTimes(text: string, file: string): { times: number[]; match: number } {
  // Cached beside the clip, keyed by its hashed name — a new take is a new cache entry.
  const heard = whisperWords(file, { model: whisperModel, cacheDir: dirname(file), force });
  const script = scriptWords(text);
  const aligned = timeLine(script, heard);
  if (aligned.some((t) => t === null)) throw new Error("whisper heard nothing");
  const chunks = [...text.matchAll(/\S+/g)].map((m) => ({ start: m.index!, end: m.index! + m[0].length }));
  const times: number[] = [];
  chunks.forEach((c, i) => {
    const k = script.findIndex((w) => w.start >= c.start && w.start < c.end);
    const t = k >= 0 ? (aligned[k] as number) : (times[i - 1] ?? 0);
    times.push(Number(t.toFixed(2)));
  });
  return { times, match: anchorRatio(script, heard) };
}

const slug = (w: string) => w.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function renderUnit(unit: Unit) {
  const out = join(AUDIO_DIR, `${unit.id}.json`);
  const prev: AudioFile = existsSync(out) && !force ? JSON.parse(readFileSync(out, "utf8")) : { words: {} };
  const audio: AudioFile = { words: { ...prev.words }, dictation: prev.dictation, shadowing: prev.shadowing };
  console.log(`▸ ${unit.id}`);

  for (const w of unit.words) {
    if (audio.words[w.word]) continue;
    const word = await clip(unit.id, `word-${slug(w.word)}`, `${w.word}.`, SPEED.words);
    const example = await clip(unit.id, `example-${slug(w.word)}`, w.example, SPEED.words);
    audio.words[w.word] = { word: word.url, example: example.url };
    console.log(`  word ${w.word}`);
  }

  const dictationWords = unit.dictation.text.split(/\s+/).filter(Boolean).join(" ");
  const stale = audio.dictation?.segments.flatMap((s) => s.words.map((x) => x.word)).join(" ") !== dictationWords;
  if (!audio.dictation || stale) {
    const { url, file } = await clip(unit.id, "dictation", unit.dictation.text, SPEED.dictation, force || stale);
    const seconds = audioSeconds(file);
    const { times, match } = tokenTimes(unit.dictation.text, file);
    const tokens = unit.dictation.text.split(/\s+/).filter(Boolean);
    // A word ends where the next begins; the last one runs to the end of the clip.
    const words = tokens.map((word, i) => ({
      word,
      start: times[i],
      end: Number((i + 1 < times.length ? Math.max(times[i + 1] - 0.02, times[i]) : seconds).toFixed(2)),
    }));
    audio.dictation = {
      url,
      seconds,
      segments: [{ speaker: null, start: words[0].start, end: seconds, text: unit.dictation.text, words }],
    };
    console.log(`  dictation ${seconds}s · ${Math.round((tokens.length / seconds) * 60)} wpm · ${Math.round(match * 100)}% pinned`);
    if (match < 0.8) console.log("    ⚠ low match — times between anchors are interpolated. Try --model=small.");
  }

  const shadowTokens = unit.shadowing.script.split(/\s+/).filter(Boolean).length;
  if (!audio.shadowing || audio.shadowing.words.length !== shadowTokens) {
    const { url, file } = await clip(unit.id, "shadowing", unit.shadowing.script, SPEED.shadowing, force || !!audio.shadowing);
    const seconds = audioSeconds(file);
    const { times, match } = tokenTimes(unit.shadowing.script, file);
    audio.shadowing = { url, seconds, words: times, voice: VOICE.label, match: Number(match.toFixed(2)) };
    console.log(`  shadowing ${seconds}s · ${Math.round((shadowTokens / seconds) * 60)} wpm · ${Math.round(match * 100)}% pinned`);
    if (match < 0.8) console.log("    ⚠ low match — times between anchors are interpolated. Try --model=small.");
  }

  if (dryRun) {
    console.log("  [dry-run] nothing written");
    return;
  }
  mkdirSync(AUDIO_DIR, { recursive: true });
  writeFileSync(out, `${JSON.stringify(audio, null, 2)}\n`);
  console.log(`  → ${out.replace(`${ROOT}/`, "")}`);
}

async function main() {
  if (!FISH_KEY) {
    console.error("✗ FISH_API_KEY not set");
    process.exit(1);
  }
  const ids = readdirSync(UNITS_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""))
    .filter((id) => !onlyUnit || id === onlyUnit);
  if (!ids.length) {
    console.error(`✗ no unit matches --unit=${onlyUnit}`);
    process.exit(1);
  }
  for (const id of ids) {
    const unit = JSON.parse(readFileSync(join(UNITS_DIR, `${id}.json`), "utf8")) as Unit;
    await renderUnit(unit);
  }
}

void main().catch((e) => {
  console.error(`✗ ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
