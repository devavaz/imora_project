#!/usr/bin/env node
/**
 * Stamp speaker labels onto whisper-fallback karaoke timings — no re-transcribe.
 *
 * BBC 6 Minute English pages aren't word-for-word, so `bbc:align` often falls
 * back to raw Whisper ASR text (`source: "whisper"`), which has NO speaker info.
 * Those transcripts render as anonymous paragraphs (you can't tell who's talking),
 * unlike the "aligned" news episodes that keep `Neil:`/`Beth:` chips.
 *
 * This post-processes the EXISTING timing JSON: it monotonically matches each
 * Whisper segment to a turn in our published transcript and copies that turn's
 * speaker onto the segment — keeping the accurate word-level karaoke intact.
 * Adjacent same-speaker segments are merged so each speaker turn gets one chip.
 *
 * Local path:  src/data/bbc/timings/<id>.json   (authoring cache)
 * R2 key:      bbc/timings/<id>.json            (production source of truth)
 *
 * Usage:
 *   npm run bbc:stamp-speakers
 *   npm run bbc:stamp-speakers -- --only=p0mmwhsn
 *   npm run bbc:stamp-speakers -- --only=p0mmwhsn,p0ny0rsz   # bbc:align passes its whisper-only episodes
 *   npm run bbc:stamp-speakers -- --dry
 *   npm run bbc:stamp-speakers -- --no-upload
 *   npm run bbc:stamp-speakers -- --force   # restamp even files that already have speakers
 */

import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { loadEpisodes } from "../lib/podcast-episodes.mjs";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "../..");
const TIMINGS_DIR = join(ROOT, "src/data/bbc/timings");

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

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const force = args.includes("--force");
const noUpload = args.includes("--no-upload");
const only = (args.find((a) => a.startsWith("--only=")) || "").split("=")[1] || "";
// Skip stamping when too few tokens match a turn — avoids inventing wrong labels.
const minMatch = parseFloat(
  (args.find((a) => a.startsWith("--min-match=")) || "").split("=")[1] || "0.3",
);

// Known speakers (keep in sync with scripts/bbc/align-timings.mjs + transcript.ts)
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
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6",
  seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12",
  thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17",
  eighteen: "18", nineteen: "19", twenty: "20", thirty: "30", forty: "40",
  fifty: "50", sixty: "60", seventy: "70", eighty: "80", ninety: "90", hundred: "100",
};

function normalizeToken(w) {
  let t = String(w).toLowerCase().replace(/['']/g, "'").replace(/[^a-z0-9']/g, "");
  if (NUMBER_WORDS[t]) t = NUMBER_WORDS[t];
  if (t === "ok" || t === "okay" || t === "okey") t = "ok";
  if (t === "cos" || t === "cause") t = "because";
  if (t === "gonna") t = "going";
  if (t === "wanna") t = "want";
  if (t === "im") t = "i'm";
  if (t === "dont") t = "don't";
  if (t === "didnt") t = "didn't";
  if (t === "its") t = "it's";
  return t;
}

function tokenizeText(text) {
  return text.split(/\s+/).map((w) => w.trim()).filter(Boolean);
}

/**
 * Assign a speaker to each Whisper segment by monotonically matching its words
 * against the published transcript's turns. Returns { speakers, matchRate }.
 */
function assignSpeakers(segments, turns) {
  // Reference token stream (published script), tagged with turn + speaker.
  const ref = [];
  for (let ti = 0; ti < turns.length; ti++) {
    for (const w of tokenizeText(turns[ti].text)) {
      const norm = normalizeToken(w);
      if (norm) ref.push({ norm, turnIndex: ti, speaker: turns[ti].speaker });
    }
  }
  if (!ref.length) return { wordSpeakers: segments.map((s) => s.words.map(() => null)), matchRate: 0 };

  // Flatten hyp (Whisper) words, tagged with their segment and word index.
  const hyp = [];
  for (let si = 0; si < segments.length; si++) {
    segments[si].words.forEach((w, wi) => {
      const norm = normalizeToken(w.word);
      if (norm) hyp.push({ norm, segIndex: si, wordIndex: wi });
    });
  }

  // Skip the podcast cold-open / cross-promo montage (clips from OTHER episodes)
  // that BBC prepends — its words spuriously match far-ahead ref positions and
  // race the monotonic pointer to the end. Anchor where the published script
  // first appears in the ASR stream. We try several 4-grams from the start of
  // the script (not just ref[0]) because the very first words are often garbled
  // by ASR or preceded by a promo, and pick the earliest audio position that
  // matches — that's where the real episode begins.
  // Verify a candidate anchor by walking ~24 ref tokens forward from (refPos)
  // against hyp from (hypPos) within a small window; returns the match count.
  // The true anchor verifies near-perfectly; a promo false-match does not.
  function verifyAnchor(hypPos, refPos) {
    let hh = hypPos;
    let count = 0;
    for (let s = 0; s < 24 && refPos + s < ref.length; s++) {
      const target = ref[refPos + s].norm;
      const lim = Math.min(hh + 6, hyp.length);
      for (let k = hh; k < lim; k++) {
        if (hyp[k].norm === target) { hh = k + 1; count++; break; }
      }
    }
    return count;
  }

  function findAnchor() {
    const L = 4;
    const MAX_OFFSET = 25;
    let best = { hypPos: 0, refPos: 0, score: -1 };
    for (let o = 0; o + L <= ref.length && o <= MAX_OFFSET; o++) {
      const needle = ref.slice(o, o + L).map((w) => w.norm);
      if (needle.some((n) => !n || n.length < 2)) continue;
      for (let k = 0; k + L <= hyp.length; k++) {
        let ok = true;
        for (let x = 0; x < L; x++) {
          if (hyp[k + x].norm !== needle[x]) { ok = false; break; }
        }
        if (ok) {
          // Prefer the best-verified anchor; tie-break on earliest audio position.
          const score = verifyAnchor(k, o);
          if (score > best.score || (score === best.score && k < best.hypPos)) {
            best = { hypPos: k, refPos: o, score };
          }
          break; // earliest hyp match for this offset
        }
      }
    }
    return best;
  }

  // A small FIXED forward window is critical: BBC 6-min scripts aren't
  // word-for-word, so local paraphrase gaps are unavoidable. A growing window
  // lets a single spurious far-ahead match rocket the pointer to the end and
  // desync the rest. Keeping the window small (~12) glues the pointer to the
  // true position — paraphrased words just miss locally, then re-sync.
  const WINDOW = 12;
  const anchor = findAnchor();
  const start = anchor.hypPos;
  let r = anchor.refPos;
  let matched = 0;
  let total = 0;

  // Speaker per Whisper word, from the turn its match sits in. Per word, not
  // per segment: a Whisper segment often runs across a turn change ("…a
  // question for you. / Okay."), and a segment-level vote put the whole thing
  // on one speaker and shifted every label after it by one line. A segment
  // merged by an earlier stamp could then never be split again.
  const wordSpeakers = segments.map((s) => s.words.map(() => null));

  for (let i = start; i < hyp.length; i++) {
    const norm = hyp[i].norm;
    total++;
    const limit = Math.min(r + WINDOW, ref.length);
    let found = -1;
    for (let k = r; k < limit; k++) {
      if (ref[k].norm === norm) { found = k; break; }
    }
    if (found === -1 && norm.length >= 5) {
      for (let k = r; k < limit; k++) {
        const a = ref[k].norm;
        if (a.length >= 5 && (a.startsWith(norm) || norm.startsWith(a))) { found = k; break; }
      }
    }
    if (found >= 0) {
      const sp = ref[found].speaker;
      if (sp) wordSpeakers[hyp[i].segIndex][hyp[i].wordIndex] = sp;
      r = found + 1;
      matched++;
    }
  }

  const flat = wordSpeakers.flat();
  // Unmatched words belong to whoever was speaking; leading ones to the first voice.
  let last = null;
  for (let i = 0; i < flat.length; i++) {
    if (flat[i]) last = flat[i];
    else flat[i] = last;
  }
  const first = flat.find(Boolean) ?? null;
  for (let i = 0; i < flat.length && !flat[i]; i++) flat[i] = first;
  // A one- or two-word run between two stretches of the same voice is a stray
  // match ("Neil" said by Sophie), not a turn — unless it is a whole sentence
  // of its own: "Okay." between two of Neil's lines is Sophie answering.
  const words = segments.flatMap((s) => s.words.map((w) => w.word));
  const ends = (i) => i < 0 || /[.?!…]["')\]]*$/.test(words[i] ?? "");
  for (let i = 0; i < flat.length; ) {
    let j = i;
    while (j < flat.length && flat[j] === flat[i]) j++;
    const sentence = ends(i - 1) && ends(j - 1);
    if (j - i <= 2 && !sentence && i > 0 && j < flat.length && flat[i - 1] === flat[j]) {
      for (let k = i; k < j; k++) flat[k] = flat[i - 1];
    }
    i = j;
  }
  let k = 0;
  for (const words of wordSpeakers) for (let wi = 0; wi < words.length; wi++) words[wi] = flat[k++];

  return { wordSpeakers, matchRate: total ? matched / total : 0 };
}

/** Cut each segment where its words change speaker. */
function splitBySpeaker(segments, wordSpeakers) {
  const out = [];
  segments.forEach((seg, si) => {
    let run = null;
    seg.words.forEach((w, wi) => {
      const sp = wordSpeakers[si][wi];
      if (!run || run.speaker !== sp) {
        run = { speaker: sp, start: w.start, end: w.end, text: "", words: [] };
        out.push(run);
      }
      run.words.push(w);
      run.end = w.end;
    });
  });
  for (const seg of out) seg.text = seg.words.map((w) => w.word).join(" ");
  return out;
}

/** Merge adjacent segments that share a speaker so each turn renders as one chip. */
function mergeBySpeaker(segments) {
  const merged = [];
  for (const seg of segments) {
    const prev = merged[merged.length - 1];
    if (prev && prev.speaker === seg.speaker) {
      prev.words.push(...seg.words);
      prev.text = `${prev.text} ${seg.text}`.trim();
      prev.end = seg.end;
    } else {
      merged.push({ ...seg, words: [...seg.words] });
    }
  }
  return merged;
}

function getR2() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, NEXT_PUBLIC_R2_PUBLIC_URL } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) return null;
  return {
    bucket: R2_BUCKET,
    publicBase: (NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/+$/, ""),
    client: new S3Client({
      region: "auto",
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    }),
  };
}

async function uploadToR2(id, filePath) {
  if (noUpload) return;
  const r2 = getR2();
  if (!r2) {
    console.log(`  ⚠ R2 env not set — local only (run npm run bbc:upload-timings later)`);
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
  console.log(`  ↑ R2 ${r2.publicBase ? `${r2.publicBase}/${key}` : key}`);
}

// ── main ─────────────────────────────────────────────────────────────────────
// The catalogue is one file per episode under content/podcast/episodes/ —
// the single episodes.json this used to read was deleted with the split,
// so the script ENOENTed before doing any work.
const episodes = loadEpisodes();
const byId = new Map(episodes.map((e) => [e.id, e]));

if (!existsSync(TIMINGS_DIR)) {
  console.error(`✗ No timings dir at ${TIMINGS_DIR}`);
  process.exit(1);
}

let files = readdirSync(TIMINGS_DIR).filter((f) => f.endsWith(".json"));
if (only) {
  const ids = new Set(only.split(","));
  files = files.filter((f) => ids.has(f.replace(/\.json$/, "")));
  if (!files.length) {
    console.error(`✗ Local timings not found: ${only}`);
    process.exit(1);
  }
}

console.log(`Stamping speakers on ${files.length} timing file(s)…`);
let stamped = 0;
let skipped = 0;
let failed = 0;

for (const f of files) {
  const id = f.replace(/\.json$/, "");
  const path = join(TIMINGS_DIR, f);
  try {
    const timing = JSON.parse(readFileSync(path, "utf8"));
    // "aligned" files carry real word-level speaker labels from the published
    // script — never overwrite those. We (re)stamp only whisper-derived files
    // ("whisper" fallback, or "whisper+speakers" from a previous stamp pass).
    if (timing.source === "aligned" && !force) {
      skipped++;
      continue;
    }

    const ep = byId.get(id);
    if (!ep || !ep.transcript) {
      console.log(`  ⏭  ${id} — no published transcript`);
      skipped++;
      continue;
    }
    const turns = parseTurns(ep.transcript);
    if (!turns.some((t) => t.speaker)) {
      console.log(`  ⏭  ${id} — transcript has no speaker turns`);
      skipped++;
      continue;
    }

    const { wordSpeakers, matchRate } = assignSpeakers(timing.segments, turns);
    if (matchRate < minMatch) {
      console.log(`  ⏭  ${id} — match ${(matchRate * 100).toFixed(1)}% < ${minMatch * 100}% (too paraphrased, leaving as-is)`);
      skipped++;
      continue;
    }

    timing.segments = mergeBySpeaker(splitBySpeaker(timing.segments, wordSpeakers));
    timing.source = "whisper+speakers";
    timing.speakerMatchRate = Math.round(matchRate * 1000) / 1000;

    const labelled = timing.segments.filter((s) => s.speaker).length;
    console.log(
      `  ✓ ${id} — match ${(matchRate * 100).toFixed(1)}%, ${labelled}/${timing.segments.length} segments labelled`,
    );

    if (dry) { stamped++; continue; }
    writeFileSync(path, JSON.stringify(timing, null, 2) + "\n");
    await uploadToR2(id, path);
    stamped++;
  } catch (err) {
    console.error(`  ✗ ${id}: ${err.message || err}`);
    failed++;
  }
}

console.log(`\nDone. stamped=${stamped} skipped=${skipped} failed=${failed}`);
if (failed) process.exit(1);
