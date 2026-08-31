#!/usr/bin/env node
/**
 * Find OCR garbage that already shipped.
 *
 * `cambridge:validate` catches contamination it has seen before — its
 * OCR_GARBAGE_RE is a hand-maintained list of specific misreadings ("Wiitteiy",
 * "aadive", "nptear"). Every new book brings new garbage, and a list only grows
 * after someone notices. This scores text the general way instead: dictionary
 * agreement, repeated-character runs, case flips mid-word, vowel-less tokens.
 *
 * It walks every string in every test JSON, so it covers passage bodies,
 * question stems, choice labels and listening transcripts alike without
 * needing to know the schema.
 *
 *   npm run cambridge:audit
 *   npm run cambridge:audit -- --book=cambridge-9 --min-chars=200 --json
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isLatinScript, qualityScore } from "./lib/ocr/text.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const BOOKS = join(ROOT, "src/data/cambridge/books");

function arg(k, d) {
  const hit = process.argv.find((a) => a.startsWith(`--${k}=`));
  if (hit) return hit.slice(k.length + 3);
  if (process.argv.includes(`--${k}`)) return true;
  return d;
}

const only = arg("book");
/** Short strings score noisily — a three-word stem has no dictionary signal. */
const minChars = Number(arg("min-chars", "120"));
/**
 * Two bands, because one cliff cannot separate these cleanly. Curated passages
 * run 0.82–0.98; the floor is held down by proper nouns and technical
 * vocabulary no wordlist carries ("Kansai", "phytochromes", "fMRI"). Confirmed
 * damage runs below 0.80. Between the two is a band worth a human glance but
 * not worth failing a build over.
 */
const threshold = Number(arg("threshold", "0.85"));
const failBelow = Number(arg("fail-below", "0.80"));
/**
 * Lower-case dictionary-checkable words needed before a score means anything.
 * Form and table contexts ("Name: 1_____", "| Mon | Tue |") are mostly labels
 * and blanks; judging them by an English dictionary flags every correct
 * listening handout in the library.
 */
const minProseWords = Number(arg("min-words", "30"));
const limit = Number(arg("limit", "40"));
const jsonOut = arg("json", false) === true;

/** Every string in the document, with the path that reaches it. */
function* strings(node, path = "") {
  if (typeof node === "string") {
    yield { path, text: node };
  } else if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) yield* strings(node[i], `${path}[${i}]`);
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) yield* strings(v, path ? `${path}.${k}` : k);
  }
}

const files = [];
for (const book of readdirSync(BOOKS).sort()) {
  if (only && book !== only) continue;
  const dir = join(BOOKS, book);
  if (!statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir).filter((x) => /^test-\d+\.json$/.test(x)).sort()) {
    files.push({ book, file: join(dir, f) });
  }
}

const findings = [];
let scanned = 0;
let scannedChars = 0;

for (const { book, file } of files) {
  let doc;
  try {
    doc = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    findings.push({ book, file: relative(ROOT, file), path: "", score: 0, chars: 0, reason: `unparseable: ${e.message}`, sample: "" });
    continue;
  }
  for (const { path, text } of strings(doc)) {
    if (text.length < minChars) continue;
    if (!isLatinScript(text)) continue;
    scanned++;
    scannedChars += text.length;
    const q = qualityScore(text);
    if (q.lowerWords < minProseWords) continue;
    if (q.score >= threshold && !q.literalEscapes) continue;
    findings.push({
      book,
      file: relative(ROOT, file),
      path,
      score: Number(q.score.toFixed(3)),
      dictRate: Number(q.dictRate.toFixed(3)),
      lowerDictRate: Number(q.lowerDictRate.toFixed(3)),
      proseWords: q.lowerWords,
      literalEscapes: q.literalEscapes,
      runHits: q.runHits,
      caseFlips: q.caseFlips,
      chars: text.length,
      sample: text.replace(/\s+/g, " ").slice(0, 160),
    });
  }
}

// Worst first, but weighted by length: a bad 3,000-character passage body is a
// bigger problem than a bad 130-character instruction line.
findings.sort((a, b) => (1 - a.score) * Math.sqrt(a.chars) < (1 - b.score) * Math.sqrt(b.chars) ? 1 : -1);

if (jsonOut) {
  process.stdout.write(JSON.stringify({ scanned, scannedChars, threshold, findings }, null, 2));
} else {
  const damaged = findings.filter((f) => f.score < failBelow || f.literalEscapes);
  console.log(`Scanned ${scanned} strings (${(scannedChars / 1000).toFixed(0)}k chars) in ${files.length} test files`);
  console.log(`Likely damaged (< ${failBelow} or literal escapes): ${damaged.length}`);
  console.log(`Worth a look (${failBelow}–${threshold}): ${findings.length - damaged.length}\n`);
  for (const f of findings.slice(0, limit)) {
    const band = f.score < failBelow || f.literalEscapes ? "DAMAGED" : "look   ";
    console.log(`${band} ${f.score.toFixed(2)}  ${f.file}`);
    const escapes = f.literalEscapes ? `, ${f.literalEscapes} literal \\n` : "";
    console.log(`      ${f.path}  (${f.chars} chars, prose ${f.lowerDictRate}, runs ${f.runHits}${escapes})`);
    console.log(`      ${f.sample}\n`);
  }
  if (findings.length > limit) console.log(`… ${findings.length - limit} more (--limit=${findings.length} to see all, --json to pipe)`);
}

// Only the confident band fails the run; the middle band is advisory.
process.exit(findings.some((f) => f.score < failBelow || f.literalEscapes) ? 1 : 0);
