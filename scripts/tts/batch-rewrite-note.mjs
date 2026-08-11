#!/usr/bin/env node
/**
 * Batch-rewrite all note_completion drills that are still too short.
 * Runs strictly one at a time (CPU-bound synth).
 *
 *   node scripts/tts/batch-rewrite-note.mjs
 *   node scripts/tts/batch-rewrite-note.mjs --from=s1-squash-court-booking
 */
import { readFileSync, existsSync, appendFileSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { execFileSync } from "node:child_process";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
const LOG = join(ROOT, "scripts/tts/batch-rewrite-note.log");

const arg = (k) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.split("=")[1] : "";
};
const fromId = arg("from");

function resolveScriptId(rawId) {
  const candidates = [
    rawId,
    rawId.replace(/-kokoro$/, ""),
    rawId.replace(/^polly-/, "s1-"),
    rawId.replace(/^tts-/, ""),
  ];
  for (const c of [...new Set(candidates)]) {
    if (existsSync(join(SCRIPTS_DIR, `${c}.json`))) return c;
  }
  return rawId;
}

function needsRewrite(ep) {
  const q = ep.drill.group.range[1] - ep.drill.group.range[0] + 1;
  const dur = ep.durationSec || 0;
  const secPerQ = dur / q;
  return dur < 270 || q < 8 || secPerQ < 27;
}

const eps = JSON.parse(readFileSync(join(ROOT, "src/data/tts/episodes.json"), "utf8"));
let queue = eps
  .filter((e) => e.drill?.group?.type === "note_completion" && needsRewrite(e))
  .sort((a, b) => (a.durationSec || 0) - (b.durationSec || 0));

// Dedupe by script id (legacy -kokoro rows share one script)
const seen = new Set();
queue = queue.filter((e) => {
  const sid = resolveScriptId(e.id);
  if (seen.has(sid)) return false;
  seen.add(sid);
  return true;
});

if (fromId) {
  const idx = queue.findIndex((e) => resolveScriptId(e.id) === resolveScriptId(fromId));
  if (idx >= 0) queue = queue.slice(idx);
}

console.log(`Batch: ${queue.length} note_completion drill(s) to rewrite`);
appendFileSync(LOG, `\n=== batch start ${new Date().toISOString()} (${queue.length} drills) ===\n`);

let ok = 0;
let fail = 0;
for (let i = 0; i < queue.length; i++) {
  const ep = queue[i];
  const sid = resolveScriptId(ep.id);
  const label = `[${i + 1}/${queue.length}] ${sid}`;
  console.log(`\n${"─".repeat(60)}\n${label}`);
  try {
    execFileSync("node", [join(HERE, "rewrite.mjs"), sid], {
      cwd: ROOT,
      stdio: "inherit",
      timeout: 1_200_000,
    });
    const updated = JSON.parse(readFileSync(join(ROOT, "src/data/tts/episodes.json"), "utf8"));
    const row = updated.find((e) => e.id === sid || resolveScriptId(e.id) === sid);
    const q = row ? row.drill.group.range[1] - row.drill.group.range[0] + 1 : "?";
    const line = `OK ${sid} · ${row?.durationSec || "?"}s · ${q}Q`;
    console.log(line);
    appendFileSync(LOG, line + "\n");
    ok++;
  } catch (e) {
    const line = `FAIL ${sid} · ${e.message?.slice(0, 120) || "error"}`;
    console.error(line);
    appendFileSync(LOG, line + "\n");
    fail++;
  }
}

const summary = `\n=== done: ${ok} ok, ${fail} failed ===\n`;
console.log(summary);
appendFileSync(LOG, summary);
