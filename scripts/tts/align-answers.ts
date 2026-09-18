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
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { locateAnswers } from "../../src/lib/listening/answer-locate";
import { loadEpisodes } from "../lib/tts-episodes.mjs";
import { scriptWords, timeLine, whisperWords } from "../lib/word-align.mjs";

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

/** One question's moment in the recording. */
interface AnswerTiming { at: number; from: number; to: number }

/** The word our anchor's character offset falls in. */
function wordIndexAt(script: { start: number; end: number }[], offset: number): number {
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

    const heard = whisperWords(mp3, { model, cacheDir: CACHE });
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
