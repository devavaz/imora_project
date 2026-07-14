#!/usr/bin/env node
/**
 * Deterministic reading-passage body patcher (no Gemini required).
 *
 * Use when Gemini CLI is unavailable or returns paraphrases. Pulls VERBATIM
 * (lightly cleaned) passage bodies from OCR/text into existing test-N.json,
 * preserving groups, answers, listening, etc.
 *
 *   node scripts/cambridge/patch-reading-from-ocr.mjs \
 *     --book=gold-exam-essentials-1 --test=5 \
 *     --ocr=~/ocr-work/ee-t5-read/all.txt
 *
 *   # batch:
 *   node scripts/cambridge/patch-reading-from-ocr.mjs \
 *     --book=gold-exam-essentials-1 --tests=2,4,5,6 \
 *     --ocr-dir=~/ocr-work/ee-build
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const MIN_CHARS = 1200;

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

/** De-interleave dual-column OCR that uses | or parallel halves. */
function deinterleaveColumns(text) {
  const lines = text.split(/\r?\n/);
  const left = [];
  const right = [];
  let pipeHits = 0;
  for (const ln of lines) {
    if (ln.includes("|")) {
      pipeHits++;
      const parts = ln.split("|");
      // Often: optional leading junk | left | right
      if (parts.length >= 3) {
        left.push(parts[parts.length - 2].trim());
        right.push(parts[parts.length - 1].trim());
      } else if (parts.length === 2) {
        left.push(parts[0].replace(/^[|}\s]+/, "").trim());
        right.push(parts[1].trim());
      }
    } else {
      const s = ln.trim();
      if (s) left.push(s);
    }
  }
  if (pipeHits < 8) {
    // Not dual-column; return cleaned single stream
    return text
      .replace(/\|/g, " ")
      .replace(/[}{]/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n");
  }
  return [...left, "", ...right].join("\n");
}

function stripChrome(text) {
  return text
    .replace(/===== PAGE \d+ =====/g, "\n")
    .replace(/---COL---/g, "\n")
    .replace(/\|?\s*\d{0,3}\s*[|\\]?\s*ELTS\s+Test\s+\d+.*$/gim, "")
    .replace(/IELTS\s+Test\s+\d+.*READING MODULE.*$/gim, "")
    .replace(/Test\s+\d+\s*[}>»>]+\s*READING MODULE.*$/gim, "")
    .replace(/READING MODULE\s*[R>]*.*$/gim, "")
    .replace(/LISTE\w*\s*GM\s*E.*$/gim, "")
    .replace(/You should spend about 20 minutes[^\n]*/gi, "")
    .replace(/which are based on Reading Passage[^\n]*/gi, "")
    .replace(/PASSAGE\s+[1234]\s*$/gim, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

function findPassageBlobs(raw) {
  // Prefer "You should spend ... Passage N" then body until Questions or next passage header.
  const blobs = { 1: null, 2: null, 3: null };
  const markers = [];
  const re =
    /(?:PASSAGE\s*([123])|Reading Passage\s*([123]))[^\n]*\n([\s\S]*?)(?=(?:PASSAGE\s*[123]|Reading Passage\s*[123]|Questions?\s+\d+|WRITING MODULE|SPEAKING MODULE|$))/gi;
  let m;
  const full = raw;
  // Also split on page headers that introduce next passage body pages
  const spendRe =
    /You should spend about 20 minutes on Questions?\s+(\d+)\s*[-–—]\s*(\d+)[\s\S]{0,200}?(?:Reading Passage\s*([123])|PASSAGE\s*([123]))?([\s\S]*?)(?=You should spend about 20 minutes on Questions?\s+\d+|PASSAGE\s*[123]\s*\n\s*Questions|WRITING MODULE|$)/gi;

  while ((m = spendRe.exec(full))) {
    const qLo = Number(m[1]);
    let pnum = Number(m[3] || m[4] || 0);
    if (!pnum) {
      if (qLo <= 13) pnum = 1;
      else if (qLo <= 26) pnum = 2;
      else pnum = 3;
    }
    if (pnum >= 1 && pnum <= 3) {
      markers.push({ pnum, body: m[5] || "", qLo });
    }
  }

  // Fallback: PASSAGE N followed by prose before Questions
  if (markers.length < 2) {
    const re2 =
      /PASSAGE\s*([123])\s*\n(?!\s*Questions)([\s\S]*?)(?=PASSAGE\s*[123]|Questions?\s+\d{1,2}\s*[-–—]|$)/gi;
    let m2;
    while ((m2 = re2.exec(full))) {
      const pnum = Number(m2[1]);
      if (pnum >= 1 && pnum <= 3) markers.push({ pnum, body: m2[2], qLo: 0 });
    }
  }

  for (const hit of markers) {
    // Prefer longer body for same passage (body pages > question pages)
    const cleaned = stripChrome(deinterleaveColumns(hit.body));
    if (!blobs[hit.pnum] || cleaned.length > blobs[hit.pnum].length) {
      blobs[hit.pnum] = cleaned;
    }
  }

  // Second pass: for each passage, also harvest pages that continue body
  // (OCR often has body on "following pages" after questions header)
  for (const pnum of [1, 2, 3]) {
    const qStart = pnum === 1 ? 1 : pnum === 2 ? 14 : 27;
    // Find large prose chunks that look like article text (not question lists)
    const chunkRe = new RegExp(
      String.raw`(?:Reading Passage\s*${pnum}|PASSAGE\s*${pnum})([\s\S]{200,12000}?)(?=Questions?\s+${qStart}|Questions?\s+\d+|PASSAGE\s*[123]|WRITING MODULE|$)`,
      "gi",
    );
    let cm;
    while ((cm = chunkRe.exec(full))) {
      const cleaned = stripChrome(deinterleaveColumns(cm[1]));
      // Prefer chunks that are mostly letters, not "Choose the correct letter"
      const questionish =
        (cleaned.match(/\b(Choose|Write your answers|boxes \d|TRUE|FALSE|NOT GIVEN|YES|NO)\b/gi) || [])
          .length;
      if (questionish > 4) continue;
      if (!blobs[pnum] || cleaned.length > blobs[pnum].length * 0.9) {
        if (!blobs[pnum] || cleaned.length > blobs[pnum].length) blobs[pnum] = cleaned;
      }
    }
  }

  return blobs;
}

function guessTitle(text) {
  const lines = text
    .split(/\n/)
    .map((l) => l.replace(/[|{}]/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const skip =
    /Questions?|You should|Choose|Write|List of|boxes|Paragraph|Example|Answer|READING|PASSAGE|spend about|following|headings|MODULE|ELTS|Test\s+\d/i;
  for (const ln of lines.slice(0, 12)) {
    if (skip.test(ln)) continue;
    if (ln.length < 4 || ln.length > 90) continue;
    if (/^\d+$/.test(ln)) continue;
    // Title-like
    if (/^[A-Z]/.test(ln) || ln === ln.toUpperCase()) return ln.replace(/[^\w\s'’\-:,]/g, "").trim();
  }
  return null;
}

function toParagraphs(text) {
  // Labeled A–I
  const labeled = text.split(/(?:^|\n)\s*([A-I])\s+(?=[A-Z“"''])/);
  if (labeled.length >= 5) {
    const paras = [];
    for (let i = 1; i < labeled.length - 1; i += 2) {
      const label = labeled[i];
      let body = labeled[i + 1];
      body = body.split(/(?:^|\n)\s*Questions?\s+\d/i)[0];
      body = body.replace(/\s+/g, " ").replace(/[|{}]/g, " ").trim();
      body = body.replace(/\s+\d{1,3}\s*$/, "").trim();
      if (body.length > 60) paras.push({ label, text: body });
    }
    if (paras.length >= 3) return paras;
  }

  // Unlabeled: join lines, split on blank lines or long pauses
  let joined = text
    .replace(/[|{}]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n\n");
  // Drop question blocks
  joined = joined.split(/(?:^|\n)\s*Questions?\s+\d/i)[0];
  // Drop footer noise
  joined = joined.replace(/\b\d{2,3}\s*$/gm, "");

  const chunks = joined
    .split(/\n\n+/)
    .map((c) => c.replace(/\s+/g, " ").trim())
    .filter((c) => c.length > 80)
    .filter((c) => !/^(Questions?|Choose|Write|TRUE|FALSE)/i.test(c));

  // If one mega blob, split on sentence boundaries every ~500–900 chars
  if (chunks.length <= 1 && joined.length > 1500) {
    const words = joined.replace(/\s+/g, " ").trim();
    const paras = [];
    let buf = "";
    for (const sent of words.split(/(?<=[.!?])\s+/)) {
      buf = buf ? `${buf} ${sent}` : sent;
      if (buf.length > 700) {
        paras.push({ text: buf.trim() });
        buf = "";
      }
    }
    if (buf.length > 80) paras.push({ text: buf.trim() });
    return paras.filter((p) => p.text.length > 60);
  }

  return chunks.map((text) => ({ text }));
}

function resolveOcr(bookId, n, ocrArg, ocrDir) {
  if (ocrArg) return expand(ocrArg);
  const dir = expand(ocrDir);
  const candidates = [
    dir && join(dir, `t${n}-structure.txt`),
    dir && join(dir, `t${n}-read.txt`),
    dir && join(dir, `t${n}-bodies.txt`),
    dir && join(dir, `test-${n}.txt`),
    join(homedir(), "ocr-work", `ee-t${n}-read`, "all.txt"),
    join(homedir(), "ocr-work", `${bookId}-t${n}`, "all.txt"),
  ].filter(Boolean);
  return candidates.find((c) => existsSync(c)) || null;
}

function patchTest(bookId, testN, ocrPath) {
  const jsonPath = join(ROOT, "src/data/cambridge/books", bookId, `test-${testN}.json`);
  if (!existsSync(jsonPath)) throw new Error(`Missing ${jsonPath}`);
  if (!existsSync(ocrPath)) throw new Error(`Missing OCR ${ocrPath}`);

  const test = JSON.parse(readFileSync(jsonPath, "utf8"));
  const raw = readFileSync(ocrPath, "utf8");
  const blobs = findPassageBlobs(raw);

  let changed = 0;
  for (let i = 0; i < 3; i++) {
    const pnum = i + 1;
    const blob = blobs[pnum];
    const passage = test.reading?.[i];
    if (!passage) continue;
    if (!blob || blob.length < 400) {
      console.warn(`  P${pnum}: no usable OCR blob (${blob?.length || 0} chars)`);
      continue;
    }
    const title = guessTitle(blob);
    const paras = toParagraphs(blob);
    const chars = paras.reduce((s, p) => s + p.text.length, 0);
    const oldChars = (passage.paragraphs || []).reduce((s, p) => s + (p.text || "").length, 0);

    if (chars < MIN_CHARS) {
      console.warn(`  P${pnum}: extracted only ${chars} chars — keeping previous (${oldChars})`);
      continue;
    }
    // Prefer OCR when longer or previous was placeholder/short
    const oldText = (passage.paragraphs || []).map((p) => p.text || "").join(" ");
    const wasPlaceholder =
      /being extracted|pending full extraction|open the book pdf|placeholder/i.test(oldText) ||
      oldChars < MIN_CHARS;
    if (!wasPlaceholder && chars < oldChars * 0.85) {
      console.warn(`  P${pnum}: OCR shorter (${chars} < ${oldChars}) — keeping previous`);
      continue;
    }

    passage.paragraphs = paras;
    if (title && title.length > 3 && !/^reading passage/i.test(title)) {
      passage.title = title;
    }
    passage.number = pnum;
    changed++;
    console.log(
      `  P${pnum}: ${oldChars} → ${chars} chars, ${paras.length} para(s), title=${(passage.title || "").slice(0, 50)}`,
    );
  }

  if (changed) {
    writeFileSync(jsonPath, JSON.stringify(test, null, 2) + "\n");
    console.log(`✓ wrote ${jsonPath.replace(ROOT + "/", "")} (${changed} passage(s) patched)`);
  } else {
    console.log(`· ${jsonPath.replace(ROOT + "/", "")} — no patches applied`);
  }
  return changed;
}

// ─── main ───────────────────────────────────────────────────────────────────
const bookId = arg("book");
const single = arg("test");
const testsArg = arg("tests") || (single ? String(single) : null);
const ocrDir = arg("ocr-dir", join(homedir(), "ocr-work/ee-build"));
const ocrSingle = arg("ocr");

if (!bookId) {
  console.error("Need --book= and --test=N|--tests=1-6  [--ocr=] [--ocr-dir=]");
  process.exit(1);
}

const tests = parseTests(testsArg);
if (!tests?.length) {
  console.error("Need --test= or --tests=");
  process.exit(1);
}

let total = 0;
for (const n of tests) {
  const ocr = resolveOcr(bookId, n, ocrSingle && tests.length === 1 ? ocrSingle : null, ocrDir);
  console.log(`\n═══ ${bookId} test-${n} ← ${ocr || "(missing)"} ═══`);
  if (!ocr) {
    console.error("  no OCR file found");
    continue;
  }
  try {
    total += patchTest(bookId, n, ocr);
  } catch (e) {
    console.error("  ", e.message);
  }
}
console.log(`\nDone. Patched ${total} passage(s). Run: npm run cambridge:validate -- --book=${bookId}`);
process.exit(total > 0 || tests.length === 0 ? 0 : 1);
