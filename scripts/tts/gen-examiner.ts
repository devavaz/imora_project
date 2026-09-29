#!/usr/bin/env tsx
/**
 * The examiner's own lines in the examiner room — render, time, upload.
 *
 *   npx tsx scripts/tts/gen-examiner.ts               # any line not rendered yet
 *   npx tsx scripts/tts/gen-examiner.ts --force       # every line again
 *   npx tsx scripts/tts/gen-examiner.ts --dry-run     # synth + time, upload nothing
 *
 * She used to ask with `window.speechSynthesis`, which on every Mac and iPhone
 * is a man's voice ("Daniel") coming out of a drawn woman, and on every other
 * device a different stranger. The lines are few and fixed, so they are
 * rendered once, on the same Fish Audio path as the model answers
 * (`gen-shadowing.ts`), and timed with Whisper so her subtitles and her mouth
 * follow the sound rather than a guess.
 *
 * Keyed by the **text**, not an id: `EXAMINER_LINES` is derived from the room
 * turns, and an edited lead-in or question is simply a line with no clip yet —
 * this renders it, and the room reads it with the browser voice until then.
 * Clips for lines no longer in the room are dropped on the next run.
 *
 * Needs FISH_API_KEY, R2 env, `ffmpeg`/`ffprobe`, and the `whisper` CLI.
 * Output: `src/data/drills/productive/examiner-audio.json`.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { EXAMINER_LINES } from "../../src/data/drills/productive/examiner-room";
import type { ExaminerClip } from "../../src/data/drills/productive/examiner-clips";
import { chunkTimes, fishSynth, loadEnv, master, uploadMp3 } from "../lib/fish-render.mjs";
import { audioSeconds, scriptWords, whisperWords } from "../lib/word-align.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "src/data/drills/productive/examiner-audio.json");
const WORK = join(tmpdir(), "imora-examiner");

loadEnv(ROOT);

const args = process.argv.slice(2);
const flag = (name: string) => (args.find((a) => a.startsWith(`--${name}=`)) ?? "").split("=")[1] ?? "";
const whisperModel = flag("model") || "base";
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");

/**
 * Her voice: "british female" from the Fish library — the clear, even read the
 * listening pipeline maps `bf_emma` to.
 *
 * Deliberately *not* "British woman 1", who reads every model answer. The
 * reader hears the examiner ask and then the model answer; one voice doing
 * both is the examiner answering her own question.
 */
const VOICE = { id: "7da08ad79a8a4492b2c6b54091499922", label: "british female" };

/**
 * Quicker than the model answers (0.62), still well under the library
 * voice's own pace. This voice reads slower than the model's: 0.72 measured
 * 120–130wpm on the questions, which is a careful reader rather than an
 * examiner, so 0.82. The script prints the wpm each line lands on.
 */
const SPEED = Number(flag("speed")) || 0.82;

/** Content-addressed, so an edited line is a new file and never a stale cached one. */
const r2Key = (text: string) =>
  `drills/speaking/examiner/${createHash("sha1").update(text).digest("hex").slice(0, 12)}.mp3`;

async function main() {
  if (!process.env.FISH_API_KEY) {
    console.error("✗ FISH_API_KEY not set");
    process.exit(1);
  }
  mkdirSync(WORK, { recursive: true });

  const existing: Record<string, ExaminerClip> = existsSync(OUT)
    ? (JSON.parse(readFileSync(OUT, "utf8")).clips ?? {})
    : {};
  const out: Record<string, ExaminerClip> = {};
  let done = 0;
  let skipped = 0;

  for (const [n, text] of EXAMINER_LINES.entries()) {
    if (existing[text] && !force) {
      out[text] = existing[text];
      skipped++;
      continue;
    }
    process.stdout.write(`▸ "${text}" … `);
    const raw = join(WORK, `${n}.raw.mp3`);
    const mp3 = join(WORK, `${n}.mp3`);

    writeFileSync(raw, await fishSynth(text, { voiceId: VOICE.id, speed: SPEED }));
    master(raw, mp3);
    const seconds = audioSeconds(mp3);

    // Always re-time: the work files are numbered, so a cached transcript
    // could belong to whichever line held this number last run.
    const heard = whisperWords(mp3, { model: whisperModel, cacheDir: WORK, force: true });
    const tokens = text.match(/\S+/g) ?? [];
    // A line this short that Whisper cannot place is still worth playing: the
    // times only drive her subtitles and her mouth, so spread them evenly.
    const words = chunkTimes(text, heard) ?? tokens.map((_, i) => Number(((i / tokens.length) * seconds).toFixed(2)));

    const url = dryRun ? `(dry-run)/${r2Key(text)}` : await uploadMp3(r2Key(text), mp3);
    out[text] = { url, seconds, words, voice: VOICE.label };
    done++;
    const wpm = Math.round((scriptWords(text).length / seconds) * 60);
    console.log(`${seconds}s · ${wpm} wpm`);
  }

  const dropped = Object.keys(existing).filter((t) => !(t in out)).length;
  if (!dryRun && (done || dropped)) {
    writeFileSync(OUT, `${JSON.stringify({ voice: VOICE.label, speed: SPEED, clips: out }, null, 2)}\n`);
  }
  console.log(
    `\n${done} rendered · ${skipped} already done · ${dropped} dropped${dryRun ? " · [dry-run] nothing written" : ""}`,
  );
}

void main();
