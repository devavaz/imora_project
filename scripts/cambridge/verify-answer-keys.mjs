#!/usr/bin/env node
/**
 * Check a book's stored answer key against the key printed in its own PDF.
 *
 * A wrong answer is the most damaging error this repo can ship — it misgrades
 * silently, and nothing downstream can notice. Cambridge 11 shipped eight of
 * them because the book's errata page was never applied.
 *
 * Key pages are dense two-column grids and OCR drops low-contrast entries, so
 * this pairs numbers with answers by *geometry* rather than by parsing text:
 * a bare number in a column's left edge, and the nearest text to its right on
 * the same row. Anything that cannot be read that way is reported as
 * unverified, never as a mismatch — the point is to find real disagreements,
 * not to manufacture them from OCR gaps.
 *
 *   node scripts/cambridge/verify-answer-keys.mjs --book=cambridge-12 \
 *     --pdf=~/Downloads/.../Cambridge\ 12.pdf --pages=116-123 [--json]
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { inDictionary } from "./lib/ocr/text.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");

function arg(k, d) {
  const hit = process.argv.find((a) => a.startsWith(`--${k}=`));
  if (hit) return hit.slice(k.length + 3);
  if (process.argv.includes(`--${k}`)) return true;
  return d;
}
const expand = (p) => (p?.startsWith("~/") ? join(homedir(), p.slice(2)) : p && resolve(p));

const book = arg("book");
const pdf = expand(arg("pdf"));
const pages = String(arg("pages", ""));
const label = arg("label", `keys-${book}`);
const jsonOut = arg("json", false) === true;

if (!book || !pdf || !/^\d+-\d+$/.test(pages)) {
  console.error("Need --book=cambridge-N --pdf=<path> --pages=A-B [--json]");
  process.exit(2);
}
const [from, to] = pages.split("-").map(Number);

/**
 * Read the key pages twice, at two resolutions.
 *
 * A single glyph is not evidence: Vision reported "I" against a stored "H" on
 * a page where eight of ten cells were unreadable, and "I" was not even one of
 * that question's options. Only a value read the same way twice is allowed to
 * contradict the stored key.
 *
 * Both passes use Vision. Tesseract was the obvious second witness and is
 * useless here — it read 2 of 146 cells on these grids, so requiring it to
 * agree simply silenced the check.
 */
function readWithEngine(engine, dpi) {
  const lab = `${label}-${engine}${dpi}`;
  const dir = join(homedir(), "ocr-work", lab);
  if (!existsSync(join(dir, "pages.json")) || arg("force")) {
    execFileSync(
      process.execPath,
      [
        join(HERE, "ocr-pdf.mjs"),
        `--pdf=${pdf}`,
        `--start=${from}`,
        `--end=${to}`,
        `--label=${lab}`,
        `--dpi=${dpi}`,
        "--verify=off",
        `--engine=${engine}`,
      ],
      { stdio: jsonOut ? "ignore" : "inherit", cwd: ROOT },
    );
  }
  return JSON.parse(readFileSync(join(dir, "pages.json"), "utf8"));
}

const visionPages = readWithEngine("vision", 350);
const tessPages = readWithEngine("vision", 480);
const keyPages = visionPages;

const centreY = (l) => l.y + l.h / 2;
const NUMBER = /^(\d{1,2})[.)]?$/;

/**
 * Pull (question number -> answer) from one key page.
 *
 * The page carries two column groups; a number and its answer share a row and
 * the answer sits to the right, nearer than the next column's number.
 */
/**
 * "12 stream" — number and answer on one OCR line.
 *
 * Key pages are set as a number column beside an answer column, but whether
 * OCR returns those as two lines or one depends on the scan. Cambridge 12's
 * keys split; Cambridge 19's merge. Reading only the split form left 34 of
 * ~320 answers checked.
 */
const MERGED = /^(\d{1,2})[.)]?\s+(\S.*)$/;
/** Score bands ("0-18", "19-28") open with a number and are not answers. */
const SCORE_BAND = /^\d{1,2}\s*[-–—]\s*\d/;

function readPage(page) {
  const lines = page.lines.filter((l) => l.text.trim());
  const heightTol = 0.7 * (median(lines.map((l) => l.h)) || 20);
  const out = new Map();

  for (const line of lines) {
    const t = line.text.trim();
    if (NUMBER.test(t)) continue; // handled by the two-column pass below
    const m = t.match(MERGED);
    if (!m) continue;
    const n = Number(m[1]);
    if (n < 1 || n > 40) continue;
    const ans = m[2].trim();
    if (SCORE_BAND.test(t)) continue;
    if (/IN EITHER ORDER|IN ANY ORDER|BOTH REQUIRED|ALL REQUIRED/i.test(ans)) continue;
    if (!out.has(n)) out.set(n, ans);
  }

  for (const num of lines) {
    const m = num.text.trim().match(NUMBER);
    if (!m) continue;
    const n = Number(m[1]);
    if (n < 1 || n > 40) continue;

    const row = lines.filter(
      (l) => l !== num && Math.abs(centreY(l) - centreY(num)) <= heightTol && l.x > num.x + num.w,
    );
    if (!row.length) continue;
    // Key rows are tightly set, so a neighbouring row's answer can fall inside
    // the tolerance. Take the candidates closest to this number's baseline
    // first, and only then the leftmost of those — otherwise question 1's
    // answer gets read as question 2's.
    const best = Math.min(...row.map((l) => Math.abs(centreY(l) - centreY(num))));
    const tight = row.filter((l) => Math.abs(centreY(l) - centreY(num)) <= best + heightTol * 0.25);
    tight.sort((a, b) => a.x - b.x);
    const ans = tight[0];
    // Too far right and it belongs to the other column, not this number.
    if (ans.x - (num.x + num.w) > page.width * 0.18) continue;
    if (NUMBER.test(ans.text.trim())) continue;
    // "IN EITHER ORDER" / "BOTH REQUIRED" head a pair of answers; they are not
    // one themselves.
    if (/IN EITHER ORDER|IN ANY ORDER|BOTH REQUIRED|ALL REQUIRED/i.test(ans.text)) continue;
    if (!out.has(n)) out.set(n, ans.text.trim());
  }
  return out;
}

function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1];
}

/** Which test and module does a key page belong to? */
function pageContext(page, carry) {
  const text = page.lines.map((l) => l.text).join("\n");
  // Academic books print the General Training keys in the same section. A page
  // with no TEST header inherits the previous page's context, which silently
  // compared GT Test A against Academic test 4 and produced four "errors".
  if (/GENERAL\s+TRAINING/i.test(text)) return { test: null, module: null };
  const t = text.match(/\bTEST\s+(\d)\b/i);
  const mod = /\bREADING\b/.test(text) && !/\bLISTENING\b/.test(text) ? "reading"
    : /\bLISTENING\b/.test(text) ? "listening" : carry.module;
  return { test: t ? Number(t[1]) : carry.test, module: mod };
}

/** Levenshtein, small strings only. */
function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

const ROMAN = /^[ivxl]+$/i;
const LETTER = /^[A-J]$/i;

/** OCR reads roman numerals with l for i; fold that before comparing. */
const foldRoman = (v) => (ROMAN.test(v) ? v.toLowerCase().replace(/l/g, "i") : v);

/**
 * Is the printed reading legible enough to disagree with?
 *
 * A single letter misread as "<" or "LL", or a roman numeral buried under a
 * watermark, is an OCR gap — not evidence the stored answer is wrong. Only
 * count a disagreement when the printed value has the same *shape* as the
 * stored one, so the two are actually comparable.
 */
function comparable(stored, printed, options) {
  const s = String(Array.isArray(stored) ? stored[0] : stored).trim();
  const p = printed.trim();
  if (!p) return false;
  // If the question publishes its option set, a reading outside it is a
  // misread, not a disagreement: Cambridge 12 test 3 q23 offers A-H, and both
  // passes read "I" where the stored "H" is the only valid answer.
  if (options && options.size && LETTER.test(s) && !options.has(p.toUpperCase())) return false;
  if (LETTER.test(s)) return LETTER.test(p);
  if (ROMAN.test(s)) return ROMAN.test(foldRoman(p));
  if (/^(TRUE|FALSE|YES|NO|NOT GIVEN)$/i.test(s)) return /^(TRUE|FALSE|YES|NO|NOT GIVEN)$/i.test(p);
  // A word answer: the printed side must look like words, not punctuation soup.
  if (!/[A-Za-z0-9]/.test(p) || (p.match(/[A-Za-z0-9]/g) || []).length / p.length <= 0.5) return false;
  // One-character difference from the stored word, and not a word itself, is a
  // misread rather than a different answer — "speed" read as "speec".
  if (editDistance(s.toLowerCase(), p.toLowerCase()) <= 1 && !inDictionary(p.replace(/[^A-Za-z]/g, ""))) {
    return false;
  }
  return true;
}

/** Compare loosely: the key prints "garden(s)", the JSON may store "gardens". */
function equivalent(a, b) {
  const norm = (v) =>
    String(v)
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .replace(/[-\u2013\u2014]/g, " ")
      .replace(/[^a-z0-9/ ]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const setOf = (v) =>
    new Set(
      (Array.isArray(v) ? v : [v]).flatMap((x) => norm(x).split("/")).map((x) => x.trim()).filter(Boolean),
    );
  const A = setOf((Array.isArray(a) ? a : [a]).map((x) => foldRoman(String(x))).join("/"));
  const B = setOf(foldRoman(b));
  for (const x of A) if (B.has(x)) return true;
  // "garden" vs "gardens", "not necessary" vs "unnecessary/not necessary"
  for (const x of A) for (const y of B) if (x && y && (x.startsWith(y) || y.startsWith(x))) return true;
  return false;
}

const results = { book, pages, checked: 0, unverified: 0, mismatches: [] };
let carry = { test: null, module: null };

/**
 * Books do not all number their tests 1-4: Cambridge 12 Academic prints
 * TEST 5-8. Infer the offset from the lowest test number on the key pages
 * unless the caller pins it.
 */
let testOffset = Number(arg("test-offset", "NaN"));
if (Number.isNaN(testOffset)) {
  const seen = [];
  for (const page of keyPages) {
    const m = page.lines.map((l) => l.text).join("\n").match(/\bTEST\s+(\d)\b/i);
    if (m) seen.push(Number(m[1]));
  }
  testOffset = seen.length ? Math.min(...seen) - 1 : 0;
  if (!jsonOut && testOffset) console.log(`  (source numbers its tests from ${testOffset + 1}; mapping to test-1..4)`);
}

for (const page of keyPages) {
  carry = pageContext(page, carry);
  if (!carry.test || !carry.module) continue;
  const testNo = carry.test - testOffset;
  const file = join(ROOT, "src/data/cambridge/books", book, `test-${testNo}.json`);
  if (!existsSync(file)) continue;
  const doc = JSON.parse(readFileSync(file, "utf8"));
  const stored = doc.answerKey?.[carry.module] || {};

  // Option labels published by the group that owns each question number.
  const optionsFor = new Map();
  for (const sec of doc[carry.module] || [])
    for (const g of sec.groups || []) {
      const labels = new Set([
        ...(g.choices || []).map((c) => String(c.label ?? c).toUpperCase()),
        ...(g.items || []).flatMap((i) => (i.options || []).map((o) => String(o.label).toUpperCase())),
      ]);
      if (labels.size) for (let q = g.range[0]; q <= g.range[1]; q++) optionsFor.set(q, labels);
    }

  const other = tessPages.find((p) => p.page === page.page);
  const second = other ? readPage(other) : new Map();

  for (const [n, printed] of readPage(page)) {
    const mine = stored[n];
    if (mine == null) { results.unverified++; continue; }
    if (!comparable(mine, printed, optionsFor.get(n))) { results.unverified++; continue; }
    const confirm = second.get(n);
    // Both passes must read the cell, agree with each other, and disagree with
    // the stored answer before this counts as a finding.
    if (confirm == null || !equivalent(confirm, printed)) { results.unverified++; continue; }
    results.checked++;
    if (!equivalent(mine, printed)) {
      results.mismatches.push({
        test: testNo, module: carry.module, q: n,
        stored: mine, printed, confirmedBy: confirm, page: page.page,
      });
    }
  }
}

if (jsonOut) process.stdout.write(JSON.stringify(results, null, 2));
else {
  console.log(`\n${book}: compared ${results.checked} answers against the printed key (${results.unverified} unreadable)`);
  console.log(`  disagreements: ${results.mismatches.length}`);
  for (const m of results.mismatches) {
    console.log(`   t${m.test} ${m.module} q${m.q}: stored ${JSON.stringify(m.stored)} vs printed ${JSON.stringify(m.printed)} (p${m.page})`);
  }
}
process.exit(results.mismatches.length ? 1 : 0);
