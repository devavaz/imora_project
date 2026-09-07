#!/usr/bin/env node
/**
 * Backfill listening transcripts onto Cambridge/exam tests that have none.
 *
 * Many seeded listening sections have an empty `transcript` — students see
 * nothing when they "review transcripts" after submitting. This transcribes the
 * section's audio (pulled from R2) with Gemini and writes it into the test JSON.
 * Re-seed afterwards: `node scripts/db/seed-firestore.mjs --only=cambridge`.
 *
 * R2 key for a section = its `audioUrl` minus the leading slash, e.g.
 *   /cambridge/cambridge-3/test-1/listening-section-1.mp3
 *     → key "cambridge/cambridge-3/test-1/listening-section-1.mp3"
 *
 * Usage:
 *   npm run cambridge:backfill-transcripts -- --book=cambridge-3            # one book
 *   npm run cambridge:backfill-transcripts -- --book=cambridge-3 --test=1   # one test (4 sections)
 *   npm run cambridge:backfill-transcripts -- --limit=4                     # first N sections (pilot)
 *   npm run cambridge:backfill-transcripts -- --dry                         # list targets, no calls/writes
 *   npm run cambridge:backfill-transcripts                                  # ALL empty sections w/ audio
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "../..");
const BOOKS_DIR = join(ROOT, "src/data/cambridge/books");

function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(ROOT, file), "utf-8").split("\n")) {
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

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
// gemini-2.5-flash is blocked for new projects; flash-latest (→3.5-flash) caps
// free tier at 20/day. flash-lite-latest is callable with a large free quota.
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const force = args.includes("--force"); // re-transcribe sections that already have a transcript
const book = (args.find((a) => a.startsWith("--book=")) || "").split("=")[1] || "";
const test = (args.find((a) => a.startsWith("--test=")) || "").split("=")[1] || "";
const limit = parseInt((args.find((a) => a.startsWith("--limit=")) || "").split("=")[1] || "0", 10);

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
    if (res.status === 429) {
      const j = await res.json().catch(() => ({}));
      const q = (j.error?.details || []).find((d) => /QuotaFailure/.test(d["@type"] || ""));
      // Daily-cap 429s won't clear by waiting — bail immediately so we don't
      // burn hours retrying every remaining section.
      if ((q?.violations || []).some((v) => /PerDay/.test(v.quotaId || ""))) {
        return { _status: 429, _daily: true };
      }
      if (attempt < retries) {
        const info = (j.error?.details || []).find((d) => /RetryInfo/.test(d["@type"] || ""));
        const secs = info?.retryDelay ? parseInt(info.retryDelay, 10) || 0 : 0;
        const waitMs = Math.min(60000, Math.max((secs + 2) * 1000, (attempt + 1) * 5000));
        console.log(`    … 429 rate-limited, retry in ${Math.round(waitMs / 1000)}s (attempt ${attempt + 1}/${retries})`);
        await sleep(waitMs);
        continue;
      }
    }
    return { _status: res.status };
  }
}

async function transcribeAudio(buffer) {
  // 1. Upload audio to Gemini Files API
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
    console.warn(`    ⚠ Gemini file upload failed: ${uploadRes.status}`);
    return "";
  }
  const { file } = await uploadRes.json();

  // 2. Transcribe. Audio can be long (7-17MB) → allow a big output budget.
  const j = await genContent({
    contents: [{
      parts: [
        { fileData: { mimeType: "audio/mpeg", fileUri: file.uri } },
        { text: "This is one section of an IELTS Listening test. Transcribe ALL spoken dialogue verbatim from start to finish. Identify each speaker by name where stated, otherwise by role (e.g. Man, Woman, Tutor, Narrator). Format every line as 'Speaker: text'. Include the spoken narrator instructions. Use British English spelling (e.g. centre, colour, organise, programme, metre). Output only the transcript, no commentary or headings." },
      ],
    }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 16000 },
  });
  if (j._daily) throw new Error("DAILY_CAP");
  if (j._status) {
    console.warn(`    ⚠ Gemini transcription error: ${j._status}`);
    return "";
  }
  return (j.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
}

function getR2() {
  const acct = process.env.R2_ACCOUNT_ID;
  const bucket = process.env.R2_BUCKET_NAME || process.env.R2_BUCKET;
  if (!acct || !bucket) return null;
  return {
    bucket,
    client: new S3Client({
      region: "auto",
      endpoint: `https://${acct}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
    }),
  };
}

async function downloadR2(r2, key) {
  const out = await r2.client.send(new GetObjectCommand({ Bucket: r2.bucket, Key: key }));
  const chunks = [];
  for await (const c of out.Body) chunks.push(c);
  return Buffer.concat(chunks);
}

// ── main ─────────────────────────────────────────────────────────────────────
if (!GEMINI_API_KEY && !dry) {
  console.error("✗ GEMINI_API_KEY not set — cannot transcribe.");
  process.exit(1);
}
const r2 = dry ? null : getR2();
if (!dry && !r2) {
  console.error("✗ R2 env not set (R2_ACCOUNT_ID / R2_BUCKET_NAME / keys) — cannot fetch audio.");
  process.exit(1);
}

// Collect target sections across all test JSONs.
const targets = [];
for (const b of readdirSync(BOOKS_DIR)) {
  const dir = join(BOOKS_DIR, b);
  if (!statSync(dir).isDirectory()) continue;
  if (book && b !== book) continue;
  for (const f of readdirSync(dir)) {
    const m = f.match(/^test-(\d+)\.json$/);
    if (!m) continue;
    if (test && m[1] !== String(test)) continue;
    const path = join(dir, f);
    let t;
    try { t = JSON.parse(readFileSync(path, "utf8")); } catch { continue; }
    for (const s of t.listening || []) {
      const hasQ = (s.groups || []).length > 0;
      const emptyT = !(s.transcript && s.transcript.trim().length > 20);
      if (hasQ && (emptyT || force) && s.audioUrl && s.audioUrl.trim()) {
        targets.push({ book: b, testNum: m[1], path, section: s.number, key: s.audioUrl.replace(/^\/+/, "") });
      }
    }
  }
}

const scoped = limit > 0 ? targets.slice(0, limit) : targets;
console.log(`Sections to transcribe: ${scoped.length}${dry ? " (dry run)" : ""}`);
if (dry) {
  for (const t of scoped) console.log(`  · ${t.book} test-${t.testNum} §${t.section}  ${t.key}`);
  process.exit(0);
}

let done = 0;
let failed = 0;
// Group by file so we parse/write each JSON once, keeping section refs live.
const byPath = new Map();
for (const t of scoped) {
  if (!byPath.has(t.path)) byPath.set(t.path, { json: JSON.parse(readFileSync(t.path, "utf8")), items: [] });
  byPath.get(t.path).items.push(t);
}

// Some books (e.g. zim-1) share ONE combined audio file across all 4 sections of
// a test. Cache per audio key so we transcribe each file once, not per section.
const transcriptByKey = new Map();

for (const [path, { json, items }] of byPath) {
  for (const t of items) {
    console.log(`\n▶ ${t.book} test-${t.testNum} §${t.section}`);
    try {
      let transcript = transcriptByKey.get(t.key);
      if (transcript === undefined) {
        const audio = await downloadR2(r2, t.key);
        console.log(`  audio: ${(audio.length / 1e6).toFixed(1)}MB`);
        transcript = await transcribeAudio(audio);
        transcriptByKey.set(t.key, transcript);
      } else {
        console.log("  ↺ reusing transcript (shared audio file)");
      }
      if (!transcript || transcript.length < 100) {
        console.warn(`  ⏭  transcript too short (${transcript.length} chars) — leaving as-is`);
        failed++;
        continue;
      }
      const speakerLines = transcript.split("\n").filter((l) => /^[A-Za-z][^:]{0,30}:/.test(l.trim())).length;
      console.log(`  transcript: ${transcript.length} chars, ${speakerLines} speaker lines`);

      const sec = (json.listening || []).find((s) => s.number === t.section);
      if (!sec) { console.warn("  ⏭  section vanished?"); failed++; continue; }
      sec.transcript = transcript;
      writeFileSync(path, JSON.stringify(json, null, 2) + "\n");
      console.log("  ✓ saved");
      done++;
    } catch (err) {
      if (err.message === "DAILY_CAP") {
        console.error("\n⛔ Gemini daily free-tier quota exhausted — stopping. Re-run tomorrow to continue (idempotent).");
        console.log(`\nDone (partial). transcribed=${done} failed=${failed}`);
        console.log("Next: node scripts/db/seed-firestore.mjs --only=cambridge   (to publish what's done)");
        process.exit(2);
      }
      console.error(`  ✗ ${t.key}: ${err.message || err}`);
      failed++;
    }
  }
}

console.log(`\nDone. transcribed=${done} failed=${failed}`);
console.log("Next: node scripts/db/seed-firestore.mjs --only=cambridge   (to publish)");
if (failed) process.exitCode = 1;
