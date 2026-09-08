#!/usr/bin/env node
/**
 * Rewrite every short listening script to 5–6 minutes via agy.
 * Does NOT synthesize audio. Purges old local/studio MP3s so admin
 * shows Generate on each row.
 *
 *   node scripts/tts/batch-rewrite-length.mjs
 *   node scripts/tts/batch-rewrite-length.mjs --from=s2-community-art-centre
 *   node scripts/tts/batch-rewrite-length.mjs --only=s1-adult-ballet-enrolment
 *   node scripts/tts/batch-rewrite-length.mjs --limit=5
 *   node scripts/tts/batch-rewrite-length.mjs --failed-only --stride=2 --offset=0
 *   node scripts/tts/batch-rewrite-length.mjs --failed-only --stride=2 --offset=1
 *
 * Several workers can run at once if they use --failed-only / --before / locks.
 * Do not start a second full A→Z queue while the original batch is still on S4.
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
import { needsLengthRewrite, nonNarrWords, estimateDurationSec } from "./script-length.mjs";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
const LOG = join(HERE, "batch-rewrite-length.log");
const STATE = join(HERE, "batch-rewrite-length.state.json");
const LOCK_DIR = join(ROOT, ".tmp", "tts-rewrite-locks");

const arg = (k) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.split("=")[1] : "";
};
const fromId = arg("from");
const onlyId = arg("only");
const beforeId = arg("before");
const limit = Number(arg("limit") || 0) || 0;
const stride = Math.max(1, Number(arg("stride") || 1) || 1);
const offset = Math.max(0, Number(arg("offset") || 0) || 0);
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
  if (beforeId && id >= beforeId) continue;
  if (done.has(id) && !failedOnly) continue;
  if (done.has(id) && failedOnly) continue;
  const script = loadJson(join(SCRIPTS_DIR, `${id}.json`), null);
  if (!script) continue;
  const ep = epById.get(id);
  if (!needsLengthRewrite(script, ep)) {
    if (!state.skipped?.includes(id)) {
      saveState({ skipped: [id] });
    }
    continue;
  }
  queue.push(id);
}

if (fromId) {
  const idx = queue.indexOf(fromId);
  if (idx >= 0) queue = queue.slice(idx);
}
queue = queue.filter((_, i) => i % stride === offset);
if (limit > 0) queue = queue.slice(0, limit);

const header = `\n=== length rewrite ${new Date().toISOString()} · ${queue.length} queued · done=${done.size} · failed=${failedPrev.size} · stride=${stride}/${offset}${failedOnly ? " · failed-only" : ""}${beforeId ? ` · before ${beforeId}` : ""} ===\n`;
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
    execFileSync("node", [join(HERE, "rewrite.mjs"), id, "--no-synth"], {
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

const summary = `\n=== done: ${ok} rewritten, ${fail} failed, ${queue.length} attempted ===\n`;
console.log(summary);
appendFileSync(LOG, summary);
if (fail) process.exit(1);
