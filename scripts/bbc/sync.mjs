#!/usr/bin/env node
/**
 * BBC Learning English — sync episodes to Cloudflare R2 + write content/podcast/episodes/<id>.json
 *
 * Supports four shows:
 *   6min          6 Minute English (default)           p02pc9tn
 *   news          Learning English from the News       p05hw4bq
 *   work          Learning English for Work            p0h6ffwg
 *   conversations Learning English Conversations       p02pc9zn
 *
 * Usage:
 *   npm run bbc:sync                                          # list 20 latest (6min)
 *   npm run bbc:sync -- --show=news --latest=1               # sync 1 news episode
 *   npm run bbc:sync -- --show=work --latest=1               # sync 1 work episode
 *   npm run bbc:sync -- --show=conversations --latest=1      # sync 1 conversations ep
 *   npm run bbc:sync -- --latest=3                           # sync 3 newest 6min eps
 *   npm run bbc:sync -- --url=<bbc-page-url>                 # sync one specific ep
 *   npm run bbc:sync -- --dry                                # preview, no upload/write
 *   npm run bbc:sync -- --latest=64 --force --keep-meta      # re-upload audio only
 *   npm run bbc:sync -- --show=easy --latest=200 --no-vocab   # transcript only, no Gemini vocab list
 *   npm run bbc:sync -- --show=vocab --latest=50 --no-vocab --no-transcribe   # audio only, text later
 */

import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { loadEpisodes, saveEpisode } from "../lib/podcast-episodes.mjs";
import { resolve, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "../..");

// ── show configs ──────────────────────────────────────────────────────────────
const SHOWS = {
  "6min": {
    rss: "https://podcasts.files.bbci.co.uk/p02pc9tn.rss",
    label: "BBC 6 Minute English",
    source: "BBC 6 Minute English · bbc.co.uk/learningenglish/features/6-minute-english",
    transcriptUrlFromDate: (yyyy, mm, dd) =>
      `https://www.bbc.co.uk/learningenglish/english/features/6-minute-english_${yyyy}/ep-${yyyy.slice(2)}${mm}${dd}`,
    transcriptStartMarker: /not a word-for-word transcript/i,
    episodeUrlRe: /6-minute-english_\d{4}\/ep-\d+/i,
  },
  news: {
    rss: "https://podcasts.files.bbci.co.uk/p05hw4bq.rss",
    label: "Learning English from the News",
    source: "BBC Learning English from the News · bbc.co.uk/learningenglish/features/learning-english-from-the-news",
    // Pages are fully JS-rendered — no static transcript available
    jsRendered: true,
    transcriptStartMarker: /not a word-for-word transcript/i,
  },
  work: {
    rss: "https://podcasts.files.bbci.co.uk/p0h6ffwg.rss",
    label: "Learning English for Work",
    source: "BBC Learning English for Work · bbc.co.uk/learningenglish/features/office-english",
    // Office English pages say "not a word-for-word script" (not "transcript")
    transcriptStartMarker: /not a word-for-word/i,
  },
  conversations: {
    rss: "https://podcasts.files.bbci.co.uk/p02pc9zn.rss",
    label: "Learning English Conversations",
    source: "BBC Learning English Conversations · bbc.co.uk/learningenglish/features/the-english-we-speak",
    // TEWS pages use "Transcript" as the section heading, not the 6min disclaimer
    transcriptStartMarker: /^Transcript$/i,
    // Every feed item links its own page, but PROMO_URL_RE below treats
    // "the-english-we-speak" as a promo — right for the other shows, wrong for
    // this one, which left 19 synced episodes with no transcript.
    episodeUrlRe: /the-english-we-speak_\d{4}\/ep-\d+/i,
  },
  easy: {
    rss: "https://podcasts.files.bbci.co.uk/p0hsrwv5.rss",
    label: "Learning Easy English",
    source: "BBC Learning Easy English · bbc.co.uk/learningenglish/english/features/real-easy-english",
    transcriptStartMarker: /^Transcript$/i,
    episodeUrlRe: /real-easy-english\/\d{6}/i,
  },
  vocab: {
    rss: "https://podcasts.files.bbci.co.uk/p02pc9xz.rss",
    label: "Learning English Vocabulary",
    source: "BBC Learning English Vocabulary · bbc.co.uk/learningenglish",
    // Feed items link no episode page — transcribe the audio
    jsRendered: true,
  },
};

// ── args ──────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const force = args.includes("--force");
const keepMeta = args.includes("--keep-meta");
const noVocab = args.includes("--no-vocab");
// Save audio + details now, transcribe later (bbc:backfill-transcripts) — for
// when the Gemini quota is spent.
const noTranscribe = args.includes("--no-transcribe");
const latestArg = (args.find((a) => a.startsWith("--latest=")) || "").split("=")[1];
const urlArg = (args.find((a) => a.startsWith("--url=")) || "").split("=")[1];
const showArg = (args.find((a) => a.startsWith("--show=")) || "").split("=")[1] || "6min";
const listOnly = !latestArg && !urlArg;
const introSec = parseInt((args.find((a) => a.startsWith("--intro=")) || "").split("=")[1] || "0", 10);

if (!SHOWS[showArg]) {
  console.error(`✗ Unknown show "${showArg}". Valid: ${Object.keys(SHOWS).join(", ")}`);
  process.exit(1);
}
const SHOW = SHOWS[showArg];
console.log(`Show: ${SHOW.label} (--show=${showArg})`);

// ── env ───────────────────────────────────────────────────────────────────────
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
  } catch {}
}
loadEnv(".env");
loadEnv(".env.local");

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET = process.env.R2_BUCKET;
const R2_PUBLIC_URL = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/$/, "");
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
// Same default as backfill-transcripts.mjs: `gemini-2.5-flash` now 404s for
// this project, which left 57 synced episodes without transcript or vocab.
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";

// ── R2 client ─────────────────────────────────────────────────────────────────
let s3;
if (!listOnly && !dry) {
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    console.error("✗ Missing R2 env vars (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET)");
    process.exit(1);
  }
  s3 = new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
}

// ── helpers ───────────────────────────────────────────────────────────────────
function between(str, open, close) {
  const s = str.indexOf(open);
  if (s === -1) return "";
  const e = str.indexOf(close, s + open.length);
  return e === -1 ? "" : str.slice(s + open.length, e);
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`${name}="([^"]*)"`, "i"));
  return m ? m[1] : "";
}

function stripCdata(s) {
  return s.replace(/<!\[CDATA\[/g, "").replace(/\]\]>/g, "");
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/(p|div|h[1-6]|li|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&hellip;|&#8230;/g, "…")
    .replace(/&lsquo;|&#8216;/g, "'")
    .replace(/&#39;|&rsquo;|&#8217;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&ldquo;|&#8220;/g, '"')
    .replace(/&rdquo;|&#8221;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ");
}

function parseDuration(raw) {
  if (!raw) return 360;
  const t = raw.trim();
  if (/^\d+$/.test(t)) return parseInt(t, 10);
  const parts = t.split(":").map(Number);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 360;
}

// ── RSS parsing ───────────────────────────────────────────────────────────────
async function fetchRss() {
  console.log(`Fetching RSS: ${SHOW.rss}`);
  const res = await fetch(SHOW.rss, { headers: { "User-Agent": "Mozilla/5.0 (compatible; get9/1.0)" } });
  if (!res.ok) throw new Error(`RSS fetch failed: ${res.status}`);
  return res.text();
}

function parseRss(xml) {
  const items = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = itemRe.exec(xml)) !== null) {
    const block = m[1];

    const title = stripHtml(stripCdata(between(block, "<title>", "</title>"))).trim();

    const secureTag = (block.match(/<ppg:enclosureSecure[^>]*>/i) || [""])[0];
    const plainTag  = (block.match(/<enclosure[^>]*>/i) || [""])[0];
    const audioUrl  = attr(secureTag, "url") || attr(plainTag, "url");

    const pubDate     = between(block, "<pubDate>", "</pubDate>").trim();
    const durationRaw = between(block, "<itunes:duration>", "</itunes:duration>").trim();
    const hook        = between(block, "<itunes:subtitle>", "</itunes:subtitle>").trim();
    const descRaw     = stripCdata(between(block, "<description>", "</description>")).trim();
    const desc        = stripHtml(descRaw).replace(/\s+/g, " ").trim();
    const linkRaw     = between(block, "<link>", "</link>").trim();

    const guidRaw  = between(block, "<guid", "</guid>");
    const progMatch = guidRaw.match(/:(p[0-9a-z]+)$/i) || linkRaw.match(/programmes\/(p[0-9a-z]+)/i);
    const progId   = progMatch ? progMatch[1] : "";

    const dateMatch = pubDate.match(/(\d{1,2})\s+(\w{3})\s+(\d{4})/);
    const MONTHS = { Jan:"01",Feb:"02",Mar:"03",Apr:"04",May:"05",Jun:"06",
                     Jul:"07",Aug:"08",Sep:"09",Oct:"10",Nov:"11",Dec:"12" };
    const date = dateMatch
      ? `${dateMatch[3]}-${MONTHS[dateMatch[2]] || "01"}-${dateMatch[1].padStart(2,"0")}`
      : "";

    // Prefer the episode page URL embedded in the RSS description.
    // Descriptions often also link promo pages (Listening Room, Real Easy English…)
    // — those must not win over the real 6-minute-english_YYYY/ep-… URL.
    const allDescUrls = [
      ...(descRaw.match(
        /https?:\/\/www\.bbc\.co\.uk\/learningenglish\/[^\s<"']+/gi,
      ) || []),
    ].map((u) => u.replace(/[.,!)]+$/, "").replace(/([^:])\/{2,}/g, "$1/"));
    const PROMO_URL_RE =
      /\/(newsletters|english\/features\/(beating|the_listening_room|real-easy-english|the-english-we-speak)|english\/features\/?$)/i;
    const preferredUrl =
      (SHOW.episodeUrlRe && allDescUrls.find((u) => SHOW.episodeUrlRe.test(u))) ||
      allDescUrls.find((u) => /6-minute-english/i.test(u) && !PROMO_URL_RE.test(u)) ||
      allDescUrls.find((u) => !PROMO_URL_RE.test(u)) ||
      "";
    let transcriptUrl = preferredUrl;
    if (!transcriptUrl && date && SHOW.transcriptUrlFromDate) {
      const [yyyy, mm, dd] = date.split("-");
      transcriptUrl = SHOW.transcriptUrlFromDate(yyyy, mm, dd);
    }
    if (!transcriptUrl) transcriptUrl = linkRaw;

    if (!title || !audioUrl) continue;
    items.push({ title, link: linkRaw, transcriptUrl, audioUrl, pubDate, date,
                 durationSec: parseDuration(durationRaw), hook, desc, progId });
  }
  return items;
}

// ── transcript extraction ─────────────────────────────────────────────────────
const KNOWN_SPEAKERS = [
  "Neil", "Georgie", "Beth", "Phil", "Pippa", "Becca", "Sam", "Rob",
  "Harry", "Tom", "Catherine", "Roy", "Alice", "Dan", "Finn", "Mike",
  "Callum", "James", "Feifei", "Jack", "Sian", "Chloe", "Will", "Sophie",
];

/**
 * Whether a scraped page is this episode's: the feed sometimes links another
 * episode's page (three Real Easy English items carried the "dream jobs"
 * page), and its transcript then lands under the wrong title. The page's
 * <title> ends with the episode name; most of the item title's words must be in it.
 */
function pageMatchesTitle(html, itemTitle) {
  const pageTitle = (html.match(/<title>([^<]*)/i)?.[1] || "").toLowerCase();
  const name = itemTitle.replace(/^[^:]*:\s*/, "").toLowerCase();
  const words = name.match(/[a-z0-9]+/g) || [];
  if (!pageTitle || !words.length) return true;
  const hits = words.filter((w) => pageTitle.includes(w)).length;
  return hits / words.length >= 0.6;
}

async function fetchTranscript(pageUrl, itemTitle = "") {
  if (!pageUrl) return "";
  if (SHOW.jsRendered) {
    console.log("  (JS-rendered page — no static transcript)");
    return "";
  }
  try {
    const res = await fetch(pageUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; get9/1.0)" },
    });
    if (!res.ok) return "";
    const html = await res.text();
    if (itemTitle && !pageMatchesTitle(html, itemTitle)) {
      console.log("  ⚠ the linked page is a different episode — not using its transcript");
      return "";
    }
    const txt = stripHtml(html);
    const lines = txt.split("\n").map((l) => l.trim()).filter(Boolean);

    const startIdx = lines.findIndex((l) => SHOW.transcriptStartMarker.test(l));
    if (startIdx === -1) return "";

    const END_MARKERS = [
      /^Next\s*(\.\.\.|…|$)/,
      /^Latest (6 Minute English|The English We Speak|Real Easy English|Office English)/i,
      /^Now try this/i,
      /^More episodes/i,
      /^Latest 6 Minute/i,
      /^Download (Audio|Transcript|PDF)/i,
      /^About BBC Learning English/i,
      /^Vocabulary$/i,
      /^Key Vocabulary$/i,
      /^BBC Learning English$/i,
      /^Learn more about/i,
      /^Find (an?|our) (A-Z|latest)/i,
      /^(Try|Practise|Want to (learn|practise))/i,
      /^View all/i,
      /^Takeaways$/i,
      /^Session (Vocabulary|Grammar|Summary)/i,
    ];
    const endIdx = lines.findIndex(
      (l, i) => i > startIdx + 2 && END_MARKERS.some((re) => re.test(l))
    );
    const body = lines.slice(startIdx + 1, endIdx === -1 ? undefined : endIdx).join("\n");

    const speakerInlineRe = new RegExp(`\\s+(${KNOWN_SPEAKERS.join("|")})\\s+`, "g");
    // A name alone on its line (The English We Speak puts each speaker's name
    // above their turn) joins the turn, same as "Neil Hello".
    const speakerStartRe  = new RegExp(`^(${KNOWN_SPEAKERS.join("|")})[ \\n](?!:)`, "gm");
    return body
      .replace(speakerInlineRe, "\n$1: ")
      .replace(speakerStartRe, "$1: ")
      .split("\n")
      .filter((l) => l.trim())
      .join("\n")
      .trim();
  } catch {
    return "";
  }
}

// ── Gemini: transcribe audio ─────────────────────────────────────────────────
async function transcribeAudio(buffer) {
  if (noTranscribe) {
    console.log("  --no-transcribe: leaving the transcript for later");
    return "";
  }
  if (!GEMINI_API_KEY) {
    console.warn("  ⚠ No GEMINI_API_KEY — skipping audio transcription");
    return "";
  }
  // 1. Upload audio to Gemini Files API
  console.log("  Uploading audio to Gemini for transcription…");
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
    }
  );
  if (!uploadRes.ok) {
    console.warn(`  ⚠ Gemini file upload failed: ${uploadRes.status}`);
    return "";
  }
  const { file } = await uploadRes.json();

  // 2. Generate transcript
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [
            { fileData: { mimeType: "audio/mpeg", fileUri: file.uri } },
            { text: "This is a BBC Learning English podcast. Transcribe all spoken dialogue. Identify each speaker by name when possible. Format every line as 'Name: text'. Output only the transcript, no commentary or headings." },
          ],
        }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 8000 },
      }),
    }
  );
  if (!res.ok) {
    console.warn(`  ⚠ Gemini transcription error: ${res.status}`);
    return "";
  }
  const j = await res.json();
  const finish = j.candidates?.[0]?.finishReason;
  if (finish && finish !== "STOP") {
    console.warn(`  ⚠ transcription stopped early (${finish}) — not using a partial transcript`);
    return "";
  }
  return (j.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
}

// ── Gemini: generate vocab + summary ─────────────────────────────────────────
async function generateMeta(title, transcript, descFallback) {
  if (!GEMINI_API_KEY) {
    console.warn("  ⚠ No GEMINI_API_KEY — skipping AI meta generation");
    return { vocab: [], summary: descFallback.slice(0, 200) };
  }

  const prompt = `You are an EFL editor for "${title}" (${SHOW.label}).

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

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 1500 },
      }),
    }
  );
  if (!res.ok) {
    console.warn(`  ⚠ Gemini error ${res.status}`);
    return { vocab: [], summary: descFallback.slice(0, 200) };
  }
  const j = await res.json();
  const raw = j.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.warn("  ⚠ Gemini returned no JSON");
    return { vocab: [], summary: descFallback.slice(0, 200) };
  }
  try {
    return JSON.parse(jsonMatch[0]);
  } catch {
    console.warn("  ⚠ Gemini JSON parse failed");
    return { vocab: [], summary: descFallback.slice(0, 200) };
  }
}

// ── ffmpeg trim ───────────────────────────────────────────────────────────────
function trimIntro(inputBuffer, skipSec) {
  if (!skipSec || skipSec <= 0) return inputBuffer;
  const tmp = join(tmpdir(), `bbc-raw-${Date.now()}.mp3`);
  const out = join(tmpdir(), `bbc-trim-${Date.now()}.mp3`);
  try {
    writeFileSync(tmp, inputBuffer);
    execFileSync("ffmpeg", ["-y", "-ss", String(skipSec), "-i", tmp, "-c", "copy", out], { stdio: "pipe" });
    return readFileSync(out);
  } finally {
    try { unlinkSync(tmp); } catch {}
    try { unlinkSync(out); } catch {}
  }
}

// ── R2 ────────────────────────────────────────────────────────────────────────
async function alreadyInR2(key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }));
    return true;
  } catch { return false; }
}

async function uploadToR2(buffer, key) {
  await s3.send(new PutObjectCommand({
    Bucket: R2_BUCKET, Key: key,
    Body: buffer, ContentLength: buffer.length,
    ContentType: "audio/mpeg",
    CacheControl: "public, max-age=31536000, immutable",
  }));
}


/** Vocab + summary from Gemini, or the feed's own description under --no-vocab. */
async function metaFor(item, transcript) {
  if (noVocab) return { summary: item.desc.slice(0, 200), vocab: [] };
  console.log("  Generating vocab + summary via Gemini…");
  return generateMeta(item.title, transcript, item.desc);
}

// ── sync one episode ──────────────────────────────────────────────────────────
async function syncEpisode(item, existing) {
  const id = item.progId;
  if (!id) throw new Error("No programme ID found for: " + item.title);

  const r2Key = `bbc/${id}.mp3`;
  const audioUrl = `${R2_PUBLIC_URL}/${r2Key}`;

  console.log(`\n▶ ${item.title} [${id}]`);

  let transcript, summary, vocab;

  if (dry) {
    console.log(`  [dry] would upload → ${r2Key}`);
    return null;
  }

  // Download audio first — needed for R2 upload and (for JS-rendered shows) Gemini transcription
  console.log("  Downloading audio from BBC…");
  const audioRes = await fetch(item.audioUrl, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; get9/1.0)" },
    redirect: "follow",
  });
  if (!audioRes.ok) throw new Error(`Audio download failed: ${audioRes.status}`);
  const rawBuffer = Buffer.from(await audioRes.arrayBuffer());
  console.log(`  audio: ${(rawBuffer.length / 1e6).toFixed(1)} MB (raw)`);
  const audioBuffer = trimIntro(rawBuffer, introSec);

  if (keepMeta && existing) {
    transcript = existing.transcript || "";
    summary    = existing.summary || item.desc.slice(0, 200);
    vocab      = existing.vocab || [];
    console.log(`  --keep-meta: using stored transcript/vocab/summary`);
  } else if (SHOW.jsRendered) {
    // Page is client-rendered — transcribe audio directly via Gemini
    transcript = await transcribeAudio(rawBuffer);
    console.log(`  transcript (audio): ${transcript.length} chars`);
    ({ summary, vocab } = await metaFor(item, transcript));
  } else {
    console.log(`  Fetching transcript from: ${item.transcriptUrl}`);
    transcript = await fetchTranscript(item.transcriptUrl, item.title);
    console.log(`  transcript: ${transcript.length} chars`);
    // Some feeds carry a second series with no transcript on its page (the
    // Conversations feed has "Beating Speaking Anxiety"): hear it instead.
    if (transcript.length < 300) {
      console.log("  no page transcript — transcribing the audio");
      transcript = await transcribeAudio(rawBuffer);
      console.log(`  transcript (audio): ${transcript.length} chars`);
    }
    ({ summary, vocab } = await metaFor(item, transcript));
  }
  console.log(`  summary: ${(summary || "").slice(0, 60)}…`);
  console.log(`  vocab: ${(vocab || []).length} items`);

  // A failed fetch must never cost a transcript we already have (a --force
  // re-sync once saved an empty one over a good one).
  if (existing?.transcript && transcript.length < existing.transcript.length / 2) {
    console.log(`  keeping the stored transcript (${existing.transcript.length} chars) over the new ${transcript.length}`);
    transcript = existing.transcript;
  }

  if (!force && await alreadyInR2(r2Key)) {
    console.log(`  ✓ already in R2, skipping upload`);
  } else {
    console.log(`  Uploading → ${r2Key}…`);
    await uploadToR2(audioBuffer, r2Key);
    console.log(`  ✓ uploaded`);
  }

  return {
    id,
    show: showArg,
    title: item.title,
    episode: id,
    date: item.date,
    durationSec: Math.max(0, item.durationSec - introSec),
    audioUrl,
    hook: item.hook || "",
    summary: summary || item.desc.slice(0, 200),
    transcript,
    vocab: Array.isArray(vocab) ? vocab : [],
    source: SHOW.source,
  };
}

// ── main ──────────────────────────────────────────────────────────────────────
const xml = await fetchRss();
const items = parseRss(xml);
console.log(`Found ${items.length} episodes in RSS feed`);

if (listOnly) {
  const existing = new Set(loadEpisodes().filter(e => e.show === showArg).map((e) => e.episode));
  console.log(`\nLatest 20 episodes for ${SHOW.label} (✓ = already synced):`);
  items.slice(0, 20).forEach((ep, i) => {
    const synced = existing.has(ep.progId) ? "✓" : " ";
    console.log(`  ${synced} ${String(i + 1).padStart(2)}. [${ep.progId}] ${ep.title} (${ep.date})`);
  });
  console.log("\nRun with --latest=N to sync episodes.");
  process.exit(0);
}

let toSync = [];
if (urlArg) {
  const match = items.find((ep) => ep.link === urlArg || ep.transcriptUrl === urlArg || ep.progId === urlArg);
  if (!match) { console.error("✗ Episode not found in RSS for URL:", urlArg); process.exit(1); }
  toSync = [match];
} else if (latestArg) {
  const n = parseInt(latestArg, 10);
  const existing = new Set(loadEpisodes().filter(e => e.show === showArg).map((e) => e.episode));
  toSync = force
    ? items.slice(0, n)
    : items.filter((ep) => !existing.has(ep.progId)).slice(0, n);
  if (!toSync.length) { console.log("No new episodes to sync."); process.exit(0); }
}

const episodes = loadEpisodes();
const episodeMap = new Map(episodes.map((e) => [e.id, e]));
for (const item of toSync) {
  try {
    const ep = await syncEpisode(item, episodeMap.get(item.progId));
    if (!ep) continue;
    if (!dry) {
      saveEpisode(ep);
      console.log(`  ✓ content/podcast/episodes/${ep.id}.json written — run npm run bbc:gen-index`);
    }
  } catch (err) {
    console.error(`  ✗ Failed: ${err.message}`);
  }
}

console.log("\nDone.");
