#!/usr/bin/env node
/**
 * Prep structure work for every test — **agent-native, no Gemini**.
 *
 * Never calls Gemini CLI or external LLM APIs. Optionally runs deterministic
 * `patch-reading` for passage bodies, writes per-test agent briefs, and
 * reports production gate status for the agent to finish groups/stems.
 *
 *   node scripts/cambridge/structure-all.mjs \
 *     --book=gold-exam-essentials-1 \
 *     --ocr-dir=~/ocr-work/ee-build \
 *     --tests=1-6 \
 *     [--section=reading] \
 *     [--patch-reading] \
 *     [--only-incomplete]
 *
 * Exit: 0 if all tests pass reading production gate; 2 if agent work remains.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateTest, formatReport } from "./lib/validate.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");

function arg(k, d) {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
}

function expand(p) {
  if (!p) return p;
  if (p.startsWith("~/")) return join(homedir(), p.slice(2));
  return resolve(p);
}

function parseTests(s) {
  if (!s) return null;
  if (/^\d+-\d+$/.test(s)) {
    const [a, b] = s.split("-").map(Number);
    const out = [];
    for (let i = a; i <= b; i++) out.push(i);
    return out;
  }
  return s.split(",").map((x) => Number(x.trim())).filter(Boolean);
}

function resolveOcrMap(bookId, tests, ocrMapArg, ocrDirArg) {
  const map = new Map();
  if (ocrMapArg) {
    for (const part of ocrMapArg.split(",")) {
      const idx = part.indexOf(":");
      if (idx === -1) continue;
      const n = Number(part.slice(0, idx));
      const p = expand(part.slice(idx + 1));
      if (n && p) map.set(n, p);
    }
  }
  const dir = expand(ocrDirArg);
  if (dir && existsSync(dir)) {
    for (const n of tests) {
      if (map.has(n)) continue;
      const candidates = [
        join(dir, `test-${n}.txt`),
        join(dir, `t${n}-structure.txt`),
        join(dir, `t${n}-read.txt`),
        join(dir, `t${n}.txt`),
        join(dir, `ee-t${n}-read`, "all.txt"),
        join(homedir(), "ocr-work", `ee-t${n}-read`, "all.txt"),
        join(homedir(), "ocr-work", `${bookId}-t${n}`, "all.txt"),
        join(homedir(), "ocr-work", `t${n}-read`, "all.txt"),
      ];
      const hit = candidates.find((c) => existsSync(c));
      if (hit) map.set(n, hit);
    }
  }
  return map;
}

const PASSAGE_ERR = new Set([
  "passage_placeholder",
  "thin_passage",
  "paragraphs",
  "paragraphs_empty",
  "title_generic",
  "passage_ocr_garbage",
  "passage_guide_contamination",
]);

if (process.argv.includes("--gemini") || process.argv.includes("--use-gemini")) {
  console.error(`
✗ --gemini is disabled. structure-all is agent-native (no Gemini CLI / no API keys).
  Use the coding agent’s own token to structure OCR → JSON.
  See .grok/skills/cambridge-import/SKILL.md
`);
  process.exit(1);
}

const bookId = arg("book");
const section = arg("section", "reading");
const onlyIncomplete = process.argv.includes("--only-incomplete");
const doPatch = process.argv.includes("--patch-reading");
const ocrMapArg = arg("ocr-map");
const ocrDirArg = arg("ocr-dir");

if (!bookId) {
  console.error(`Usage:
  node scripts/cambridge/structure-all.mjs --book=BOOK \\
    --ocr-dir=~/ocr-work/… [--tests=1-6] [--section=reading] \\
    [--patch-reading] [--only-incomplete]

Agent-native: preps briefs + optional deterministic patch-reading.
No Gemini / no API keys.
`);
  process.exit(1);
}

const bookDir = join(ROOT, "src/data/cambridge/books", bookId);
if (!existsSync(bookDir)) {
  console.error("Missing book dir", bookDir);
  process.exit(1);
}

let tests = parseTests(arg("tests"));
if (!tests) {
  tests = readdirSync(bookDir)
    .map((f) => {
      const m = f.match(/^test-(\d+)\.json$/);
      return m ? Number(m[1]) : null;
    })
    .filter(Boolean)
    .sort((a, b) => a - b);
}

if (onlyIncomplete) {
  tests = tests.filter((n) => {
    const fp = join(bookDir, `test-${n}.json`);
    if (!existsSync(fp)) return true;
    const data = JSON.parse(readFileSync(fp, "utf8"));
    const result = validateTest(data, { strictAnswers: false });
    return result.issues.some((i) => i.severity === "error" && PASSAGE_ERR.has(i.code));
  });
  console.log(`Only incomplete tests: ${tests.join(", ") || "(none)"}`);
  if (!tests.length) {
    console.log("✓ All tests already have production-ready reading passages.");
    process.exit(0);
  }
}

const ocrMap = resolveOcrMap(bookId, tests, ocrMapArg, ocrDirArg);
const missingOcr = tests.filter((n) => !ocrMap.has(n));
if (missingOcr.length) {
  console.error(
    `No OCR/text for test(s): ${missingOcr.join(", ")}. Pass --ocr-map or --ocr-dir.`,
  );
  process.exit(1);
}

const prepScript = join(ROOT, "scripts/cambridge/structure-from-ocr.mjs");
const patchScript = join(ROOT, "scripts/cambridge/patch-reading-from-ocr.mjs");
const briefRoot = join(homedir(), "ocr-work", "agent-structure", bookId);
mkdirSync(briefRoot, { recursive: true });

console.log(`
═══ structure-all (agent-native) ═══
Book: ${bookId}
Tests: ${tests.join(", ")}
Section: ${section}
LLM: THIS CODING AGENT (own token) — not Gemini
`);

for (const n of tests) {
  const ocr = ocrMap.get(n);
  console.log(`\n── test-${n} ← ${ocr}`);

  if (doPatch && (section === "reading" || section === "both")) {
    const r = spawnSync(
      process.execPath,
      [patchScript, `--book=${bookId}`, `--test=${n}`, `--ocr=${ocr}`],
      { cwd: ROOT, stdio: "inherit" },
    );
    if (r.status !== 0) console.warn(`  patch-reading exited ${r.status}`);
  }

  const prep = spawnSync(
    process.execPath,
    [
      prepScript,
      `--book=${bookId}`,
      `--test=${n}`,
      `--ocr=${ocr}`,
      `--section=${section}`,
    ],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (prep.stdout) process.stdout.write(prep.stdout);
  if (prep.status !== 0) {
    console.error(prep.stderr || `prep failed for test-${n}`);
  }
}

// Production gate summary
console.log("\n═══ Book production gate ═══");
let bookFailed = 0;
const todo = [];
for (const n of tests) {
  const fp = join(bookDir, `test-${n}.json`);
  const data = JSON.parse(readFileSync(fp, "utf8"));
  const result = validateTest(data, { strictAnswers: false });
  const passageErrors = result.issues.filter(
    (i) => i.severity === "error" && PASSAGE_ERR.has(i.code),
  );
  const stubErrors = result.issues.filter(
    (i) => i.severity === "error" && i.code === "stub_prompt",
  );
  if (passageErrors.length || stubErrors.length) {
    bookFailed++;
    todo.push(n);
    console.log(
      `✗ test-${n}: ${passageErrors.length} passage + ${stubErrors.length} stub error(s)`,
    );
    for (const e of [...passageErrors, ...stubErrors].slice(0, 6)) {
      console.log(`    ${e.code}: ${e.message}`);
    }
  } else {
    const chars = (data.reading || []).map((p) =>
      (p.paragraphs || []).reduce((s, x) => s + (x.text || "").length, 0),
    );
    console.log(`✓ test-${n}: passages ok (${chars.join(" / ")} chars)`);
    if (!result.ok) {
      console.log(formatReport(fp.replace(ROOT + "/", ""), result).split("\n").slice(0, 8).join("\n"));
    }
  }
}

const manifest = {
  bookId,
  tests,
  section,
  ocrMap: Object.fromEntries(ocrMap),
  briefDir: briefRoot,
  remaining: todo,
  mode: "agent-native",
  llm: "coding-agent-session-token-only",
  banned: ["gemini-cli", "GEMINI_API_KEY", "GOOGLE_API_KEY"],
  at: new Date().toISOString(),
};
writeFileSync(join(briefRoot, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

console.log(`
═══ Agent next steps (own token) ═══
Briefs: ${briefRoot}/
Manifest: ${briefRoot}/manifest.json

For each incomplete test, the coding agent should:
  1. Read OCR path from manifest
  2. Structure reading/listening into src/data/cambridge/books/${bookId}/test-N.json
  3. npm run cambridge:normalize -- --book=${bookId} --write
  4. npm run cambridge:validate -- --book=${bookId}

Do NOT run gemini CLI. Do NOT set GEMINI_API_KEY.
`);

if (bookFailed) {
  console.error(`✗ ${bookFailed} test(s) still need agent structure work.`);
  process.exit(2);
}
console.log("✓ All requested tests pass reading production gate.");
process.exit(0);
