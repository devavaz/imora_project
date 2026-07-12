#!/usr/bin/env node
/**
 * Generate word-level karaoke timings for BBC podcast episodes via Whisper.
 *
 * Downloads MP3 → whisper --word_timestamps → aligns to our speaker transcript
 * → writes src/data/bbc/timings/<id>.json
 *
 * Usage:
 *   npm run bbc:align -- --only=p0nvwqb1
 *   npm run bbc:align -- --latest=3
 *   npm run bbc:align -- --show=conversations --latest=5
 *   npm run bbc:align -- --force --only=p0nvwqb1
 *   npm run bbc:align -- --model=small --only=p0nvwqb1
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "../..");
const EPISODES_JSON = join(ROOT, "src/data/bbc/episodes.json");
const TIMINGS_DIR = join(ROOT, "src/data/bbc/timings");
const CACHE_DIR = join(tmpdir(), "get9-bbc-mp3");

// Known speakers (keep in sync with src/data/bbc/transcript.ts)
const SPEAKERS = [
  "Neil", "Georgie", "Beth", "Phil", "Pippa", "Becca", "Sam", "Rob",
  "Feifei", "Catherine", "Dan", "Sophie", "Sian", "Will", "William",
  "Hanan", "Hanane", "Harry", "James", "Mike", "Ellie", "Brad", "Terry", "Tracy",
  "Announcer", "Narrator", "Narrator F", "Narrator M", "Woman",
  "Charlotte Stirling-Reed", "Dr Anne Fishel", "Ruth Alexander", "Sharon Wee",
  "Anjali Sharma", "Divya Arya", "Padma Joshi", "Lali", "Munna",
  "Speaker 1", "Female voice (news intro)",
];

const SPEAKER_LINE_RE =
  /^((?:Dr\s+|Senator\s+)?[A-Z][a-zA-Z'.-]+(?:\s+[A-Z][a-zA-Z'.-]+){0,3})\s*:\s*(.*)$/;

const args = process.argv.slice(2);
const force = args.includes("--force");
const dry = args.includes("--dry");
const only = (args.find((a) => a.startsWith("--only=")) || "").split("=")[1] || "";
const latestArg = (args.find((a) => a.startsWith("--latest=")) || "").split("=")[1];
const showArg = (args.find((a) => a.startsWith("--show=")) || "").split("=")[1] || "";
const model = (args.find((a) => a.startsWith("--model=")) || "").split("=")[1] || "small";

mkdirSync(TIMINGS_DIR, { recursive: true });
mkdirSync(CACHE_DIR, { recursive: true });

// ── transcript turn parser (mirrors src/data/bbc/transcript.ts) ──────────────
function parseTurns(transcript) {
  const names = SPEAKERS.slice().sort((a, b) => b.length - a.length);
  const turns = [];
  for (const raw of transcript.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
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

function normalizeToken(w) {
  return String(w)
    .toLowerCase()
    .replace(/['']/g, "'")
    .replace(/[^a-z0-9']/g, "");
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
  const BASE_WINDOW = 24;
  const MAX_WINDOW = 120;
  const aligned = new Array(ref.length);
  let j = 0;
  let matched = 0;
  let consecutiveMiss = 0;

  for (let i = 0; i < ref.length; i++) {
    let found = -1;
    const window = Math.min(MAX_WINDOW, BASE_WINDOW + consecutiveMiss * 8);
    const limit = Math.min(j + window, hyp.length);

    // exact norm match (prefer earliest in window)
    for (let k = j; k < limit; k++) {
      if (hyp[k].norm === ref[i].norm) {
        found = k;
        break;
      }
    }
    // soft prefix/suffix match (contractions, plurals)
    if (found === -1) {
      for (let k = j; k < limit; k++) {
        const a = hyp[k].norm;
        const b = ref[i].norm;
        if (
          (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) ||
          (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a)))
        ) {
          found = k;
          break;
        }
      }
    }

    // First few ref words: scan the whole hyp stream once to lock onto content
    // after a long cold-open / promo (common on BBC podcasts).
    if (found === -1 && i < 12) {
      for (let k = j; k < hyp.length; k++) {
        if (hyp[k].norm === ref[i].norm) {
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

function runWhisper(mp3Path, outDir, episodeId) {
  mkdirSync(outDir, { recursive: true });
  const jsonOut = join(outDir, `${episodeId}.json`);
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
const episodes = JSON.parse(readFileSync(EPISODES_JSON, "utf8"));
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

console.log(`Aligning ${list.length} episode(s) with whisper model="${model}"`);
const whisperCache = join(CACHE_DIR, "whisper-out");
mkdirSync(whisperCache, { recursive: true });

let done = 0;
let skipped = 0;
let failed = 0;

for (const ep of list) {
  const outPath = join(TIMINGS_DIR, `${ep.id}.json`);
  if (existsSync(outPath) && !force) {
    console.log(`  ⏭  ${ep.id} already has timings`);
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

    if (turns.length && whisperWords.length) {
      const { aligned, matchRate: rate } = alignWords(turns, whisperWords);
      matchRate = rate;
      console.log(`  ✓ aligned ${(rate * 100).toFixed(1)}% of ${aligned.length} words`);

      if (rate >= 0.45) {
        segments = groupIntoSegments(aligned);
      } else {
        console.log(`  ⚠ low match rate — falling back to whisper-only segments`);
        segments = segmentsFromWhisper(whisperJson);
      }
    } else {
      segments = segmentsFromWhisper(whisperJson);
    }

    if (!segments.length) throw new Error("no segments produced");

    const payload = {
      id: ep.id,
      model,
      matchRate: Math.round(matchRate * 1000) / 1000,
      segments,
    };

    writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n");
    console.log(`  ✓ wrote ${outPath} (${segments.length} segments, ${segments.reduce((n, s) => n + s.words.length, 0)} words)`);
    done++;
  } catch (err) {
    console.error(`  ✗ ${ep.id}: ${err.message || err}`);
    failed++;
  }
}

console.log(`\nDone. aligned=${done} skipped=${skipped} failed=${failed}`);
if (failed) process.exit(1);
