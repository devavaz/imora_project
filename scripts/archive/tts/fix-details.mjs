#!/usr/bin/env node
/**
 * Detail fixes for listening scripts — NOT a rewrite (owner, 2026-09-26:
 * "do not rewrite it but fix some detail issues like repeating answers 3 times
 * … just changing json inside").
 *
 * For each script that fails one of the FIXABLE strict checks below, the author
 * (codex by default) gets the script and its exact findings and returns the
 * `turns` array with the smallest edits that clear them. Everything else in the
 * file — questions, answers, context, voices, id, rev — is kept byte-for-byte;
 * only `turns` is replaced, and only when:
 *   - every fixable finding is gone, and
 *   - no strict ERROR appears that the script did not already have, and
 *   - the spoken length moved by at most ±12%.
 * Otherwise the file is put back exactly as it was.
 *
 * Live audio/episodes are not touched: the admin shows the drill as "new script ·
 * old version live" until Generate re-records it.
 *
 *   node scripts/tts/fix-details.mjs --plan                 # list what would be fixed
 *   node scripts/tts/fix-details.mjs --workers=3            # run (resumable)
 *   node scripts/tts/fix-details.mjs --only=s1-car-hire     # one or more ids, comma-separated
 *   node scripts/tts/fix-details.mjs --retry-failed
 *   node scripts/tts/fix-details.mjs --one=<id>             # internal: fix one script
 *
 * State: .tmp/detail-fix/state.json · logs: .tmp/detail-fix/logs/<id>.log
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { runCoursesCli, coursesCliName } from "../courses/cli.mjs";
import { nonNarrWords } from "./script-length.mjs";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
const WORK = join(ROOT, ".tmp", "detail-fix");
const LOGS = join(WORK, "logs");
const STATE = join(WORK, "state.json");
mkdirSync(LOGS, { recursive: true });

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) || "";
const has = (k) => process.argv.includes(`--${k}`);
// --model=<id> picks the author's model (agy: `agy models`); agy defaults to Sonnet 4.6,
// the model the quality pass used there.
const cliName = (process.env.COURSES_CLI || "agy").toLowerCase();
const model = arg("model") || process.env.FIX_MODEL || (cliName === "agy" ? "claude-sonnet-4-6" : "");

/** Strict findings a turns-only edit can clear. Length, layout and answer-key findings are out of scope. */
const FIXABLE = [
  { key: "repeat", re: /is spoken \d+x — at most/ },
  { key: "repeat-avg", re: /answers are repeated [\d.]+x on average/ },
  { key: "contractions", re: /contractions per 1000 words|uncontracted forms/ },
  { key: "hedging", re: /no hedging anywhere/ },
  { key: "short-replies", re: /turns are short replies/ },
  { key: "enthusiasm", re: /perfect\/wonderful\/excellent/ },
  { key: "admin-narration", re: /admin narration/ },
];
const isFixable = (e) => FIXABLE.some((f) => f.re.test(e));

// Scripts cut from one shared recording — editing one would desync the others.
const SHARED_AUDIO = /^s3-cognitive-psychology(-|$)/;
const VERSIONED = /-v\d+$/;

function strictErrors(id) {
  try {
    execFileSync("node", [join(HERE, "validate.mjs"), id, "--strict"], { cwd: ROOT, encoding: "utf8", stdio: "pipe" });
    return [];
  } catch (e) {
    return `${e.stdout || ""}${e.stderr || ""}`
      .split("\n")
      .filter((l) => l.includes("ERROR:"))
      .map((l) => l.replace(/^.*ERROR:\s*/, "").trim());
  }
}

/** A finding's identity without the numbers, so "spoken 5x" and "spoken 4x" count as the same problem. */
const shape = (e) => e.replace(/\d+(\.\d+)?/g, "N");

/** Drills saved by hand in the admin Drills page — codex leaves them alone. */
const MANUAL = join(WORK, "manual.json");
const isManual = (id) => {
  try {
    return Boolean(JSON.parse(readFileSync(MANUAL, "utf8"))[id]);
  } catch {
    return false;
  }
};

// ─────────────────────────────────────────────────────────────── one script
function fixOne(id) {
  const path = join(SCRIPTS_DIR, `${id}.json`);
  if (isManual(id)) {
    console.log(`▸ ${id}: edited by hand in admin — skipped`);
    return 4;
  }
  const originalText = readFileSync(path, "utf8");
  // Every write checks the file is still what this run last left there, so a
  // hand edit made mid-run (admin Drills page) is never overwritten.
  let lastWritten = originalText;
  const safeWrite = (text) => {
    if (readFileSync(path, "utf8") !== lastWritten || isManual(id)) {
      throw Object.assign(new Error(`${id} was edited by hand during the fix — leaving it as it is`), { handEdited: true });
    }
    writeFileSync(path, text);
    lastWritten = text;
  };
  try {
    return fixOneInner(id, path, originalText, safeWrite);
  } catch (e) {
    if (e?.handEdited) {
      console.log(`▸ ${e.message}`);
      return 4;
    }
    throw e;
  }
}

function fixOneInner(id, path, originalText, safeWrite) {
  const original = JSON.parse(originalText);
  const before = strictErrors(id);
  const todo = before.filter(isFixable);
  if (!todo.length) {
    console.log(`▸ ${id}: nothing fixable`);
    return 0;
  }
  const beforeShapes = new Set(before.map(shape));
  const words0 = nonNarrWords(original);
  // Back-to-back turns by one speaker ("Caller: Right." then "Caller: That suits me…")
  // render as a stutter. Count them so an edit can never add any.
  const doubled = (t) =>
    t.filter((x, i) => i > 0 && x.speaker !== "Narrator" && x.speaker === t[i - 1].speaker).length;
  const narration = (t) => JSON.stringify(t.filter((x) => x.speaker === "Narrator").map((x) => x.text));
  console.log(`▸ ${id}: ${todo.length} finding(s) to fix via ${coursesCliName()} · ${words0} words`);

  let fixNote = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const prompt = [
      "You are editing ONE IELTS Listening practice script. This is a light copy-edit, NOT a rewrite.",
      "",
      "Fix ONLY these validator findings:",
      ...todo.map((e) => `- ${e}`),
      fixNote ? `\nYour previous attempt still had problems:\n${fixNote}` : "",
      "",
      "Rules:",
      "- Change as few turns as possible. Leave every turn you do not need to touch exactly as it is.",
      "- Over-repeated answers: remove extra echoes / confirmations of the answer word; keep the one clear mention (easy drills: the mention plus at most one short echo). The answer must still be heard, in the same order.",
      "- Contractions: turn formal forms into natural spoken ones (I am → I'm, that is → that's, do not → don't).",
      "- Hedging / short replies: add a few words (\"I think\", \"probably\", \"about\"), or a short reply turn (\"Right.\", \"Sure.\", \"Sorry?\") spoken by the OTHER person, reacting to what was just said. Never put two turns by the same speaker next to each other — if the same speaker would continue, put the short word at the start of their existing turn instead.",
      "- Enthusiasm: swap surplus perfect/wonderful/brilliant/fantastic for plain words (fine, great, OK, right).",
      "- Do NOT change Narrator turns, speaker names, sfx fields, the questions, answers, distractors, or the facts of the conversation.",
      `- Keep the length about the same (${words0} spoken words now; stay within ±10%).`,
      "",
      "Return ONLY a JSON object: {\"turns\": [ ...the complete turns array, every turn, with your edits... ]}. No prose, no markdown.",
      "",
      "Questions and answers (read-only, for reference):",
      JSON.stringify(original.drill, null, 1),
      "",
      "Current turns:",
      JSON.stringify(original.turns, null, 1),
    ].join("\n");

    let turns;
    try {
      const raw = runCoursesCli(prompt, { timeoutMs: 600_000, ...(model ? { model } : {}) });
      const cleaned = raw.trim().replace(/^```(json)?/i, "").replace(/```$/i, "").trim();
      const obj = JSON.parse(cleaned.slice(cleaned.indexOf("{"), cleaned.lastIndexOf("}") + 1));
      turns = Array.isArray(obj) ? obj : obj.turns;
      if (!Array.isArray(turns) || !turns.length) throw new Error("no turns array in reply");
      if (turns.some((t) => typeof t?.speaker !== "string" || typeof t?.text !== "string")) {
        throw new Error("a turn is missing speaker/text");
      }
    } catch (e) {
      const msg = String(e.message || e);
      console.error(`  attempt ${attempt}: author failed — ${msg.slice(0, 300)}`);
      if (/usage limit|rate limit|quota|try again at/i.test(msg)) {
        safeWrite(originalText);
        return 3;
      }
      continue;
    }

    // Only `turns` changes; the rest of the file stays as it was.
    const next = { ...original, turns };
    safeWrite(JSON.stringify(next, null, 2) + "\n");

    const after = strictErrors(id);
    const leftover = after.filter(isFixable);
    const introduced = after.filter((e) => !beforeShapes.has(shape(e)));
    const words1 = nonNarrWords(next);
    const drift = Math.abs(words1 - words0) / Math.max(1, words0);
    const narratorKept = narration(turns) === narration(original.turns);
    const doubledNow = doubled(turns) - doubled(original.turns);
    const problems = [
      ...leftover.map((e) => `- still: ${e}`),
      ...introduced.map((e) => `- new: ${e}`),
      ...(drift > 0.12 ? [`- length moved ${Math.round(drift * 100)}% (${words0} → ${words1} words) — keep within ±10%`] : []),
      ...(doubledNow > 0 ? [`- ${doubledNow} place(s) where one speaker now has two turns in a row — merge them, or give the short reply to the other speaker`] : []),
      ...(narratorKept ? [] : ["- a Narrator turn changed — leave every Narrator turn exactly as it was"]),
    ];
    if (!problems.length) {
      console.log(`  attempt ${attempt}: ✓ ${todo.length} finding(s) cleared · ${words0} → ${words1} words`);
      return 0;
    }
    console.log(`  attempt ${attempt}: ✗\n${problems.map((p) => `      ${p}`).join("\n")}`);
    safeWrite(originalText);
    fixNote = problems.join("\n");
  }
  safeWrite(originalText);
  console.error(`✗ ${id}: not fixed after 3 attempts (file restored)`);
  return 1;
}

if (arg("one")) {
  // agy runs with --dangerously-skip-permissions in the current directory; from
  // the repo it found the script file and edited it itself, unvalidated. An empty
  // directory leaves it nothing to touch — everything it needs is in the prompt.
  process.chdir(mkdtempSync(join(tmpdir(), "fix-details-")));
  process.exit(fixOne(arg("one")));
}

// ──────────────────────────────────────────────────────────────────── batch
const loadState = () => { try { return JSON.parse(readFileSync(STATE, "utf8")); } catch { return { done: {}, failed: {} }; } };
const saveState = (s) => writeFileSync(STATE, JSON.stringify(s, null, 1) + "\n");

function buildQueue() {
  const ids = arg("only")
    ? arg("only").split(",")
    : readdirSync(SCRIPTS_DIR).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""))
        .filter((id) => !SHARED_AUDIO.test(id) && !VERSIONED.test(id));
  const out = [];
  for (const id of ids) {
    const todo = strictErrors(id).filter(isFixable);
    if (todo.length) out.push({ id, todo });
  }
  return out;
}

let queue = buildQueue();
if (has("plan")) {
  const tally = {};
  for (const r of queue) for (const e of r.todo) {
    const k = FIXABLE.find((f) => f.re.test(e)).key;
    tally[k] = (tally[k] || 0) + 1;
  }
  queue.forEach((r) => console.log(`${r.id.padEnd(46)} ${r.todo.length} finding(s)`));
  console.log(`\n${queue.length} scripts to fix ·`, tally);
  process.exit(0);
}

// The admin Drills page reads this to show which drills are still waiting.
if (!arg("only")) {
  writeFileSync(join(WORK, "queue.json"), JSON.stringify({ builtAt: new Date().toISOString(), ids: queue.map((r) => r.id) }, null, 1) + "\n");
}

const state = loadState();
queue = queue.filter((r) => !state.done[r.id] && (has("retry-failed") || !state.failed[r.id] || arg("only")));
const workers = Math.max(1, Number(arg("workers") || 1));
console.log(`▸ detail fix: ${queue.length} to go · ${workers} worker(s) · author ${coursesCliName()}${model ? ` ${model}` : ""}`);

function runOne(id) {
  return new Promise((res) => {
    const child = spawn("node", [join(HERE, "fix-details.mjs"), `--one=${id}`, ...(model ? [`--model=${model}`] : [])], { cwd: ROOT, env: process.env });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("close", (code) => {
      writeFileSync(join(LOGS, `${id}.log`), out);
      res({ ok: code === 0, capped: code === 3, tail: out.trim().split("\n").slice(-3).join(" | ") });
    });
  });
}

let next = 0, ok = 0, bad = 0, capped = false;
const t0 = Date.now();
async function worker() {
  while (next < queue.length && !capped) {
    const { id } = queue[next++];
    const t = Date.now();
    const r = await runOne(id);
    if (r.capped) {
      capped = true;
      console.log(`■ usage limit — pausing (${id} left as it was). Resume later.\n    ${r.tail}`);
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
console.log(`\n■ done: ${ok} fixed, ${bad} failed (see ${LOGS})`);
