/**
 * Run the per-drill reading validator over every published drill.
 *
 *   node scripts/drills/audit-corpus.mjs                  # every live drill
 *   node scripts/drills/audit-corpus.mjs --errors         # errors only
 *   node scripts/drills/audit-corpus.mjs --limit=50       # a slice, while iterating
 *   node scripts/drills/audit-corpus.mjs --json           # for a dashboard
 *
 * `validate-reading-drill` judges one drill and has always been the gate in
 * front of `cambridge:seed-reading`. Nothing ran it over the corpus, so it only
 * ever saw the drills someone remembered to check — and 209 questions across
 * 52 drills reached production storing their options in a shape that rendered
 * no options at all, each one an ERROR that validator would have printed. A
 * gate is not an audit. This is the audit.
 *
 * It spawns the validator per drill rather than importing it, because that
 * script is a top-level program over one drill and rewriting it into a library
 * to save process startup would risk the checks themselves. What it does avoid
 * is the network: the validator loads the whole corpus on every run to compare
 * a drill against its peers, so this snapshots that query once into
 * `DRILL_CORPUS_CACHE` and every child reads the file.
 *
 * Findings are grouped by message rather than by drill, because that is the
 * shape of the decision: forty drills failing one rule is one fix, and one
 * drill failing forty is a different conversation.
 */

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { neonReadingDrillDocs } from "../lib/drill-corpus.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const VALIDATOR = join(ROOT, "scripts/cambridge/validate-reading-drill.mjs");

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const errorsOnly = process.argv.includes("--errors");
const asJson = process.argv.includes("--json");
const limit = Number(arg("limit") ?? 0) || 0;
/** Kept modest: each child parses the whole corpus snapshot. */
const CONCURRENCY = Number(arg("concurrency") ?? 0) || 8;

const tmp = mkdtempSync(join(tmpdir(), "drill-audit-"));
const cache = join(tmp, "corpus.json");
process.env.DRILL_CORPUS_CACHE = cache;

// Warm the snapshot before any child starts, or eight of them race to write it.
const docs = await neonReadingDrillDocs();
const ids = docs.map((d) => d.id).slice(0, limit || docs.length);
if (!asJson) console.error(`auditing ${ids.length} live reading drill(s) …`);

/** One validator run → its ERROR and WARN lines. Exit code is advisory. */
function run(id) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [VALIDATOR, id, "--live"], {
      cwd: ROOT,
      env: { ...process.env, DRILL_CORPUS_CACHE: cache },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    child.stdout.on("data", (b) => { out += b; });
    child.stderr.on("data", (b) => { out += b; });
    child.on("close", (code) => {
      const errors = [];
      const warns = [];
      for (const line of out.split("\n")) {
        const e = /^\s*ERROR:\s*(.*)$/.exec(line);
        if (e) { errors.push(e[1].trim()); continue; }
        const w = /^\s*WARN:\s*(.*)$/.exec(line);
        if (w) warns.push(w[1].trim());
      }
      // A validator that dies prints neither, and silence must not read as clean.
      const crashed = code !== 0 && errors.length === 0;
      resolve({ id, errors, warns, crashed, out: crashed ? out.trim().slice(-400) : "" });
    });
  });
}

const results = [];
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(CONCURRENCY, ids.length) }, async () => {
    while (next < ids.length) {
      const i = next++;
      results.push(await run(ids[i]));
      if (!asJson && results.length % 100 === 0) console.error(`  … ${results.length}/${ids.length}`);
    }
  }),
);
rmSync(tmp, { recursive: true, force: true });

/**
 * Collapse a finding to its rule. Messages embed the drill's own numbers
 * ("answers[3]=…", "Q5 option B is an absolute"), and grouping on the raw text
 * gives one bucket per drill, which is no grouping at all.
 */
const rule = (msg) =>
  msg
    .replace(/answers\[\d+\]=\S+/g, "answers[N]=…")
    .replace(/\bitems\[\d+\]/g, "items[N]")
    .replace(/\bQ\d+\b/g, "QN")
    .replace(/"[^"]{0,80}"/g, '"…"')
    .replace(/\(\d+(?:\.\d+)?%[^)]*\)/g, "(…)")
    .replace(/\b\d+\b/g, "N")
    .trim();

const bucket = (pick) => {
  const map = new Map();
  for (const r of results) {
    for (const msg of new Set(pick(r).map(rule))) {
      if (!map.has(msg)) map.set(msg, []);
      map.get(msg).push(r.id);
    }
  }
  return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
};

const crashed = results.filter((r) => r.crashed);
const withErrors = results.filter((r) => r.errors.length);
const errorRules = bucket((r) => r.errors);
const warnRules = bucket((r) => r.warns);

if (asJson) {
  console.log(JSON.stringify({
    checked: results.length,
    drillsWithErrors: withErrors.length,
    crashed: crashed.map((r) => r.id),
    errors: errorRules.map(([rule, ids]) => ({ rule, drills: ids.length, ids })),
    warnings: warnRules.map(([rule, ids]) => ({ rule, drills: ids.length, ids })),
  }, null, 2));
} else {
  console.log(`\n${results.length} drill(s) checked — ${withErrors.length} with at least one ERROR\n`);
  console.log("## errors");
  if (!errorRules.length) console.log("  none");
  for (const [r, list] of errorRules) {
    console.log(`  ${String(list.length).padStart(4)} × ${r}`);
    console.log(`         e.g. ${list.slice(0, 3).join(", ")}${list.length > 3 ? ", …" : ""}`);
  }
  if (!errorsOnly) {
    console.log("\n## warnings");
    for (const [r, list] of warnRules) {
      console.log(`  ${String(list.length).padStart(4)} × ${r}`);
      console.log(`         e.g. ${list.slice(0, 3).join(", ")}${list.length > 3 ? ", …" : ""}`);
    }
  }
  if (crashed.length) {
    console.log(`\n## the validator could not finish on ${crashed.length} drill(s)`);
    for (const c of crashed.slice(0, 5)) console.log(`  ${c.id}\n    ${c.out.split("\n").slice(-3).join("\n    ")}`);
  }
}

process.exit(withErrors.length || crashed.length ? 1 : 0);
