#!/usr/bin/env tsx
/**
 * When each answer is said — word timings for the TTS listening corpus.
 *
 *   npx tsx scripts/tts/align-answers.ts --only=s2-repair-cafe
 *   npx tsx scripts/tts/align-answers.ts --section=1 --limit=20
 *   npx tsx scripts/tts/align-answers.ts            # the whole corpus (slow)
 *
 * Review already marks each answer in the transcript (`AnswerTranscript`), which
 * is enough to *find* a missed question. This is the other half: the moment in
 * the recording, so the player can offer "hear it again" on the eight seconds
 * that carried the answer.
 *
 * It cannot be estimated. Text position over duration looks reasonable and is
 * not: measured against Whisper on `s1-swimming-lesson-booking`, one answer came
 * out 5s off and the next 104s off, because IELTS scripts hold long pauses for
 * the reading time and every answer after one is shifted by it.
 *
 * The locator is imported, not reimplemented — `termPatterns` already knows that
 * "LX482B" is spoken "L, X, 4, 8, 2, B" and "07700 900541" as words, which is
 * exactly the matching this needs against a Whisper word stream.
 *
 * Requires the `whisper` CLI (openai-whisper) and curl. Roughly 0.4x realtime
 * on the default `base` model, so the full 459-episode corpus is an overnight
 * run; it is resumable — an episode with a timings file is skipped unless
 * --force.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { locateAnswers } from "../../src/lib/listening/answer-locate";
import { loadEpisodes } from "../lib/tts-episodes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT_DIR = join(ROOT, "src/data/tts/timings");
const CACHE = join(tmpdir(), "imora-tts-align");

const args = process.argv.slice(2);
const flag = (name: string) =>
  (args.find((a) => a.startsWith(`--${name}=`)) ?? "").split("=")[1] ?? "";
const only = flag("only");
const section = flag("section");
const limit = Number(flag("limit")) || 0;
const model = flag("model") || "base";
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");

/** Seconds of run-up so the replay starts before the answer, not on it. */
const LEAD_IN = 4;
/** Seconds kept after, so the sentence finishes. */
const LEAD_OUT = 4;

interface WordStamp { word: string; start: number; end: number }

/** One question's moment in the recording. */
interface AnswerTiming { at: number; from: number; to: number }

const normalise = (s: string) =>
  s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();

function whisperWords(mp3: string, id: string): WordStamp[] {
  mkdirSync(CACHE, { recursive: true });
  const jsonPath = join(CACHE, `${id}.json`);
  if (!existsSync(jsonPath)) {
    const res = spawnSync(
      "whisper",
      [mp3, "--model", model, "--language", "en", "--word_timestamps", "True",
       "--output_format", "json", "--output_dir", CACHE, "--verbose", "False"],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    );
    if (res.status !== 0) throw new Error(`whisper failed (${res.status})`);
  }
  const json = JSON.parse(readFileSync(jsonPath, "utf8"));
  const out: WordStamp[] = [];
  for (const seg of json.segments ?? []) {
    for (const w of seg.words ?? []) {
      const word = String(w.word ?? "").trim();
      if (word) out.push({ word, start: Number(w.start), end: Number(w.end) });
    }
  }
  return out;
}

/** One word of our own script, with where it sits in the transcript. */
interface ScriptWord { text: string; start: number; end: number }

function scriptWords(transcript: string): ScriptWord[] {
  const out: ScriptWord[] = [];
  const re = /[A-Za-z0-9'\u2019]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(transcript))) {
    const text = normalise(m[0]);
    if (text) out.push({ text, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/**
 * Line our script up against what Whisper heard, and give every word of ours a
 * time.
 *
 * Searching the ASR text for the answer directly was the first attempt and it
 * found three of six: Whisper writes a spelled-out phone number as digits, and
 * mishears a surname it has never seen. But we *wrote* this audio, so the two
 * word sequences are near-identical — a longest-common-subsequence match pins
 * the words Whisper got right, and everything between two pinned words is
 * interpolated across the gap. An occasional misheard word then costs a
 * fraction of a second, not the whole answer.
 */
function timeLine(script: ScriptWord[], heard: WordStamp[]): (number | null)[] {
  const a = script.map((w) => w.text);
  const b = heard.map((w) => normalise(w.word)).map((w) => w.replace(/\s+/g, ""));

  // LCS over word tokens. The corpus tops out near 1,200 words a side, so the
  // straightforward O(n·m) table is a few million cells — well inside what a
  // one-off alignment run can spend, and far easier to trust than a heuristic.
  const n = a.length, m2 = b.length;
  const dp = new Uint32Array((n + 1) * (m2 + 1));
  const at = (i: number, j: number) => i * (m2 + 1) + j;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m2 - 1; j >= 0; j--) {
      dp[at(i, j)] =
        a[i] === b[j]
          ? dp[at(i + 1, j + 1)] + 1
          : Math.max(dp[at(i + 1, j)], dp[at(i, j + 1)]);
    }
  }

  const times: (number | null)[] = new Array(n).fill(null);
  let i = 0, j = 0;
  while (i < n && j < m2) {
    if (a[i] === b[j]) {
      times[i] = heard[j].start;
      i++; j++;
    } else if (dp[at(i + 1, j)] >= dp[at(i, j + 1)]) i++;
    else j++;
  }

  // Fill the gaps: before the first anchor, after the last, and evenly between.
  const anchors = times.map((t, k) => (t === null ? -1 : k)).filter((k) => k >= 0);
  if (!anchors.length) return times;
  const first = anchors[0], last = anchors[anchors.length - 1];
  for (let k = 0; k < first; k++) times[k] = times[first];
  for (let k = last + 1; k < n; k++) times[k] = times[last];
  for (let p = 0; p < anchors.length - 1; p++) {
    const lo = anchors[p], hi = anchors[p + 1];
    if (hi - lo <= 1) continue;
    const t0 = times[lo]!, t1 = times[hi]!;
    for (let k = lo + 1; k < hi; k++) {
      times[k] = t0 + ((t1 - t0) * (k - lo)) / (hi - lo);
    }
  }
  return times;
}

/** The word our anchor's character offset falls in. */
function wordIndexAt(script: ScriptWord[], offset: number): number {
  for (let i = 0; i < script.length; i++) {
    if (script[i].end > offset) return i;
  }
  return Math.max(0, script.length - 1);
}

/** Only the fields this script touches; the corpus module is untyped JS. */
type AlignEpisode = {
  id: string;
  section: number;
  audioUrl?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  drill: any;
};

let eps = (loadEpisodes() as AlignEpisode[]).filter((e) => e.drill?.listening);
if (only) eps = eps.filter((e) => e.id === only);
if (section) eps = eps.filter((e) => String(e.section) === section);
if (limit) eps = eps.slice(0, limit);

if (!eps.length) {
  console.error("No episodes selected.");
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });
console.log(`Aligning ${eps.length} episode(s) with whisper model="${model}".`);

let done = 0, skipped = 0, failed = 0, located = 0, missed = 0;

for (const ep of eps) {
  const outPath = join(OUT_DIR, `${ep.id}.json`);
  if (existsSync(outPath) && !force) { skipped++; continue; }

  const drill = ep.drill;
  const transcript: string = drill.listening?.transcript ?? "";
  const answers: Record<string, unknown> = drill.answers ?? {};
  const evidence: Record<string, string | string[] | undefined> = {};
  for (const item of drill.group?.items ?? []) {
    if (item.evidence) evidence[String(item.number)] = item.evidence;
  }
  const anchors = locateAnswers({ transcript, answers, evidence });
  if (!anchors.length) { skipped++; continue; }

  try {
    const url: string = drill.listening?.audioUrl ?? ep.audioUrl;
    if (!url) { skipped++; continue; }
    mkdirSync(CACHE, { recursive: true });
    const mp3 = join(CACHE, `${ep.id}.mp3`);
    if (!existsSync(mp3)) execFileSync("curl", ["-sL", "-o", mp3, url], { maxBuffer: 64 * 1024 * 1024 });

    const heard = whisperWords(mp3, ep.id);
    // The Whisper JSON is the resumable artefact; the audio is not. Keeping
    // every MP3 would leave ~3GB in the temp directory after a corpus run.
    try { rmSync(mp3, { force: true }); } catch { /* best effort */ }
    const script = scriptWords(transcript);
    const times = timeLine(script, heard);
    const timings: Record<string, AnswerTiming> = {};
    for (const a of anchors) {
      const wi = wordIndexAt(script, a.start);
      const startAt = times[wi];
      const endAt = times[wordIndexAt(script, Math.max(a.start, a.end - 1))] ?? startAt;
      if (startAt === null || startAt === undefined) { missed++; continue; }
      timings[String(a.question)] = {
        at: Number(startAt.toFixed(2)),
        from: Number(Math.max(0, startAt - LEAD_IN).toFixed(2)),
        to: Number(((endAt ?? startAt) + LEAD_OUT).toFixed(2)),
      };
      located++;
    }

    if (!Object.keys(timings).length) { failed++; continue; }
    if (!dryRun) {
      writeFileSync(outPath, `${JSON.stringify({ id: ep.id, model, answers: timings }, null, 2)}\n`);
    }
    done++;
    console.log(`  ✓ ${ep.id.padEnd(38)} ${Object.keys(timings).length}/${anchors.length} answers timed`);
  } catch (e) {
    failed++;
    console.error(`  ✗ ${ep.id}: ${(e as Error).message}`);
  }
}

console.log(
  `\n${done} written · ${skipped} skipped · ${failed} failed · ` +
    `${located} answers timed, ${missed} not found in the audio`,
);
if (dryRun) console.log("[dry-run] nothing written.");
