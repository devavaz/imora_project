#!/usr/bin/env node
/**
 * Rewrite no-audio easy S1 scripts (note/table/sentence/MC/short_answer) to the
 * IELTS beginner contract via agy. Does NOT synthesize audio.
 *
 *   node scripts/tts/batch-rewrite-beginner.mjs
 *   node scripts/tts/batch-rewrite-beginner.mjs --limit=3
 *   node scripts/tts/batch-rewrite-beginner.mjs --only=s1-camping-site
 *   node scripts/tts/batch-rewrite-beginner.mjs --failed-only
 */
import {
  readFileSync,
  writeFileSync,
  existsSync,
  readdirSync,
  appendFileSync,
  mkdirSync,
  openSync,
  closeSync,
  unlinkSync,
} from "node:fs";
import { resolve, join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { loadEpisodes } from "../lib/tts-episodes.mjs";
import { nonNarrWords, estimateDurationSec } from "./script-length.mjs";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
const LOG = join(HERE, "batch-rewrite-beginner.log");
const STATE = join(HERE, "batch-rewrite-beginner.state.json");
const LOCK_DIR = join(ROOT, ".tmp", "tts-rewrite-locks");

const BEGINNER_TYPES = new Set([
  "note_completion",
  "form_completion",
  "table_completion",
  "sentence_completion",
  "short_answer",
  "multiple_choice",
]);

const arg = (k) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.split("=")[1] : "";
};
const fromId = arg("from");
const onlyId = arg("only");
const limit = Number(arg("limit") || 0) || 0;
const failedOnly = process.argv.includes("--failed-only");

function loadJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function saveState(patch) {
  const cur = loadJson(STATE, { done: [], failed: [], skipped: [] });
  const done = new Set([...(cur.done || []), ...(patch.done || [])]);
  const failed = new Set([...(cur.failed || []), ...(patch.failed || [])]);
  const skipped = new Set([...(cur.skipped || []), ...(patch.skipped || [])]);
  for (const id of patch.clearFailed || []) failed.delete(id);
  writeFileSync(
    STATE,
    JSON.stringify(
      { done: [...done].sort(), failed: [...failed].sort(), skipped: [...skipped].sort() },
      null,
      2,
    ) + "\n",
  );
}

function tryLock(id) {
  mkdirSync(LOCK_DIR, { recursive: true });
  const p = join(LOCK_DIR, `${id}.lock`);
  try {
    const fd = openSync(p, "wx");
    writeFileSync(fd, `${process.pid}\n`);
    closeSync(fd);
    return true;
  } catch {
    return false;
  }
}

function unlock(id) {
  try {
    unlinkSync(join(LOCK_DIR, `${id}.lock`));
  } catch {
    /* already gone */
  }
}

function missingAudio(ep) {
  return !ep || ep.needsAudio === true;
}

const episodes = loadEpisodes();
const epById = new Map(episodes.map((e) => [e.id, e]));

const allIds = readdirSync(SCRIPTS_DIR)
  .filter((f) => f.endsWith(".json") && !f.startsWith("polly-"))
  .map((f) => f.replace(/\.json$/, ""))
  .sort();

const state = loadJson(STATE, { done: [], failed: [], skipped: [] });
const done = new Set(state.done || []);
const failedPrev = new Set(state.failed || []);

let queue = [];
for (const id of allIds) {
  if (onlyId && id !== onlyId) continue;
  if (failedOnly && !failedPrev.has(id)) continue;
  if (done.has(id) && !failedOnly) continue;
  if (done.has(id) && failedOnly) continue;
  const script = loadJson(join(SCRIPTS_DIR, `${id}.json`), null);
  if (!script) continue;
  const ep = epById.get(id);
  if (!missingAudio(ep)) continue;
  if ((script.difficulty || "easy") !== "easy") continue;
  if (script.section !== 1) continue;
  const type = script.drill?.group?.type || "";
  if (!BEGINNER_TYPES.has(type)) continue;
  const words = nonNarrWords(script);
  const q =
    (script.drill?.group?.range?.[1] - script.drill?.group?.range?.[0] + 1) || 0;
  // Already beginner-shaped — skip.
  if (words <= 480 && q <= 5) {
    if (!state.skipped?.includes(id)) saveState({ skipped: [id] });
    continue;
  }
  queue.push(id);
}

if (fromId) {
  const idx = queue.indexOf(fromId);
  if (idx >= 0) queue = queue.slice(idx);
}
if (limit > 0) queue = queue.slice(0, limit);

const header = `\n=== beginner rewrite ${new Date().toISOString()} · ${queue.length} queued · done=${done.size} · failed=${failedPrev.size} ===\n`;
console.log(header.trim());
appendFileSync(LOG, header);

let ok = 0;
let fail = 0;

for (let i = 0; i < queue.length; i++) {
  const id = queue[i];
  const live = loadJson(STATE, { done: [], failed: [] });
  if ((live.done || []).includes(id)) {
    console.log(`  skip ${id} — already done by another worker`);
    continue;
  }
  if (!tryLock(id)) {
    console.log(`  skip ${id} — locked by another worker`);
    continue;
  }
  const label = `[${i + 1}/${queue.length}] ${id}`;
  console.log(`\n${"─".repeat(64)}\n${label}`);
  try {
    execFileSync("node", [join(HERE, "rewrite.mjs"), id, "--beginner", "--no-synth"], {
      cwd: ROOT,
      stdio: "inherit",
      timeout: 2_400_000,
      env: { ...process.env, COURSES_CLI: process.env.COURSES_CLI || "agy" },
    });
    const script = loadJson(join(SCRIPTS_DIR, `${id}.json`), {});
    const words = nonNarrWords(script);
    const est = estimateDurationSec(script);
    const line = `OK ${id} · ${words}w · ~${Math.floor(est / 60)}:${String(est % 60).padStart(2, "0")}`;
    console.log(line);
    appendFileSync(LOG, line + "\n");
    saveState({ done: [id], clearFailed: [id] });
    ok += 1;
  } catch (e) {
    const line = `FAIL ${id} · ${String(e.message || e).slice(0, 160)}`;
    console.error(line);
    appendFileSync(LOG, line + "\n");
    saveState({ failed: [id] });
    fail += 1;
  } finally {
    unlock(id);
  }
}

console.log(`\nBeginner rewrite finished · ${ok} OK · ${fail} failed · ${queue.length} queued this run`);
process.exit(fail ? 1 : 0);
