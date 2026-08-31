#!/usr/bin/env node
/**
 * Check that stored reading and listening text actually appears in the book.
 *
 * The type and answer checks confirm a question is *shaped* right; this one
 * asks whether its words came from the source at all. It scores token coverage
 * of each stored string against the OCR of the test it belongs to — a passage
 * that was paraphrased, truncated, or copied from the wrong test shows up as a
 * coverage hole no other check can see.
 *
 * OCR is imperfect, so absolute coverage is never 1.0. What matters is the
 * outlier: on a clean import the reading passages sit together in a narrow
 * band, and anything well below that band is worth opening the PDF for.
 *
 *   node scripts/cambridge/verify-content.mjs --book=cambridge-13 [--json]
 *   node scripts/cambridge/verify-content.mjs --books=10-19 --threshold=0.75
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { coverage } from "./lib/ocr/text.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");

function arg(k, d) {
  const hit = process.argv.find((a) => a.startsWith(`--${k}=`));
  if (hit) return hit.slice(k.length + 3);
  if (process.argv.includes(`--${k}`)) return true;
  return d;
}

const threshold = Number(arg("threshold", "0.75"));
const jsonOut = arg("json", false) === true;
const minChars = Number(arg("min-chars", "150"));

const spec = String(arg("books", arg("book", "") || ""));
const books = spec.includes("-") && /^\d+-\d+$/.test(spec)
  ? (() => { const [a, b] = spec.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); })()
  : spec.replace(/\D+/g, " ").trim().split(/\s+/).filter(Boolean).map(Number);

if (!books.length) { console.error("Need --book=cambridge-N or --books=10-19"); process.exit(2); }

/** Split a book's OCR into its four tests, plus the tail (audioscripts, keys). */
function segments(text) {
  const starts = [];
  const re = /(?:SECTION|PART)\s*1\s*[\s\S]{0,40}?Questions?\s+1\s*[-–—]\s*10/gi;
  let m;
  while ((m = re.exec(text))) starts.push(m.index);
  const picked = starts.slice(0, 4);
  if (picked.length < 4) return null;
  const tests = picked.map((s, i) => text.slice(s, picked[i + 1] ?? text.length));
  return { tests, whole: text };
}

const findings = [];
const stats = [];

for (const n of books) {
  const idxFile = join(homedir(), "ocr-work", `cidx-${n}`, "all.txt");
  const alt = join(homedir(), "ocr-work", `c${n}-retry`, "all.txt");
  const src = existsSync(idxFile) ? idxFile : existsSync(alt) ? alt : null;
  if (!src) { console.log(`cambridge-${n}: no source index`); continue; }
  const seg = segments(readFileSync(src, "utf8"));
  if (!seg) { console.log(`cambridge-${n}: could not segment`); continue; }

  for (let t = 1; t <= 4; t++) {
    const file = join(ROOT, "src/data/cambridge/books", `cambridge-${n}`, `test-${t}.json`);
    if (!existsSync(file)) continue;
    const d = JSON.parse(readFileSync(file, "utf8"));
    const hay = seg.tests[t - 1];

    const check = (kind, path, text, against) => {
      if (!text || text.length < minChars) return;
      const c = coverage(text, against);
      stats.push({ book: n, test: t, kind, path, coverage: c, chars: text.length });
      if (c < threshold) findings.push({ book: n, test: t, kind, path, coverage: c, chars: text.length, sample: text.replace(/\s+/g, " ").slice(0, 110) });
    };

    (d.reading || []).forEach((p, i) => {
      const body = (p.paragraphs || []).map((x) => x.text).join("\n");
      check("passage", `reading[${i}]`, body, hay);
      (p.groups || []).forEach((g, gi) => {
        const stems = (g.items || []).map((x) => x.prompt || "").join("\n");
        check("stems", `reading[${i}].groups[${gi}]`, stems, hay);
      });
    });

    (d.listening || []).forEach((s, i) => {
      // Transcripts live in the audioscripts section at the back, not inside
      // the test's own pages, so they are matched against the whole book.
      check("transcript", `listening[${i}].transcript`, s.transcript || "", seg.whole);
      (s.groups || []).forEach((g, gi) => {
        const stems = (g.items || []).map((x) => x.prompt || "").join("\n");
        check("stems", `listening[${i}].groups[${gi}]`, stems, hay);
      });
    });
  }
}

const byKind = {};
for (const s of stats) (byKind[s.kind] ??= []).push(s.coverage);
const summarise = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return { n: s.length, p10: s[Math.floor(s.length * 0.1)], median: s[s.length >> 1] };
};

if (jsonOut) process.stdout.write(JSON.stringify({ stats, findings }, null, 2));
else {
  console.log("coverage of stored text in the source OCR");
  for (const [k, xs] of Object.entries(byKind)) {
    const s = summarise(xs);
    console.log(`  ${k.padEnd(11)} n=${String(s.n).padStart(4)}  median=${s.median.toFixed(3)}  10th pct=${s.p10.toFixed(3)}`);
  }
  console.log(`\nbelow ${threshold}: ${findings.length}`);
  findings.sort((a, b) => a.coverage - b.coverage);
  for (const f of findings.slice(0, 30)) {
    console.log(`  ${f.coverage.toFixed(2)}  c${f.book}/t${f.test} ${f.kind.padEnd(10)} ${f.path} (${f.chars}c)`);
    console.log(`        ${f.sample}`);
  }
  if (findings.length > 30) console.log(`  … ${findings.length - 30} more`);
}
