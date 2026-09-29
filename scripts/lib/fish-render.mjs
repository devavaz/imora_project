/**
 * Render one line with a Fish Audio library voice, master it, put it on R2.
 *
 * Shared by the two Speaking renders — `tts/gen-shadowing.ts` (the model
 * answers) and `tts/gen-examiner.ts` (the examiner's lines) — which differ in
 * voice, pace and where the file lands, and in nothing else.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import { scriptWords, timeLine } from "./word-align.mjs";

/** Load `.env` then `.env.local` from the repo root without overriding the shell. */
export function loadEnv(root) {
  for (const file of [".env", ".env.local"]) {
    try {
      for (const line of readFileSync(join(root, file), "utf8").split("\n")) {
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
}

/** One line through a Fish library voice, as MP3 bytes. Retries rate limits and timeouts. */
export async function fishSynth(text, { voiceId, speed }) {
  const key = process.env.FISH_API_KEY ?? "";
  const model = process.env.FISH_TTS_MODEL || "s2.1-pro-free";
  const body = {
    text,
    reference_id: voiceId,
    format: "mp3",
    mp3_bitrate: 128,
    normalize: true,
    temperature: 0.55,
    top_p: 0.7,
    prosody: { speed, volume: 0, normalize_loudness: true },
  };
  let last = "";
  const MAX = 6;
  for (let attempt = 1; attempt <= MAX; attempt++) {
    let waitMs = 0;
    try {
      const r = await fetch("https://api.fish.audio/v1/tts", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", model },
        body: JSON.stringify(body),
      });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      last = `${r.status}: ${(await r.text()).slice(0, 200)}`;
      if (![429, 500, 503].includes(r.status)) break;
      waitMs = r.status === 429 ? 8000 * attempt : 1500 * attempt;
    } catch (e) {
      // fetch() throws header/body timeouts rather than returning a response,
      // so the status checks above never see them.
      last = `network ${e?.cause?.code ?? e?.message ?? e}`;
      waitMs = 3000 * attempt;
    }
    if (attempt === MAX) break;
    console.log(`    …${last}, retrying in ${Math.round(waitMs / 1000)}s (${attempt}/${MAX})`);
    await new Promise((res) => setTimeout(res, waitMs));
  }
  throw new Error(last || "fish synth failed");
}

/**
 * Trim the silence Fish leaves at the head and normalise loudness.
 *
 * The head trim is not cosmetic: every word time is measured from the start
 * of the file, and half a second of leading silence is half a second of the
 * words lighting up before anyone says them.
 */
export function master(src, dst) {
  execFileSync(
    "ffmpeg",
    ["-y", "-i", src,
     "-af", "silenceremove=start_periods=1:start_silence=0.06:start_threshold=-50dB,loudnorm=I=-16:TP=-1.5:LRA=11",
     "-codec:a", "libmp3lame", "-b:a", "128k", dst],
    { stdio: "pipe" },
  );
}

let client = null;

/** Upload an MP3 to R2 under `key`; returns its public URL. */
export async function uploadMp3(key, file) {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  const base = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "").replace(/\/+$/, "");
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !base) {
    throw new Error("R2 env missing (R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET / NEXT_PUBLIC_R2_PUBLIC_URL)");
  }
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  await client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: readFileSync(file),
      ContentType: "audio/mpeg",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return `${base}/${key}`;
}

/**
 * When each whitespace-separated chunk of `text` is spoken, in seconds, or
 * `null` if Whisper heard nothing.
 *
 * One entry per chunk because that is what the drills draw: punctuation stays
 * attached to its word, so "eating-out" and "nowadays—well," are one highlight
 * each. The aligner works in letter runs instead — it must, to compare against
 * a recogniser — so a chunk takes the time of the first letter run inside it.
 */
export function chunkTimes(text, heard) {
  const script = scriptWords(text);
  const times = timeLine(script, heard);
  if (times.some((t) => t === null)) return null;
  const chunks = [...text.matchAll(/\S+/g)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const out = [];
  chunks.forEach((c, i) => {
    const k = script.findIndex((w) => w.start >= c.start && w.start < c.end);
    // A chunk of pure punctuation carries no letter run of its own; it is
    // spoken as part of its neighbour, so it inherits the previous time.
    const t = k >= 0 ? times[k] : (out[Math.max(0, i - 1)] ?? 0);
    out.push(Number(t.toFixed(2)));
  });
  return out;
}
