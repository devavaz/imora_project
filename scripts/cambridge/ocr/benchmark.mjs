#!/usr/bin/env node
/**
 * Measure an extraction against known-good text.
 *
 * Claims about OCR accuracy are cheap; this is how they get checked. Point it
 * at a truth `all.txt` and a candidate `all.txt` and it reports two numbers per
 * page, because they fail independently:
 *
 *   wordF1   — did the engine read the right words (order-insensitive)
 *   sequence — did it put them in the right order (token edit distance)
 *
 * A pipeline that crops columns at width/2 can score well on wordF1 and badly
 * on sequence: every word is present, interleaved into nonsense. That is the
 * failure the sequence metric exists to expose.
 *
 *   node scripts/cambridge/ocr/benchmark.mjs --truth=~/ocr-work/truth/all.txt \
 *     --candidate=~/ocr-work/new-scan/all.txt [--json]
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { agreement, tokens } from "../lib/ocr/text.mjs";

function arg(k, d) {
  const hit = process.argv.find((a) => a.startsWith(`--${k}=`));
  if (hit) return hit.slice(k.length + 3);
  if (process.argv.includes(`--${k}`)) return true;
  return d;
}

const expand = (p) => (p?.startsWith("~/") ? join(homedir(), p.slice(2)) : p && resolve(p));

export function splitPages(text) {
  const parts = text.split(/^=====\s*PAGE\s+(\S+)\s*=====$/m);
  const pages = [];
  for (let i = 1; i < parts.length; i += 2) {
    pages.push({ page: parts[i], text: (parts[i + 1] || "").replace(/---COL---/g, "\n") });
  }
  return pages;
}

/** Levenshtein over token sequences, with the usual two-row optimisation. */
export function tokenDistance(a, b) {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Uint32Array(b.length + 1);
  let curr = new Uint32Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

export function scorePage(truth, candidate) {
  const t = tokens(truth);
  const c = tokens(candidate);
  const { f1, precision, recall } = agreement(candidate, truth);
  const sequence = t.length ? Math.max(0, 1 - tokenDistance(t, c) / t.length) : c.length ? 0 : 1;
  return { wordF1: f1, precision, recall, sequence, truthTokens: t.length, candTokens: c.length };
}

function load(p) {
  const text = readFileSync(p, "utf8");
  return text.includes("===== PAGE") ? splitPages(text) : [{ page: "1", text }];
}

function main() {
  const truthPath = expand(arg("truth"));
  const candPath = expand(arg("candidate"));
  if (!truthPath || !candPath) {
    console.error("Need --truth=<all.txt> --candidate=<all.txt> [--json]");
    process.exit(2);
  }

  const truth = load(truthPath);
  const cand = load(candPath);
  const n = Math.min(truth.length, cand.length);
  const rows = [];
  for (let i = 0; i < n; i++) rows.push({ index: i + 1, ...scorePage(truth[i].text, cand[i].text) });

  const totals = rows.reduce(
    (acc, r) => {
      acc.wordF1 += r.wordF1 * r.truthTokens;
      acc.sequence += r.sequence * r.truthTokens;
      acc.tokens += r.truthTokens;
      return acc;
    },
    { wordF1: 0, sequence: 0, tokens: 0 },
  );
  const summary = {
    pages: n,
    truthPages: truth.length,
    candidatePages: cand.length,
    wordF1: totals.tokens ? totals.wordF1 / totals.tokens : 0,
    sequence: totals.tokens ? totals.sequence / totals.tokens : 0,
    tokens: totals.tokens,
  };

  if (arg("json")) {
    process.stdout.write(JSON.stringify({ summary, pages: rows }, null, 2));
  } else {
    const pct = (x) => (x * 100).toFixed(1).padStart(5) + "%";
    console.log(`page   wordF1  sequence   truth/cand tokens`);
    for (const r of rows) {
      console.log(`  ${String(r.index).padStart(3)} ${pct(r.wordF1)} ${pct(r.sequence)}   ${r.truthTokens}/${r.candTokens}`);
    }
    console.log(`─────────────────────────────────────────────`);
    console.log(`  ALL ${pct(summary.wordF1)} ${pct(summary.sequence)}   ${summary.tokens} tokens over ${n} pages`);
  }
}

// Importable for tests; only runs the CLI when invoked directly.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
