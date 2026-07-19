#!/usr/bin/env node
/**
 * Backfill transcripts + vocab onto old BBC episodes that have none.
 *
 * `bbc:sync` only ever sees the ~20 newest episodes in the RSS feed, so older
 * imports (esp. legacy 6 Minute English) landed in episodes.json with an EMPTY
 * `transcript` and `vocab`. Their karaoke timings are raw Whisper ASR with NO
 * speaker info, so they render as anonymous paragraphs — unlike the episodes
 * that keep `Neil:`/`Beth:` chips.
 *
 * This transcribes the EXISTING audio with Gemini (same prompt as bbc:sync:
 * "Name: text" per line, speakers named where possible), generates vocab +
 * summary, and writes them back into episodes.json. Afterwards run
 * `npm run bbc:stamp-speakers` to copy those speaker names onto the timing
 * segments so the chips appear.
 *
 * Audio source: the cached mp3 from `bbc:align` (tmpdir/get9-bbc-mp3/<id>.mp3)
 * when present, otherwise the public R2 url in episode.audioUrl.
 *
 * Usage:
 *   npm run bbc:backfill-transcripts                    # all empty-transcript episodes
 *   npm run bbc:backfill-transcripts -- --show=6min     # limit to one show
 *   npm run bbc:backfill-transcripts -- --only=p08d4v4h # a single episode
 *   npm run bbc:backfill-transcripts -- --limit=1       # just the first N (test run)
 *   npm run bbc:backfill-transcripts -- --dry           # show targets, no API calls, no writes
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { tmpdir } from "node:os";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "../..");
const EPISODES_JSON = join(ROOT, "src/data/bbc/episodes.json");
const CACHE_DIR = join(tmpdir(), "get9-bbc-mp3");

const SHOW_LABELS = {
  "6min": "6 Minute English",
  news: "Learning English from the News",
  work: "Learning English for Work",
  conversations: "Learning English Conversations",
};

function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(ROOT, file), "utf-8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {
    /* optional */
  }
}
loadEnv(".env");
loadEnv(".env.local");

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
// `gemini-2.5-flash` is blocked for newer API projects; `gemini-flash-latest`
// (→ gemini-3.5-flash) caps free tier at 20 req/day. `gemini-flash-lite-latest`
// is callable with a much larger free daily quota and supports audio. Override via GEMINI_MODEL.
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** POST generateContent with retry/backoff on 429 (honours RetryInfo.retryDelay). */
async function genContent(body, { retries = 5 } = {}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return res.json();
    if (res.status === 429 && attempt < retries) {
      const j = await res.json().catch(() => ({}));
      const info = (j.error?.details || []).find((d) => /RetryInfo/.test(d["@type"] || ""));
      const secs = info?.retryDelay ? parseInt(info.retryDelay, 10) || 0 : 0;
      const waitMs = Math.min(60000, Math.max((secs + 2) * 1000, (attempt + 1) * 5000));
      console.log(`  … 429 rate-limited, retry in ${Math.round(waitMs / 1000)}s (attempt ${attempt + 1}/${retries})`);
      await sleep(waitMs);
      continue;
    }
    return { _status: res.status };
  }
}

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const only = (args.find((a) => a.startsWith("--only=")) || "").split("=")[1] || "";
const show = (args.find((a) => a.startsWith("--show=")) || "").split("=")[1] || "";
const limit = parseInt((args.find((a) => a.startsWith("--limit=")) || "").split("=")[1] || "0", 10);

// ── Gemini: transcribe audio (mirrors scripts/bbc/sync.mjs) ──────────────────
async function transcribeAudio(buffer) {
  const uploadRes = await fetch(
    `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: {
        "X-Goog-Upload-Protocol": "raw",
        "X-Goog-Upload-Header-Content-Length": String(buffer.length),
        "X-Goog-Upload-Header-Content-Type": "audio/mpeg",
        "Content-Type": "audio/mpeg",
      },
      body: buffer,
    },
  );
  if (!uploadRes.ok) {
    console.warn(`  ⚠ Gemini file upload failed: ${uploadRes.status}`);
    return "";
  }
  const { file } = await uploadRes.json();

  const j = await genContent({
    contents: [{
      parts: [
        { fileData: { mimeType: "audio/mpeg", fileUri: file.uri } },
        { text: "This is a BBC Learning English podcast. Transcribe all spoken dialogue. Identify each speaker by name when possible. Format every line as 'Name: text'. Output only the transcript, no commentary or headings." },
      ],
    }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 8000 },
  });
  if (j._status) {
    console.warn(`  ⚠ Gemini transcription error: ${j._status}`);
    return "";
  }
  return (j.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
}

// ── Gemini: vocab + summary (mirrors scripts/bbc/sync.mjs) ───────────────────
async function generateMeta(title, showLabel, transcript, descFallback) {
  const prompt = `You are an EFL editor for "${title}" (${showLabel}).

TRANSCRIPT:
${transcript.slice(0, 3000)}

Return ONLY this JSON (no markdown, no explanation):
{
  "vocab": [
    { "word": "<key phrase from transcript>", "definition": "<plain EFL definition, max 10 words>" },
    { "word": "...", "definition": "..." },
    { "word": "...", "definition": "..." },
    { "word": "...", "definition": "..." },
    { "word": "...", "definition": "..." },
    { "word": "...", "definition": "..." }
  ],
  "summary": "<one sentence, max 100 chars>"
}`;

  const j = await genContent({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 1500 },
  });
  if (j._status) {
    console.warn(`  ⚠ Gemini meta error ${j._status}`);
    return { vocab: [], summary: "" };
  }
  const raw = j.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return { vocab: [], summary: "" };
  try {
    return JSON.parse(m[0]);
  } catch {
    console.warn("  ⚠ Gemini JSON parse failed");
    return { vocab: [], summary: "" };
  }
}

async function getAudio(ep) {
  const cached = join(CACHE_DIR, `${ep.id}.mp3`);
  if (existsSync(cached)) return readFileSync(cached);
  if (!ep.audioUrl) return null;
  const res = await fetch(ep.audioUrl, { headers: { "User-Agent": "Mozilla/5.0 (compatible; get9/1.0)" } });
  if (!res.ok) {
    console.warn(`  ⚠ audio fetch failed: ${res.status}`);
    return null;
  }
  return Buffer.from(await res.arrayBuffer());
}

// ── main ─────────────────────────────────────────────────────────────────────
if (!GEMINI_API_KEY && !dry) {
  console.error("✗ GEMINI_API_KEY not set — cannot transcribe. Add it to .env(.local).");
  process.exit(1);
}

const episodes = JSON.parse(readFileSync(EPISODES_JSON, "utf8"));

const needsTranscript = (e) => !(e.transcript && e.transcript.trim());
const needsVocab = (e) => !(Array.isArray(e.vocab) && e.vocab.length);

let targets = episodes.filter((e) => needsTranscript(e) || needsVocab(e));
if (only) targets = targets.filter((e) => e.id === only);
if (show) targets = targets.filter((e) => (e.show || "6min") === show);
if (limit > 0) targets = targets.slice(0, limit);

console.log(`Episodes to backfill (transcript and/or vocab): ${targets.length}${dry ? " (dry run)" : ""}`);
if (dry) {
  for (const e of targets) {
    const need = [needsTranscript(e) && "transcript", needsVocab(e) && "vocab"].filter(Boolean).join("+");
    console.log(`  · ${e.id} [${e.show || "6min"}] (${need}) ${e.title}`);
  }
  process.exit(0);
}

let done = 0;
let failed = 0;
for (const ep of targets) {
  const label = SHOW_LABELS[ep.show || "6min"] || "BBC Learning English";
  console.log(`\n▶ ${ep.id} — ${ep.title}`);
  try {
    let changed = false;

    // Transcribe from audio only when the transcript is missing.
    if (needsTranscript(ep)) {
      const audio = await getAudio(ep);
      if (!audio) { console.warn("  ⏭  no audio"); failed++; continue; }
      const transcript = await transcribeAudio(audio);
      if (!transcript || transcript.length < 100) {
        console.warn(`  ⏭  transcript too short (${transcript.length} chars) — leaving as-is`);
        failed++;
        continue;
      }
      const speakerLines = transcript.split("\n").filter((l) => /^[A-Z][^:]{0,30}:/.test(l.trim())).length;
      console.log(`  transcript: ${transcript.length} chars, ${speakerLines} speaker lines`);
      ep.transcript = transcript;
      changed = true;
    }

    // Generate vocab + summary from the (now-present) transcript when vocab is empty.
    if (needsVocab(ep)) {
      const meta = await generateMeta(ep.title, label, ep.transcript, ep.summary || "");
      const vocab = Array.isArray(meta.vocab) ? meta.vocab.filter((v) => v && v.word && v.definition) : [];
      console.log(`  vocab: ${vocab.length} items`);
      if (vocab.length) { ep.vocab = vocab; changed = true; }
      if (meta.summary && !(ep.summary && ep.summary.trim())) { ep.summary = meta.summary; changed = true; }
    }

    if (!changed) { console.log("  ⏭  nothing to add"); continue; }

    // Incremental save so a crash mid-run keeps completed work.
    writeFileSync(EPISODES_JSON, JSON.stringify(episodes, null, 2) + "\n");
    console.log("  ✓ saved to episodes.json");
    done++;
  } catch (err) {
    console.error(`  ✗ ${ep.id}: ${err.message || err}`);
    failed++;
  }
}

console.log(`\nDone. backfilled=${done} failed=${failed}`);
console.log("Next: npm run bbc:stamp-speakers   (to add the speaker chips)");
if (failed) process.exitCode = 1;
