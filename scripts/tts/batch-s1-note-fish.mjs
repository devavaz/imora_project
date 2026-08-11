#!/usr/bin/env node
/**
 * Batch: S1 note/form → agy rewrite → Fish or Gemini synth → R2.
 * Strictly one drill at a time. Purges old local/tmp audio before each synth.
 *
 *   FISH_API_KEY=… node scripts/tts/batch-s1-note-fish.mjs
 *   node scripts/tts/batch-s1-note-fish.mjs --from=s1-swimming-lesson-booking
 *   node scripts/tts/batch-s1-note-fish.mjs --only=polly-s1-community-choir
 *   node scripts/tts/batch-s1-note-fish.mjs --no-synth
 *
 * Per-item `provider` in s1-note-fish-queue.json (fish|gemini). Gemini failures
 * fall back to Fish once so quota hits don't stall the queue.
 */
import { readFileSync, existsSync, appendFileSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { execFileSync } from "node:child_process";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const QUEUE_PATH = join(HERE, "s1-note-fish-queue.json");
const LOG = join(HERE, "s1-note-fish.log");

const arg = (k) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : "";
};
const fromId = arg("from");
const onlyId = arg("only");
const noSynth = process.argv.includes("--no-synth");
const dry = process.argv.includes("--dry");

if (!existsSync(QUEUE_PATH)) {
  console.error(`✗ Missing ${QUEUE_PATH} — generate queue first`);
  process.exit(1);
}
if (!noSynth && !dry) {
  if (!process.env.FISH_API_KEY && !process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEYS) {
    console.error("✗ Need FISH_API_KEY and/or GEMINI_API_KEY(S)");
    process.exit(1);
  }
}

let queue = JSON.parse(readFileSync(QUEUE_PATH, "utf8")).items || [];
if (onlyId) {
  queue = queue.filter((x) => x.id === onlyId);
  if (!queue.length) {
    console.error(`✗ --only=${onlyId} not in queue`);
    process.exit(1);
  }
} else if (fromId) {
  const idx = queue.findIndex((x) => x.id === fromId);
  if (idx >= 0) queue = queue.slice(idx);
  else console.warn(`⚠ --from=${fromId} not found; running full queue`);
}

const force = process.argv.includes("--force");
if (!onlyId && !force && existsSync(LOG)) {
  const done = new Set(
    readFileSync(LOG, "utf8")
      .split("\n")
      .filter((l) => l.startsWith("OK "))
      .map((l) => l.split(/\s+/)[1])
      .filter(Boolean),
  );
  if (done.size) {
    const before = queue.length;
    queue = queue.filter((x) => !done.has(x.id));
    console.log(`Skipping ${before - queue.length} already-OK from log (${done.size} OK lines)`);
  }
}

const providers = queue.reduce((m, x) => {
  const p = x.provider || "fish";
  m[p] = (m[p] || 0) + 1;
  return m;
}, {});
console.log(
  `Batch S1 note→agy→tts: ${queue.length} drill(s) · providers ${JSON.stringify(providers)}`,
);
appendFileSync(
  LOG,
  `\n=== batch start ${new Date().toISOString()} (${queue.length} drills, noSynth=${noSynth}, providers=${JSON.stringify(providers)}) ===\n`,
);

function runRewrite(id, provider) {
  const args = [join(HERE, "rewrite.mjs"), id, `--provider=${provider}`];
  if (noSynth) args.push("--no-synth");
  if (dry) args.push("--dry");
  execFileSync("node", args, {
    cwd: ROOT,
    stdio: "inherit",
    timeout: 1_800_000,
    env: {
      ...process.env,
      FISH_TTS_MODEL: process.env.FISH_TTS_MODEL || "s2.1-pro-free",
    },
  });
}

/** After a failed Gemini rewrite+synth, synth+upload only via Fish (skip re-agy). */
function fishSynthOnly(id) {
  console.log(`▸ Gemini failed — Fish fallback synth for ${id}`);
  execFileSync("rm", ["-rf", `/tmp/tts/${id}`], { stdio: "inherit" });
  try {
    execFileSync("rm", ["-f", join(ROOT, "public/drills/audio", `${id}.mp3`)], {
      stdio: "inherit",
    });
  } catch {
    /* ok */
  }
  execFileSync(
    "node",
    [join(HERE, "synth.mjs"), `--script=${id}`, "--provider=fish", "--wire"],
    {
      cwd: ROOT,
      stdio: "inherit",
      env: {
        ...process.env,
        FISH_TTS_MODEL: process.env.FISH_TTS_MODEL || "s2.1-pro-free",
      },
      timeout: 1_800_000,
    },
  );
  execFileSync("node", [join(HERE, "upload-r2.mjs"), id, "--purge-legacy"], {
    cwd: ROOT,
    stdio: "inherit",
  });
}

let ok = 0;
let fail = 0;
for (let i = 0; i < queue.length; i++) {
  const item = queue[i];
  let provider = (item.provider || "fish").toLowerCase();
  if (provider === "gemini" && !process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEYS) {
    console.warn(`⚠ ${item.id}: no Gemini key — using fish`);
    provider = "fish";
  }
  if (provider === "fish" && !process.env.FISH_API_KEY) {
    console.warn(`⚠ ${item.id}: no Fish key — using gemini`);
    provider = "gemini";
  }
  const label = `[${i + 1}/${queue.length}] ${item.id} · ${provider} · ${item.primaryFamily} · surname=${item.allowSurname}`;
  console.log(`\n${"─".repeat(60)}\n${label}`);
  try {
    try {
      runRewrite(item.id, provider);
    } catch (e) {
      if (provider === "gemini" && process.env.FISH_API_KEY && !noSynth && !dry) {
        fishSynthOnly(item.id);
      } else {
        throw e;
      }
    }
    const eps = JSON.parse(readFileSync(join(ROOT, "src/data/tts/episodes.json"), "utf8"));
    const row = eps.find((e) => e.id === item.id);
    const q = row ? row.drill.group.range[1] - row.drill.group.range[0] + 1 : "?";
    const line = `OK ${item.id} · provider=${provider} · family=${item.primaryFamily} · name?=${item.allowSurname ? "Y" : "N"} · layout=${item.layout} · ${row?.durationSec || "?"}s · ${q}Q`;
    console.log(line);
    appendFileSync(LOG, line + "\n");
    ok++;
  } catch (e) {
    const line = `FAIL ${item.id} · provider=${provider} · ${e.message?.slice(0, 140) || "error"}`;
    console.error(line);
    appendFileSync(LOG, line + "\n");
    fail++;
  }
}

const summary = `\n=== done: ${ok} ok, ${fail} failed ===\n`;
console.log(summary);
appendFileSync(LOG, summary);
process.exit(fail ? 1 : 0);
