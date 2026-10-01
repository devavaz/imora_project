#!/usr/bin/env node
/**
 * Backfill transcripts + vocab onto old BBC episodes that have none.
 *
 * `bbc:sync` only ever sees the ~20 newest episodes in the RSS feed, so older
 * imports (esp. legacy 6 Minute English) landed in the catalogue with an EMPTY
 * `transcript` and `vocab`. Their karaoke timings are raw Whisper ASR with NO
 * speaker info, so they render as anonymous paragraphs — unlike the episodes
 * that keep `Neil:`/`Beth:` chips.
 *
 * This transcribes the EXISTING audio with Gemini (same prompt as bbc:sync:
 * "Name: text" per line, speakers named where possible), generates vocab +
 * summary, and writes them back to content/podcast/episodes/. Afterwards run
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
 *   npm run bbc:backfill-transcripts -- --only=p08d4v4h --redo   # re-transcribe one that stops mid-line
 *   npm run bbc:backfill-transcripts -- --show=vocab --no-vocab   # transcripts only, no vocab lists
 *   npm run bbc:backfill-transcripts -- --unnamed --no-vocab     # re-transcribe ones with no speaker names
 *   npm run bbc:backfill-transcripts -- --unnamed --no-vocab --cli=agy   # through agy, no API key
 *   npm run bbc:backfill-transcripts -- --unnamed --no-vocab --cli=codex # through codex exec
 *   … --cli=agy --cli-model=gemini-3.7-flash-medium   # when agy's default model is capped
 *
 * --cli hands the mp3 to a coding-agent CLI instead of the Gemini API: agy
 * (antigravity-cli, Gemini underneath) hears the file itself, ~40s a minute of
 * audio; codex gets there too, ~1.5 min a minute. Each run sits in its own
 * empty temp dir holding only the mp3, read-only for codex — agy has edited
 * this repo mid-batch before. With --cli=agy, a run that comes back empty is
 * retried once on codex.
 *
 * --unnamed is for Whisper-filled transcripts: every word is the audio's but
 * nobody is named, so the page shows one voice talking to itself. The Gemini
 * transcript replaces it only when it names at least two lines and is not much
 * shorter; the karaoke text stays Whisper's either way — `bbc:stamp-speakers`
 * copies only the names across.
 */

import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname, join } from "node:path";
import { tmpdir } from "node:os";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "../..");
import { loadEpisodes, saveEpisode } from "../lib/podcast-episodes.mjs";
const CACHE_DIR = join(tmpdir(), "get9-bbc-mp3");

const SHOW_LABELS = {
  "6min": "6 Minute English",
  news: "Learning English from the News",
  work: "Learning English for Work",
  conversations: "Learning English Conversations",
  easy: "Learning Easy English",
  vocab: "Learning English Vocabulary",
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
// Re-transcribe an episode that already has a transcript (one that stops
// mid-sentence). Only with --only, so it can never rewrite the catalogue.
const redo = args.includes("--redo");
const noVocab = args.includes("--no-vocab");
const unnamed = args.includes("--unnamed");
const cli = (args.find((a) => a.startsWith("--cli=")) || "").split("=")[1] || "";
// agy's cap is per model and silent — the default model just hangs, even on
// "reply ok", while the others answer. `agy models` lists them.
const cliModel = (args.find((a) => a.startsWith("--cli-model=")) || "").split("=")[1] || "";
if (cli && !["agy", "codex"].includes(cli)) {
  console.error(`✗ --cli must be agy or codex, not "${cli}"`);
  process.exit(1);
}

// The plain prompt let flash-lite return bare lines for two-presenter episodes
// (64 of them on the first --unnamed run). Say where the names are — and name
// no example presenters: given "I'm Catherine" / "this is Rob" as samples, it
// labelled Neil and Finn "Rob" across those 64.
const UNNAMED_PROMPT = [
  "This is a BBC Learning English podcast, usually two presenters talking.",
  "They say their own names near the start; use exactly those names, never guess one.",
  "Transcribe all spoken dialogue. Start EVERY line with the speaker's name and a colon.",
  "Start a new line whenever the speaker changes. Use the names they introduce themselves with.",
  "Clips of other people (a learner, an interview) take that person's name if it is said, otherwise 'Voice'.",
  "Output only the transcript, no commentary or headings.",
].join(" ");

// "Neil: …" counts; Whisper's "Hello!" and Gemini's "Speaker 2: …" do not.
const NAMED_LINE = /^(?!Speaker \d)[A-Z][A-Za-z .'-]{0,30}:\s/;
const namedLines = (text) => String(text || "").split("\n").filter((l) => NAMED_LINE.test(l.trim())).length;
if (redo && !only) {
  console.error("✗ --redo needs --only=<id>");
  process.exit(1);
}
const limit = parseInt((args.find((a) => a.startsWith("--limit=")) || "").split("=")[1] || "0", 10);

// ── Gemini: transcribe audio (mirrors scripts/bbc/sync.mjs) ──────────────────
/** Keep "Name: text" lines; drop a CLI's preamble, blank lines and markdown fences. */
function transcriptLines(raw) {
  return String(raw || "")
    .split("\n")
    .map((l) => l.trim().replace(/^\*\*([^*]+)\*\*:/, "$1:"))
    .filter((l) => /^[A-Z][^:]{0,30}:\s\S/.test(l))
    .join("\n");
}

function transcribeWithCli(buffer, which) {
  const dir = mkdtempSync(join(tmpdir(), "bbc-transcribe-"));
  writeFileSync(join(dir, "episode.mp3"), buffer);
  const prompt = `Listen to the audio file episode.mp3 in this folder. ${UNNAMED_PROMPT} Do not create or edit any files.`;
  try {
    const out =
      which === "codex"
        ? execFileSync("codex", ["exec", "--skip-git-repo-check", "-s", "read-only", prompt], {
            cwd: dir, encoding: "utf8", maxBuffer: 20 * 1024 * 1024, timeout: 20 * 60_000, stdio: ["ignore", "pipe", "ignore"],
          })
        : execFileSync("antigravity-cli", ["-p", prompt, "--print-timeout", "900s", ...(cliModel ? ["--model", cliModel] : [])], {
            cwd: dir, encoding: "utf8", maxBuffer: 20 * 1024 * 1024, timeout: 16 * 60_000, stdio: ["ignore", "pipe", "ignore"],
          });
    return transcriptLines(out);
  } catch (err) {
    console.warn(`  ⚠ ${which} failed: ${String(err.message || err).split("\n")[0]}`);
    return "";
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function transcribeAudio(buffer) {
  if (cli) {
    const text = transcribeWithCli(buffer, cli);
    if (text || cli === "codex") return text;
    console.log("  … agy came back empty, trying codex");
    return transcribeWithCli(buffer, "codex");
  }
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
        { text: unnamed ? UNNAMED_PROMPT : "This is a BBC Learning English podcast. Transcribe all spoken dialogue. Identify each speaker by name when possible. Format every line as 'Name: text'. Output only the transcript, no commentary or headings." },
      ],
    }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 8000 },
  });
  if (j._status) {
    console.warn(`  ⚠ Gemini transcription error: ${j._status}`);
    return "";
  }
  const finish = j.candidates?.[0]?.finishReason;
  if (finish && finish !== "STOP") {
    console.warn(`  ⚠ transcription stopped early (${finish}) — not saving a partial transcript`);
    return "";
  }
  return (j.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
}

// ── Gemini: vocab + summary (mirrors scripts/bbc/sync.mjs) ───────────────────
async function generateMeta(title, showLabel, transcript) {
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
if (!GEMINI_API_KEY && !dry && !(cli && noVocab)) {
  console.error("✗ GEMINI_API_KEY not set — cannot transcribe. Add it to .env(.local).");
  process.exit(1);
}

const episodes = loadEpisodes();

const needsTranscript = (e) =>
  (redo && only.split(",").includes(e.id)) || !(e.transcript && e.transcript.trim()) || (unnamed && namedLines(e.transcript) === 0);
const needsVocab = (e) => !noVocab && !(Array.isArray(e.vocab) && e.vocab.length);

let targets = episodes.filter((e) => needsTranscript(e) || needsVocab(e));
if (only) targets = targets.filter((e) => only.split(",").includes(e.id));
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
      const speakerLines = namedLines(transcript);
      console.log(`  transcript: ${transcript.length} chars, ${speakerLines} speaker lines`);
      const old = (ep.transcript || "").trim();
      if (old && (speakerLines < 2 || transcript.length < old.length * 0.7)) {
        console.warn(`  ⏭  no better than the one we have (${speakerLines} named lines, ${transcript.length}/${old.length} chars) — keeping it`);
      } else {
        ep.transcript = transcript;
        changed = true;
      }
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
    saveEpisode(ep);
    console.log(`  ✓ saved content/podcast/episodes/${ep.id}.json`);
    done++;
  } catch (err) {
    console.error(`  ✗ ${ep.id}: ${err.message || err}`);
    failed++;
  }
}

console.log(`\nDone. backfilled=${done} failed=${failed}`);
console.log("Next: npm run bbc:stamp-speakers   (to add the speaker chips)");
if (failed) process.exitCode = 1;
