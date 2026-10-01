#!/usr/bin/env node
/**
 * Generate word-level karaoke timings for BBC podcast episodes via Whisper.
 *
 * Downloads MP3 → whisper --word_timestamps → tries to align to our published
 * speaker transcript → writes src/data/bbc/timings/<id>.json
 *
 * BBC 6 Minute English pages are often "not a word-for-word transcript".
 * When published-script match rate is below --min-match (default 0.75), we
 * fall back to Whisper ASR text so karaoke highlights what was actually said.
 *
 * Usage:
 *   npm run bbc:align -- --show=6min --latest=20
 *   npm run bbc:align -- --only=p0nvwqb1
 *   npm run bbc:align -- --show=6min --force --model=base
 *   npm run bbc:align -- --prefer-whisper --only=p0nsp28m
 *   npm run bbc:align -- --min-match=0.6 --model=small --only=p0ntzwl0
 *   npm run bbc:align -- --engine=cpp --show=news        # whisper.cpp on the GPU, ~50× real time
 *
 * Writes local authoring cache + uploads to R2 (`bbc/timings/<id>.json`) when
 * R2 env vars are set (production source of truth). Skip upload with --no-upload.
 *
 * An episode with no transcript yet (synced with --no-transcribe) gets the
 * Whisper text as its transcript in the same pass.
 *
 * Requires the `whisper` CLI (openai-whisper). Default model: base.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { loadEpisodes, saveEpisode } from "../lib/podcast-episodes.mjs";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "../..");
const TIMINGS_DIR = join(ROOT, "src/data/bbc/timings");
const CACHE_DIR = join(tmpdir(), "get9-bbc-mp3");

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

// Known speakers (keep in sync with src/data/bbc/transcript.ts)
const SPEAKERS = [
  "Neil", "Georgie", "Beth", "Phil", "Pippa", "Becca", "Sam", "Rob",
  "Feifei", "Catherine", "Dan", "Sophie", "Sian", "Will", "William",
  "Hanan", "Hanane", "Harry", "James", "Mike", "Ellie", "Brad", "Terry", "Tracy",
  "Announcer", "Narrator", "Narrator F", "Narrator M", "Woman",
  "Charlotte Stirling-Reed", "Dr Anne Fishel", "Ruth Alexander", "Sharon Wee",
  "Anjali Sharma", "Divya Arya", "Padma Joshi", "Lali", "Munna",
  "Female voice (news intro)",
];

const SPEAKER_LINE_RE =
  /^((?:Dr\s+|Senator\s+)?[A-Z][a-zA-Z'.-]+(?:\s+[A-Z][a-zA-Z'.-]+){0,3})\s*:\s*(.*)$/;

const args = process.argv.slice(2);
const force = args.includes("--force");
const dry = args.includes("--dry");
const only = (args.find((a) => a.startsWith("--only=")) || "").split("=")[1] || "";
const latestArg = (args.find((a) => a.startsWith("--latest=")) || "").split("=")[1];
const showArg = (args.find((a) => a.startsWith("--show=")) || "").split("=")[1] || "";
const model = (args.find((a) => a.startsWith("--model=")) || "").split("=")[1] || "base";
// Prefer audio-true Whisper text whenever published-script match is below this.
// BBC 6 Minute English pages are explicitly "not a word-for-word transcript",
// so a low threshold leaves karaoke highlighting words that were never spoken.
const minMatch = parseFloat(
  (args.find((a) => a.startsWith("--min-match=")) || "").split("=")[1] || "0.75",
);
// Always use Whisper ASR text for karaoke (ignore published script alignment).
const preferWhisper = args.includes("--prefer-whisper");
const noUpload = args.includes("--no-upload");
// "cpp" = whisper.cpp on the GPU (fast; needs ~/.whisper-models/ggml-<model>.en.bin
// or WHISPER_CPP_MODEL); default "py" = openai-whisper.
const engine = (args.find((a) => a.startsWith("--engine=")) || "").split("=")[1] || "py";

/** Optional R2 client for production timings upload. */
function getR2() {
  const {
    R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_BUCKET,
    NEXT_PUBLIC_R2_PUBLIC_URL,
  } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    return null;
  }
  return {
    bucket: R2_BUCKET,
    publicBase: (NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/+$/, ""),
    client: new S3Client({
      region: "auto",
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
      },
    }),
  };
}

async function uploadTimingsToR2(id, filePath) {
  if (noUpload) return;
  const r2 = getR2();
  if (!r2) {
    console.log(`  ⚠ R2 env not set — timings only local (run npm run bbc:upload-timings later)`);
    return;
  }
  const key = `bbc/timings/${id}.json`;
  const body = readFileSync(filePath);
  await r2.client.send(
    new PutObjectCommand({
      Bucket: r2.bucket,
      Key: key,
      Body: body,
      ContentType: "application/json; charset=utf-8",
      CacheControl: "public, max-age=3600",
      ContentLength: body.length,
    }),
  );
  const url = r2.publicBase ? `${r2.publicBase}/${key}` : key;
  console.log(`  ↑ R2 ${url}`);
}

mkdirSync(TIMINGS_DIR, { recursive: true });
mkdirSync(CACHE_DIR, { recursive: true });

/** Decode common HTML entities left in scraped BBC transcripts. */
function decodeEntities(s) {
  return String(s || "")
    .replace(/&hellip;|&#8230;/g, "…")
    .replace(/&lsquo;|&#8216;/g, "'")
    .replace(/&rsquo;|&#8217;|&#39;/g, "'")
    .replace(/&ldquo;|&#8220;/g, '"')
    .replace(/&rdquo;|&#8221;/g, '"')
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

// ── transcript turn parser (mirrors src/data/bbc/transcript.ts) ──────────────
function parseTurns(transcript) {
  const names = SPEAKERS.slice().sort((a, b) => b.length - a.length);
  const turns = [];
  for (const raw of decodeEntities(transcript).split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    // "Speaker 2:" or "Voice:" is one Gemini could not name (the announcer, an actor
    // reading an example): no chip, and the label is not part of the speech.
    const unnamed = line.match(/^(?:Speaker \d+|Voice):\s*(.*)$/);
    if (unnamed) {
      turns.push({ speaker: null, text: unnamed[1].trim() });
      continue;
    }
    const hit = names.find((n) => line.startsWith(n + ":") || line.startsWith(n + " "));
    if (hit) {
      const text = line.slice(hit.length).replace(/^:?\s*/, "").trim();
      turns.push({ speaker: hit, text });
      continue;
    }
    const m = line.match(SPEAKER_LINE_RE);
    if (m && m[1].length <= 40) {
      turns.push({ speaker: m[1].trim(), text: (m[2] || "").trim() });
      continue;
    }
    const prev = turns[turns.length - 1];
    if (prev && prev.speaker === null) prev.text += " " + line;
    else turns.push({ speaker: null, text: line });
  }
  return turns;
}

const NUMBER_WORDS = {
  zero: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  thirteen: "13",
  fourteen: "14",
  fifteen: "15",
  sixteen: "16",
  seventeen: "17",
  eighteen: "18",
  nineteen: "19",
  twenty: "20",
  thirty: "30",
  forty: "40",
  fifty: "50",
  sixty: "60",
  seventy: "70",
  eighty: "80",
  ninety: "90",
  hundred: "100",
};

function normalizeToken(w) {
  let t = String(w)
    .toLowerCase()
    .replace(/['']/g, "'")
    .replace(/[^a-z0-9']/g, "");
  // Collapse "six-minute" style leftovers after stripping hyphens already handled
  if (NUMBER_WORDS[t]) t = NUMBER_WORDS[t];
  // Common ASR/script variants
  if (t === "ok" || t === "okay" || t === "okey") t = "ok";
  if (t === "cos" || t === "cause") t = "because";
  if (t === "gonna") t = "going";
  if (t === "wanna") t = "want";
  if (t === "im") t = "i'm";
  if (t === "dont") t = "don't";
  if (t === "didnt") t = "didn't";
  if (t === "its") t = "it's"; // imperfect but helps match rate
  return t;
}

function tokenizeText(text) {
  return text
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
}

/**
 * Align reference (our transcript) words to hypothesis (Whisper) word timestamps.
 * Returns array of { word, start, end, speaker, turnIndex } for each ref word.
 */
function alignWords(turns, whisperWords) {
  const ref = [];
  for (let ti = 0; ti < turns.length; ti++) {
    for (const word of tokenizeText(turns[ti].text)) {
      ref.push({
        word,
        speaker: turns[ti].speaker,
        turnIndex: ti,
        norm: normalizeToken(word),
      });
    }
  }

  const hyp = whisperWords
    .map((w) => ({
      word: String(w.word ?? "").trim(),
      start: Number(w.start),
      end: Number(w.end),
      norm: normalizeToken(w.word ?? ""),
    }))
    .filter((w) => w.norm && Number.isFinite(w.start) && Number.isFinite(w.end));

  if (!ref.length || !hyp.length) {
    return { aligned: [], matchRate: 0 };
  }

  // Sliding window with expansion so audio promos/intros before the
  // written transcript don't permanently desync the pointer.
  const BASE_WINDOW = 32;
  const MAX_WINDOW = 200;
  const aligned = new Array(ref.length);
  let j = 0;
  let matched = 0;
  let consecutiveMiss = 0;
  let locked = false; // true once we've matched a few words after the cold open

  // Find where the published script first appears in the ASR stream (skip promos).
  // Use a longer 5-gram from the *start* of the script only (no r0 offset),
  // so we never lock onto a false mid-promo match while still aligning ref[0].
  function findAnchor() {
    const anchorLen = 5;
    if (ref.length < anchorLen || hyp.length < anchorLen) return 0;
    const needle = ref.slice(0, anchorLen).map((w) => w.norm);
    // Allow 1-char norms like "6" (from "six-minute" / "6 Minute English").
    // Only bail if a token is empty after normalisation.
    if (needle.some((n) => !n)) return 0;
    for (let k = 0; k <= hyp.length - anchorLen; k++) {
      let ok = true;
      for (let t = 0; t < anchorLen; t++) {
        if (hyp[k + t].norm !== needle[t]) {
          ok = false;
          break;
        }
      }
      if (ok) return k;
    }
    return 0;
  }
  j = findAnchor();
  if (j > 0) {
    locked = true;
    console.log(`  ⊙ locked ASR stream at word ${j} (skipped promo)`);
  }

  for (let i = 0; i < ref.length; i++) {
    if (!ref[i].norm) {
      aligned[i] = {
        word: ref[i].word,
        start: null,
        end: null,
        speaker: ref[i].speaker,
        turnIndex: ref[i].turnIndex,
      };
      continue;
    }

    let found = -1;
    const window = Math.min(MAX_WINDOW, BASE_WINDOW + consecutiveMiss * 10);
    const limit = Math.min(j + window, hyp.length);

    // exact norm match (prefer earliest in window)
    for (let k = j; k < limit; k++) {
      if (hyp[k].norm === ref[i].norm) {
        found = k;
        break;
      }
    }
    // Soft prefix match only AFTER we're locked onto the script, and only for
    // longer tokens (avoids "minute"↔"minutes" matching the cold-open promo).
    if (found === -1 && locked) {
      for (let k = j; k < limit; k++) {
        const a = hyp[k].norm;
        const b = ref[i].norm;
        if (!a || !b || a.length < 5 || b.length < 5) continue;
        if (a.startsWith(b) || b.startsWith(a)) {
          found = k;
          break;
        }
      }
    }

    // Recovery: after many misses, rescan ahead for an exact match
    // (handles long paraphrased stretches in BBC "not word-for-word" scripts).
    if (found === -1 && consecutiveMiss >= 6) {
      const rescanLimit = Math.min(hyp.length, j + 300);
      for (let k = j; k < rescanLimit; k++) {
        if (hyp[k].norm === ref[i].norm && ref[i].norm.length >= 3) {
          found = k;
          break;
        }
      }
    }

    if (found >= 0) {
      aligned[i] = {
        word: ref[i].word,
        start: hyp[found].start,
        end: hyp[found].end,
        speaker: ref[i].speaker,
        turnIndex: ref[i].turnIndex,
      };
      j = found + 1;
      matched++;
      consecutiveMiss = 0;
      if (matched >= 5) locked = true;
    } else {
      aligned[i] = {
        word: ref[i].word,
        start: null,
        end: null,
        speaker: ref[i].speaker,
        turnIndex: ref[i].turnIndex,
      };
      consecutiveMiss++;
    }
  }

  // Interpolate gaps using nearest neighbours
  for (let i = 0; i < aligned.length; i++) {
    if (aligned[i].start != null) continue;
    let prev = null;
    let next = null;
    for (let p = i - 1; p >= 0; p--) {
      if (aligned[p].start != null) {
        prev = aligned[p];
        break;
      }
    }
    for (let n = i + 1; n < aligned.length; n++) {
      if (aligned[n].start != null) {
        next = aligned[n];
        break;
      }
    }
    if (prev && next) {
      // count gap size
      let gapEnd = i;
      while (gapEnd < aligned.length && aligned[gapEnd].start == null) gapEnd++;
      const gapLen = gapEnd - (i);
      // fill this run once
      const t0 = prev.end;
      const t1 = next.start;
      const span = Math.max(0.05, t1 - t0);
      for (let g = 0; g < gapLen; g++) {
        const s = t0 + (span * g) / gapLen;
        const e = t0 + (span * (g + 1)) / gapLen;
        aligned[i + g].start = s;
        aligned[i + g].end = e;
      }
      i = gapEnd - 1;
    } else if (prev) {
      aligned[i].start = prev.end;
      aligned[i].end = prev.end + 0.25;
    } else if (next) {
      aligned[i].start = Math.max(0, next.start - 0.25);
      aligned[i].end = next.start;
    } else {
      aligned[i].start = i * 0.3;
      aligned[i].end = aligned[i].start + 0.25;
    }
  }

  return { aligned, matchRate: matched / ref.length };
}

function groupIntoSegments(aligned) {
  if (!aligned.length) return [];
  const segments = [];
  let cur = null;

  for (const w of aligned) {
    const key = `${w.turnIndex}`;
    if (!cur || cur._key !== key) {
      if (cur) {
        delete cur._key;
        cur.text = cur.words.map((x) => x.word).join(" ");
        cur.start = cur.words[0].start;
        cur.end = cur.words[cur.words.length - 1].end;
        segments.push(cur);
      }
      cur = {
        _key: key,
        speaker: w.speaker,
        start: w.start,
        end: w.end,
        text: "",
        words: [],
      };
    }
    cur.words.push({ word: w.word, start: w.start, end: w.end });
  }
  if (cur) {
    delete cur._key;
    cur.text = cur.words.map((x) => x.word).join(" ");
    cur.start = cur.words[0].start;
    cur.end = cur.words[cur.words.length - 1].end;
    segments.push(cur);
  }
  return segments;
}

/** Fallback: build segments from Whisper alone (no speaker labels). */
function segmentsFromWhisper(whisperJson) {
  const segments = [];
  for (const seg of whisperJson.segments || []) {
    const words = (seg.words || [])
      .map((w) => ({
        word: String(w.word ?? "").trim(),
        start: Number(w.start),
        end: Number(w.end),
      }))
      .filter((w) => w.word && Number.isFinite(w.start));
    if (!words.length) continue;
    segments.push({
      speaker: null,
      start: words[0].start,
      end: words[words.length - 1].end,
      text: words.map((w) => w.word).join(" "),
      words,
    });
  }
  return segments;
}

/**
 * Published BBC scripts start at "Hello, this is 6 Minute English…" and omit the
 * podcast cold-open / cross-promo (~20–40s). When we align to that script, karaoke
 * would skip the opening. Prepend Whisper words that play *before* the first
 * aligned word so the UI covers the full audio from t=0.
 */
function prependColdOpen(whisperJson, alignedSegments) {
  if (!alignedSegments?.length) return alignedSegments || [];
  const firstStart = alignedSegments[0].words?.[0]?.start ?? alignedSegments[0].start;
  // Anything starting after ~1s likely omitted a cold-open/promo.
  if (!Number.isFinite(firstStart) || firstStart < 1.0) return alignedSegments;

  const coldWords = [];
  for (const seg of whisperJson.segments || []) {
    for (const w of seg.words || []) {
      const start = Number(w.start);
      const end = Number(w.end);
      const word = String(w.word ?? "").trim();
      if (!word || !Number.isFinite(start)) continue;
      // leave a tiny cushion so we don't duplicate the first aligned word
      if (start < firstStart - 0.05) coldWords.push({ word, start, end: Number.isFinite(end) ? end : start + 0.2 });
    }
  }
  if (coldWords.length < 3) return alignedSegments;

  // Group cold-open into ~sentence-sized chunks (reuse whisper segment boundaries when possible)
  const coldSegs = [];
  let cur = null;
  for (const w of coldWords) {
    if (!cur || cur.words.length >= 28) {
      if (cur) {
        cur.text = cur.words.map((x) => x.word).join(" ");
        cur.start = cur.words[0].start;
        cur.end = cur.words[cur.words.length - 1].end;
        coldSegs.push(cur);
      }
      cur = { speaker: null, start: w.start, end: w.end, text: "", words: [w] };
    } else {
      cur.words.push(w);
    }
  }
  if (cur) {
    cur.text = cur.words.map((x) => x.word).join(" ");
    cur.start = cur.words[0].start;
    cur.end = cur.words[cur.words.length - 1].end;
    coldSegs.push(cur);
  }

  console.log(
    `  ⊕ prepended cold-open (${coldWords.length} words, 0–${firstStart.toFixed(1)}s)`,
  );
  return [...coldSegs, ...alignedSegments];
}

function extractWhisperWords(whisperJson) {
  const words = [];
  for (const seg of whisperJson.segments || []) {
    for (const w of seg.words || []) words.push(w);
  }
  return words;
}

function downloadMp3(url, dest) {
  if (existsSync(dest)) return dest;
  console.log(`  ↓ downloading audio…`);
  execFileSync("curl", ["-sL", "-o", dest, url], { stdio: "inherit", maxBuffer: 64 * 1024 * 1024 });
  if (!existsSync(dest)) throw new Error("download failed");
  return dest;
}

/**
 * whisper.cpp (`whisper-cli`) on the GPU — ~50× real time on an M3 against
 * openai-whisper's ~6× on the CPU, which is the difference between an hour and
 * a night for a catalogue. Its full JSON carries per-token times; this folds the
 * tokens back into words (a token opening with a space starts a new word) and
 * returns the openai-whisper shape the rest of this script reads.
 */
function runWhisperCpp(mp3Path, outDir, episodeId) {
  const modelPath =
    process.env.WHISPER_CPP_MODEL || join(process.env.HOME || "", ".whisper-models", `ggml-${model}.en.bin`);
  if (!existsSync(modelPath)) throw new Error(`whisper.cpp model not found: ${modelPath}`);
  console.log(`  ◔ whisper.cpp (${modelPath.replace(/^.*\//, "")})…`);
  const base = join(outDir, `${episodeId}.cpp`);
  // --threads=2 keeps a laptop cool through a long run (slower, not worse).
  const threads = (args.find((a) => a.startsWith("--threads=")) || "").split("=")[1];
  const cliArgs = ["-m", modelPath, "-f", mp3Path, "-l", "en", "-ojf", "-of", base, "-np"];
  if (threads) cliArgs.push("-t", threads);
  const result = spawnSync("whisper-cli", cliArgs, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0 || !existsSync(`${base}.json`)) {
    console.error(result.stderr || result.stdout);
    throw new Error(`whisper-cli failed (exit ${result.status})`);
  }
  const raw = JSON.parse(readFileSync(`${base}.json`, "utf8"));
  const segments = [];
  for (const seg of raw.transcription || []) {
    const words = [];
    for (const tok of seg.tokens || []) {
      // Timing markers ([_BEG_], [_TT_240]) are tokens too, sometimes glued on.
      const text = String(tok.text ?? "").replace(/\[_[A-Z]+_?\d*\]/g, "");
      if (!text.trim()) continue;
      const start = (tok.offsets?.from ?? 0) / 1000;
      const end = (tok.offsets?.to ?? 0) / 1000;
      const last = words[words.length - 1];
      if (last && !text.startsWith(" ")) {
        last.word += text;
        last.end = end;
      } else {
        words.push({ word: text.trim(), start, end });
      }
    }
    const kept = words.filter((w) => w.word);
    if (!kept.length) continue;
    segments.push({
      start: (seg.offsets?.from ?? 0) / 1000,
      end: (seg.offsets?.to ?? 0) / 1000,
      text: String(seg.text ?? "").replace(/\[_[A-Z]+_?\d*\]/g, "").trim(),
      words: kept,
    });
  }
  return { segments };
}

function runWhisper(mp3Path, outDir, episodeId) {
  mkdirSync(outDir, { recursive: true });
  const jsonOut = join(outDir, `${episodeId}.json`);
  if (engine === "cpp") {
    if (existsSync(jsonOut) && !args.includes("--force-whisper")) {
      console.log(`  ⏭  whisper json cached`);
      return JSON.parse(readFileSync(jsonOut, "utf8"));
    }
    const json = runWhisperCpp(mp3Path, outDir, episodeId);
    writeFileSync(jsonOut, JSON.stringify(json));
    return json;
  }
  // Reuse cached whisper output unless --force-whisper (re-align with --force alone)
  const forceWhisper = args.includes("--force-whisper");
  if (existsSync(jsonOut) && !forceWhisper) {
    console.log(`  ⏭  whisper json cached`);
    return JSON.parse(readFileSync(jsonOut, "utf8"));
  }

  console.log(`  ◔ whisper (${model}, word_timestamps)…`);
  const result = spawnSync(
    "whisper",
    [
      mp3Path,
      "--model", model,
      "--language", "en",
      "--word_timestamps", "True",
      "--output_format", "json",
      "--output_dir", outDir,
      "--verbose", "False",
    ],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );

  if (result.status !== 0) {
    console.error(result.stderr || result.stdout);
    throw new Error(`whisper failed (exit ${result.status})`);
  }

  // Whisper names output after the input filename stem
  const stem = mp3Path.replace(/^.*\//, "").replace(/\.mp3$/i, "");
  const produced = join(outDir, `${stem}.json`);
  const alt = join(outDir, `${episodeId}.json`);
  let path = existsSync(produced) ? produced : existsSync(alt) ? alt : null;
  if (!path) {
    // search for any new json
    throw new Error(`whisper output not found in ${outDir}`);
  }
  if (path !== alt && !existsSync(alt)) {
    writeFileSync(alt, readFileSync(path));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

// ── main ─────────────────────────────────────────────────────────────────────
// The catalogue is one file per episode under content/podcast/episodes/ —
// the single episodes.json this used to read was deleted with the split,
// so the script ENOENTed before doing any work.
const episodes = loadEpisodes();
let list = episodes;

if (only) {
  list = episodes.filter((e) => e.id === only);
  if (!list.length) {
    console.error(`✗ Episode not found: ${only}`);
    process.exit(1);
  }
} else if (showArg) {
  list = episodes.filter((e) => (e.show ?? "6min") === showArg);
}

// Prefer newest first when using --latest
list = [...list].sort((a, b) => String(b.date).localeCompare(String(a.date)));
if (latestArg) {
  list = list.slice(0, parseInt(latestArg, 10));
}

if (!list.length) {
  console.error("✗ No episodes selected. Use --only=<id> or --latest=N");
  process.exit(1);
}

console.log(
  `Aligning ${list.length} episode(s) with whisper model="${model}" minMatch=${minMatch}` +
    (preferWhisper ? " prefer-whisper" : ""),
);
const whisperCache = join(CACHE_DIR, "whisper-out");
mkdirSync(whisperCache, { recursive: true });

let done = 0;
let skipped = 0;
const whisperOnly = [];
let failed = 0;

for (const ep of list) {
  // Skip demo / slug-id duplicates (real episodes use BBC programme ids like p0nsp28m)
  if (!/^p[0-9a-z]+$/i.test(ep.id)) {
    console.log(`  ⏭  ${ep.id} (non-programme id — skip)`);
    skipped++;
    continue;
  }

  const outPath = join(TIMINGS_DIR, `${ep.id}.json`);
  if (existsSync(outPath) && !force) {
    console.log(`  ⏭  ${ep.id} already has timings`);
    skipped++;
    continue;
  }

  if (!ep.audioUrl || ep.audioUrl.startsWith("/")) {
    console.log(`  ⏭  ${ep.id} missing remote audioUrl`);
    skipped++;
    continue;
  }

  console.log(`\n▶ ${ep.id} — ${ep.title} (${ep.durationSec}s)`);
  if (dry) {
    console.log("  (dry run)");
    continue;
  }

  try {
    const mp3 = join(CACHE_DIR, `${ep.id}.mp3`);
    downloadMp3(ep.audioUrl, mp3);

    const whisperJson = runWhisper(mp3, whisperCache, ep.id);
    const whisperWords = extractWhisperWords(whisperJson);
    const turns = parseTurns(ep.transcript || "");

    let segments;
    let matchRate = 0;
    let source = "whisper";

    if (!preferWhisper && turns.length && whisperWords.length) {
      const { aligned, matchRate: rate } = alignWords(turns, whisperWords);
      matchRate = rate;
      console.log(`  ✓ aligned ${(rate * 100).toFixed(1)}% of ${aligned.length} words`);

      if (rate >= minMatch) {
        // Keep speaker labels from the published script, but never drop the
        // podcast cold-open that BBC pages omit (starts ~20–40s before "Hello…").
        segments = prependColdOpen(whisperJson, groupIntoSegments(aligned));
        source = "aligned";
      } else {
        // Published BBC scripts are often paraphrased — karaoke must follow audio.
        console.log(
          `  ⚠ match ${(rate * 100).toFixed(1)}% < ${minMatch * 100}% — using whisper ASR text (audio-true)`,
        );
        segments = segmentsFromWhisper(whisperJson);
        source = "whisper";
      }
    } else {
      if (preferWhisper) console.log(`  → prefer-whisper: using ASR text`);
      else if (!turns.length) console.log(`  → no published transcript — using whisper ASR text`);
      segments = segmentsFromWhisper(whisperJson);
      source = "whisper";
    }

    if (!segments.length) throw new Error("no segments produced");

    const payload = {
      id: ep.id,
      model,
      matchRate: Math.round(matchRate * 1000) / 1000,
      source,
      segments,
    };

    writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n");

    // An episode synced with --no-transcribe (or whose Gemini call failed) has
    // no text: the Whisper pass we just made is its transcript. No speaker
    // names — Whisper cannot tell voices apart — but every word is the audio's.
    if ((ep.transcript || "").trim().length < 300 && source === "whisper") {
      const text = segments.map((seg) => seg.text.trim()).filter(Boolean).join("\n");
      if (text.length >= 300) {
        saveEpisode({ ...ep, transcript: text });
        console.log(`  ✓ transcript filled from whisper (${text.length} chars)`);
      }
    }
    console.log(
      `  ✓ wrote ${outPath} (${segments.length} segments, ${segments.reduce((n, s) => n + s.words.length, 0)} words, source=${source})`,
    );
    await uploadTimingsToR2(ep.id, outPath);
    if (source === "whisper") whisperOnly.push(ep.id);
    done++;
  } catch (err) {
    console.error(`  ✗ ${ep.id}: ${err.message || err}`);
    failed++;
  }
}

console.log(`\nDone. aligned=${done} skipped=${skipped} failed=${failed}`);

// Whisper text has no speakers. Stamp them from the published transcript now,
// so a new episode never ships as unlabelled paragraphs waiting on a step
// nobody remembers to run (430 episodes once did).
if (whisperOnly.length) {
  console.log(`\nStamping speakers on ${whisperOnly.length} whisper-only episode(s)…`);
  spawnSync(
    process.execPath,
    [join(ROOT, "scripts/bbc/stamp-speakers.mjs"), `--only=${whisperOnly.join(",")}`, ...(noUpload ? ["--no-upload"] : [])],
    { stdio: "inherit" },
  );
}

if (failed) process.exit(1);
