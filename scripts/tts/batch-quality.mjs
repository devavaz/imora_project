#!/usr/bin/env node
/**
 * Quality pass over the listening corpus (2026-09): rewrite every script with
 * `rewrite.mjs --quality` — same id/topic/difficulty/length, strict validator,
 * answers heard 2× on easy / 1× on medium+, spoken-English texture, Fish tones.
 *
 * Does NOT make audio and does NOT touch live episodes. Each rewritten drill is
 * flagged needsAudio in the admin sidecar; press Generate (Fish) in admin and
 * the new script + new audio go live together.
 *
 * Order = what students meet first: the drills at position 1 of every question
 * type's list, then position 2 of every type, … (same progression the app
 * shows: easy → hard, S1 → S4). Scripts that already pass --strict go last.
 *
 *   node scripts/tts/batch-quality.mjs --plan              # print the queue, do nothing
 *   node scripts/tts/batch-quality.mjs --workers=3         # run (resumable)
 *   node scripts/tts/batch-quality.mjs --limit=10 --cli=agy       # fallback author (Sonnet 4.6)
 *   node scripts/tts/batch-quality.mjs --only=s1-car-hire-enquiry
 *   node scripts/tts/batch-quality.mjs --retry-failed
 *   node scripts/tts/batch-quality.mjs --workers=3 --cli=gemini-api --as-suffix=v2
 *       # Gemini API author; each rewrite becomes a NEW drill <id>-v2, originals untouched
 *
 * State: .tmp/quality-pass/state.json · logs: .tmp/quality-pass/logs/<id>.log
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { spawn, execFileSync } from "node:child_process";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
const EPISODES_DIR = join(ROOT, "content/tts/episodes");
const WORK = join(ROOT, ".tmp", "quality-pass");
const LOGS = join(WORK, "logs");
const STATE = join(WORK, "state.json");
mkdirSync(LOGS, { recursive: true });

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) || "";
const has = (k) => process.argv.includes(`--${k}`);
const workers = Math.max(1, Number(arg("workers") || 1));
const limit = Number(arg("limit") || 0);
// Author: codex by default (65 s and first-try pass on an S3 pilot where Opus via
// agy timed out at 10 min). --cli=agy uses Sonnet 4.6 unless --model says otherwise.
const cli = (arg("cli") || process.env.COURSES_CLI || "codex").toLowerCase();
const model =
  arg("model") || process.env.REWRITE_MODEL ||
  (cli === "agy" ? "claude-sonnet-4-6" : cli === "gemini-api" ? "gemini-3.8-flash" : "");
const only = arg("only");
// --as-suffix=v2: write each rewrite as a new drill `<id>-v2` and leave the
// original file alone. Drills already rewritten (state.done) are skipped as usual.
const asSuffix = arg("as-suffix");
const VERSIONED = /-v\d+$/;

// Four scripts cut from one recording — rewriting one would desync the others.
const SHARED_AUDIO = /^s3-cognitive-psychology(-|$)/;

const loadState = () => { try { return JSON.parse(readFileSync(STATE, "utf8")); } catch { return { done: {}, failed: {} }; } };
const saveState = (s) => writeFileSync(STATE, JSON.stringify(s, null, 1) + "\n");

const STEP = { easy: 0, medium: 1, hard: 2 };
const sectionOf = (id) => Number(/^(?:polly-)?s([1-4])-/.exec(id)?.[1] || 5);

function strictPasses(id) {
  try { execFileSync("node", [join(HERE, "validate.mjs"), id, "--strict"], { cwd: ROOT, stdio: "pipe" }); return true; }
  catch { return false; }
}

function buildQueue() {
  const published = new Set(readdirSync(EPISODES_DIR).map((f) => f.replace(/\.json$/, "")));
  const byType = new Map();
  const unpublished = [];
  for (const f of readdirSync(SCRIPTS_DIR).filter((x) => x.endsWith(".json"))) {
    const id = f.replace(/\.json$/, "");
    if (SHARED_AUDIO.test(id) || VERSIONED.test(id)) continue;
    const s = JSON.parse(readFileSync(join(SCRIPTS_DIR, f), "utf8"));
    const row = { id, type: s.drill?.group?.type || "?", difficulty: s.difficulty || "easy", rev: s.rev ?? 1 };
    if (!published.has(id)) { unpublished.push(row); continue; }
    if (!byType.has(row.type)) byType.set(row.type, []);
    byType.get(row.type).push(row);
  }
  const rank = (a, b) =>
    (STEP[a.difficulty] ?? 1) - (STEP[b.difficulty] ?? 1) ||
    sectionOf(a.id) - sectionOf(b.id) || b.rev - a.rev || (a.id < b.id ? -1 : 1);
  for (const list of byType.values()) list.sort(rank);
  const queue = [];
  const lists = [...byType.values()];
  for (let pos = 0; lists.some((l) => pos < l.length); pos++) {
    for (const l of lists) if (pos < l.length) queue.push(l[pos]);
  }
  queue.push(...unpublished.sort(rank));
  // Already-clean scripts last: they still get the polish, after the ones that need it.
  const needs = [], clean = [];
  for (const r of queue) (strictPasses(r.id) ? clean : needs).push(r);
  return [...needs, ...clean.map((r) => ({ ...r, clean: true }))];
}

function runOne(id) {
  return new Promise((res) => {
    const log = join(LOGS, `${id}.log`);
    const child = spawn("node", [
      join(HERE, "rewrite.mjs"), id, "--quality",
      ...(model ? [`--model=${model}`] : []),
      ...(asSuffix ? [`--as=${id}-${asSuffix}`] : []),
    ], {
      cwd: ROOT,
      env: { ...process.env, COURSES_CLI: cli },
    });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("close", (code) => { writeFileSync(log, out); res({ ok: code === 0, capped: code === 3, tail: out.trim().split("\n").slice(-3).join(" | ") }); });
  });
}

let queue = only ? only.split(",").map((id) => ({ id })) : buildQueue();
if (has("plan")) {
  queue.forEach((r, i) => console.log(`${String(i + 1).padStart(3)}  ${r.id.padEnd(44)} ${r.type || ""} ${r.difficulty || ""}${r.clean ? " (already clean)" : ""}`));
  console.log(`\n${queue.length} scripts queued`);
  process.exit(0);
}

const state = loadState();
queue = queue.filter((r) => !state.done[r.id] && (has("retry-failed") || !state.failed[r.id] || only));
if (asSuffix) queue = queue.filter((r) => !existsSync(join(SCRIPTS_DIR, `${r.id}-${asSuffix}.json`)));
if (limit) queue = queue.slice(0, limit);
console.log(`▸ quality pass: ${queue.length} to go · ${workers} worker(s) · author ${cli}${model ? ` ${model}` : ""}`);

let next = 0, ok = 0, bad = 0, capped = false;
const t0 = Date.now();
async function worker() {
  while (next < queue.length && !capped) {
    const { id } = queue[next++];
    const t = Date.now();
    const r = await runOne(id);
    if (r.capped) {
      // Author hit its usage cap: leave this drill un-attempted and stop handing out work.
      capped = true;
      console.log(`■ usage limit — pausing (${id} not attempted). Resume later, or switch: --cli=agy\n    ${r.tail}`);
      break;
    }
    const s = loadState();
    if (r.ok) { s.done[id] = new Date().toISOString(); delete s.failed[id]; ok++; }
    else { s.failed[id] = { at: new Date().toISOString(), tail: r.tail }; bad++; }
    saveState(s);
    const mins = ((Date.now() - t0) / 60000).toFixed(0);
    console.log(`${r.ok ? "✓" : "✗"} ${id} (${Math.round((Date.now() - t) / 1000)}s) · ${ok} ok · ${bad} failed · ${next}/${queue.length} · ${mins} min${r.ok ? "" : `\n    ${r.tail}`}`);
  }
}
await Promise.all(Array.from({ length: workers }, worker));
console.log(`\n■ done: ${ok} rewritten, ${bad} failed (see ${LOGS})`);
