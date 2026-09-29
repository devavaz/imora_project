#!/usr/bin/env tsx
/**
 * The model answers the Shadowing drill plays — render, time, upload.
 *
 *   npx tsx scripts/tts/gen-shadowing.ts               # anything not rendered yet
 *   npx tsx scripts/tts/gen-shadowing.ts --only=sh-1
 *   npx tsx scripts/tts/gen-shadowing.ts --force --model=small
 *   npx tsx scripts/tts/gen-shadowing.ts --dry-run     # synth + time, upload nothing
 *
 * The drill used to speak its script with `window.speechSynthesis`, and the
 * *whole* drill rested on that voice's word-boundary events: they drove the
 * karaoke highlight and they were the model's timeline, which is what
 * `shadow-match.ts` lines the reader's voice up against. That made the score a
 * function of the browser. Safari and Firefox fire boundary events sparsely or
 * not at all, so the highlight stuck on the first word and the timing check
 * scored a perfect run as silent; and every reader heard a different voice at
 * a different speed, so "your pace vs the model" compared two people to two
 * different models.
 *
 * So the voice is rendered once, here, by the same Fish Audio path the
 * listening drills use, and the word times are **measured** off that render
 * with Whisper rather than reported by a browser. One British woman reads
 * every set: this drill teaches you to copy a rhythm, and a rhythm that
 * changes per device or per card is not one you can practise.
 *
 * Needs FISH_API_KEY, R2 env, `ffmpeg`/`ffprobe`, and the `whisper` CLI.
 * Output: `src/data/drills/productive/shadowing-audio.json`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { SHADOWING } from "../../src/data/drills/productive/content";
import { chunkTimes, fishSynth, loadEnv, master, uploadMp3 } from "../lib/fish-render.mjs";
import { audioSeconds, anchorRatio, scriptWords, whisperWords } from "../lib/word-align.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "src/data/drills/productive/shadowing-audio.json");
const WORK = join(tmpdir(), "imora-shadowing");

loadEnv(ROOT);

const args = process.argv.slice(2);
const flag = (name: string) => (args.find((a) => a.startsWith(`--${name}=`)) ?? "").split("=")[1] ?? "";
const only = flag("only");
const whisperModel = flag("model") || "base";
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");

/**
 * The model voice: one British woman, every set.
 *
 * "British woman 1" from the Fish library — the warm, mid-register read the
 * listening pipeline maps `bf_alice` to. A news-reader voice is the wrong
 * model here: Part 1 is someone answering a question about their life, and a
 * reader shadowing a bulletin learns a register the exam does not want.
 */
const VOICE = { id: "a30df91a10b346b9bcb2512010d2cb44", label: "British woman 1" };

/**
 * How fast the model reads, as a multiplier on the library voice.
 *
 * Not 1.0, and not the 0.92 the browser voice was asked for. This library
 * voice reads at about 220wpm at its own pace — fine for a narrator, useless
 * as a shadowing model, because shadowing means speaking *over* the voice a
 * half-word behind it, and at 220wpm a learner spends the whole clip catching
 * up and never hears the stress. Measured on `sh-1`: 0.82 → 210wpm, 0.72 →
 * 167, 0.62 → 145. 145 is conversational English and is followable, so 0.62.
 *
 * `--speed=` overrides it, and the script prints the wpm it landed on, so a
 * re-render is checked rather than guessed at.
 */
const SPEED = Number(flag("speed")) || 0.62;

const FISH_KEY = process.env.FISH_API_KEY ?? "";

/** Where a rendered clip lives, publicly. No provider name in a product URL. */
const r2Key = (id: string) => `drills/speaking/shadowing/${id}.mp3`;

interface Clip {
  /** Public URL of the render. */
  url: string;
  /** Measured length of the clip. */
  seconds: number;
  /**
   * When each token of the script is spoken, in seconds.
   *
   * One entry per **whitespace-separated chunk**, because that is what the
   * drill draws: it keeps punctuation attached to its word, so "eating-out"
   * and "nowadays—well," are one highlight each. The aligner works in letter
   * runs instead — it must, to compare against a recogniser — so a chunk takes
   * the time of the first letter-run inside it. Emitting the aligner's own
   * indices here would silently drift the highlight by one token per hyphen,
   * and further the deeper into the script you read.
   */
  words: number[];
  /** Which library voice read it, so a re-render can be matched or deliberately changed. */
  voice: string;
  /** Share of our words Whisper pinned exactly — below ~0.8 the times are mostly interpolated. */
  match: number;
}

async function main() {
  if (!FISH_KEY) {
    console.error("✗ FISH_API_KEY not set");
    process.exit(1);
  }
  mkdirSync(WORK, { recursive: true });

  const existing: Record<string, Clip> = existsSync(OUT)
    ? (JSON.parse(readFileSync(OUT, "utf8")).clips ?? {})
    : {};

  let sets = SHADOWING;
  if (only) sets = sets.filter((s) => s.id === only);
  if (!sets.length) {
    console.error(`✗ no shadowing set matches --only=${only}`);
    process.exit(1);
  }

  const out: Record<string, Clip> = { ...existing };
  let done = 0;
  let skipped = 0;

  for (const set of sets) {
    if (existing[set.id] && !force) {
      skipped++;
      continue;
    }
    process.stdout.write(`▸ ${set.id} … `);
    const raw = join(WORK, `${set.id}.raw.mp3`);
    const mp3 = join(WORK, `${set.id}.mp3`);

    writeFileSync(raw, await fishSynth(set.script, { voiceId: VOICE.id, speed: SPEED }));
    master(raw, mp3);
    const seconds = audioSeconds(mp3);

    // `--force` re-times as well as re-renders — see `whisperWords`.
    const heard = whisperWords(mp3, { model: whisperModel, cacheDir: WORK, force });
    const script = scriptWords(set.script);
    const words = chunkTimes(set.script, heard);
    const match = anchorRatio(script, heard);

    if (!words) {
      console.log("✗ whisper heard nothing — skipped");
      continue;
    }

    const url = dryRun ? `(dry-run)/${r2Key(set.id)}` : await uploadMp3(r2Key(set.id), mp3);
    out[set.id] = {
      url,
      seconds,
      words,
      voice: VOICE.label,
      match: Number(match.toFixed(2)),
    };
    done++;
    const wpm = Math.round((script.length / seconds) * 60);
    console.log(`${seconds}s · ${words.length} words · ${wpm} wpm · ${Math.round(match * 100)}% pinned`);
    if (match < 0.8) {
      console.log(`    ⚠ low match — times between anchors are interpolated. Try --model=small.`);
    }
  }

  if (!dryRun && done) {
    writeFileSync(
      OUT,
      `${JSON.stringify({ voice: VOICE.label, speed: SPEED, whisper: whisperModel, clips: out }, null, 2)}\n`,
    );
  }
  console.log(`\n${done} rendered · ${skipped} already done${dryRun ? " · [dry-run] nothing written" : ""}`);
}

void main();
