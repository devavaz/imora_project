#!/usr/bin/env node
/**
 * Verified PDF → text extraction for the Cambridge importer.
 *
 * Replaces ocr-stdin.mjs / ocr-test-pages.mjs / ocr-scan-pdf.mjs, which all
 * did the same three questionable things: OCR every page whether or not it
 * already had a text layer, feed Tesseract half-page crops taken at width/2,
 * and report success without ever checking the result.
 *
 * What this does instead:
 *
 *   1. Triage   — a page whose own text layer is complete and clean is read
 *                 directly. OCR can only lose information there.
 *   2. Read     — scanned pages go to Apple Vision (primary) and Tesseract
 *                 (second opinion); both return line geometry.
 *   3. Layout   — one reading-order engine over that geometry, so columns are
 *                 found by locating a real gutter and tables keep their rows.
 *   4. Verify   — cross-engine agreement, intrinsic text quality, and a third
 *                 differently-configured re-read to adjudicate anything flagged,
 *                 plus provenance and document-level invariants.
 *
 * Output keeps the `===== PAGE n =====` contract the existing structuring and
 * patching scripts already parse, and adds pages.json / report.json alongside.
 *
 *   node scripts/cambridge/ocr-pdf.mjs --pdf=book.pdf --start=98 --end=116 --label=c9-t1
 *   node scripts/cambridge/ocr-pdf.mjs --pdf=book.pdf --start=1 --end=40 --label=x --verify=full --strict
 *
 * Run a whole test's page range at once. Running heads are found by looking for
 * lines that repeat across pages, so a one-page run cannot detect them.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import * as vision from "./lib/ocr/vision.mjs";
import * as tesseract from "./lib/ocr/tesseract.mjs";
import { layoutPage, findChrome, isChrome } from "./lib/ocr/layout.mjs";
import { reconcile, unmatched } from "./lib/ocr/reconcile.mjs";
import { qualityScore, coverage } from "./lib/ocr/text.mjs";
import {
  DEFAULTS,
  checkAgreement,
  checkExtraction,
  checkQuality,
  checkReread,
  checkProvenance,
  verifyDocument,
  verdict,
} from "./lib/ocr/verify.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const PY = join(HERE, "ocr", "pdf-lines.py");

function arg(k, d) {
  const hit = process.argv.find((a) => a.startsWith(`--${k}=`));
  if (hit) return hit.slice(k.length + 3);
  if (process.argv.includes(`--${k}`)) return true;
  return d;
}

function expand(p) {
  if (!p) return p;
  return p.startsWith("~/") ? join(homedir(), p.slice(2)) : resolve(p);
}

const pdf = expand(arg("pdf"));
const label = arg("label", "ocr");
const dpi = Number(arg("dpi", "300"));
const rereadDpi = Number(arg("reread-dpi", "400"));
const verifyMode = String(arg("verify", "sample")); // off | sample | full
const sampleSize = Number(arg("sample", "8"));
const engineOpt = String(arg("engine", "auto")); // auto | native | vision | tesseract
const langs = String(arg("langs", "en-US")).split(",");
// Tesseract needs its own language pack name (`brew install tesseract-lang`).
// Left separate from --langs because the two use different identifiers.
const tessLang = String(arg("tess-lang", "eng"));
const expectQuestions = arg("expect-questions") ? Number(arg("expect-questions")) : null;
/**
 * `--strict` fails the run on a page no check could clear; `--strict=review`
 * also fails on pages merely flagged for a human. The looser level is the
 * useful CI gate — on a real scan some pages always want an eye on them, and a
 * gate that always trips gets switched off.
 */
const strictArg = arg("strict", false);
const strictLevel = strictArg === true ? "fail" : strictArg ? String(strictArg) : null;
const keepImages = arg("keep-images", false) === true;
const jsonOut = arg("json", false) === true;
const outdir = expand(arg("out", `~/ocr-work/${label}`));

if (!pdf || !existsSync(pdf)) {
  console.error("Need --pdf=<path to an existing PDF> [--start=N --end=M --label=name]");
  process.exit(2);
}

const start = Number(arg("start", "1"));
const end = Number(arg("end", String(start)));

/** Native text layers this weak are treated as absent. */
const NATIVE_MIN_CHARS = 200;
const NATIVE_MIN_QUALITY = 0.55;
const NATIVE_MIN_CHARS_PER_LINE = 18;

const log = jsonOut ? () => {} : (...a) => console.log(...a);

function py(...args) {
  const raw = execFileSync("python3", [PY, ...args.map(String)], {
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
  });
  return JSON.parse(raw);
}

/**
 * Should this page be read from its own text layer?
 *
 * Three ways a text layer disqualifies itself: too little text, text that does
 * not score as language (a scan pre-OCRed with a bad engine), and text that is
 * only running heads and folios while the real content sits in images — which
 * shows up as a tiny number of characters spread over many lines.
 */
function triage(page) {
  const text = page.lines.map((l) => l.text).join("\n");
  const q = qualityScore(text);
  const perLine = page.lines.length ? page.chars / page.lines.length : 0;
  const reasons = [];
  if (page.chars < NATIVE_MIN_CHARS) reasons.push(`thin text layer (${page.chars} chars)`);
  if (q.score < NATIVE_MIN_QUALITY) reasons.push(`text layer scores ${q.score.toFixed(2)}`);
  if (perLine < NATIVE_MIN_CHARS_PER_LINE && page.imageCoverage > 0.05) {
    reasons.push(`${perLine.toFixed(0)} chars/line with ${(page.imageCoverage * 100).toFixed(0)}% image`);
  }
  return { native: reasons.length === 0, quality: q.score, charsPerLine: perLine, reasons };
}

function renderPages(pageNums, resolution, subdir) {
  if (!pageNums.length) return new Map();
  const dir = join(outdir, subdir);
  const res = py("render", pdf, start, end, dir, resolution, pageNums.join(","));
  return new Map(res.rendered.map((r) => [r.page, r]));
}

function readingFrom(page, lines, engine, chrome) {
  const laid = layoutPage({ ...page, lines }, chrome);
  return { engine, text: laid.text, lines, columns: laid.columns, dropped: laid.dropped };
}

// ── 1. probe ────────────────────────────────────────────────────────────────
log(`ocr-pdf ${pdf}`);
log(`  pages ${start}-${end} → ${outdir}  (dpi ${dpi}, verify ${verifyMode})`);
mkdirSync(outdir, { recursive: true });

const probe = py("probe", pdf, start, end);
const pages = probe.pages;
if (!pages.length) {
  console.error(`No pages in range ${start}-${end} (PDF has ${probe.pageCount}).`);
  process.exit(2);
}

for (const p of pages) p.triage = triage(p);

let needOcr = pages.filter((p) => !p.triage.native);
let nativePages = pages.filter((p) => p.triage.native);

if (engineOpt === "native") {
  needOcr = [];
  nativePages = pages;
} else if (engineOpt === "vision" || engineOpt === "tesseract") {
  needOcr = pages;
  nativePages = [];
}

log(`  triage: ${nativePages.length} native, ${needOcr.length} scanned`);

// ── 2. verify the triage decision ───────────────────────────────────────────
// A heuristic that says "this text layer is fine" is worth exactly as much as
// the check behind it. Sample native pages, OCR them anyway, and see whether
// the OCR finds text the text layer does not have.
if (engineOpt === "auto" && verifyMode !== "off" && nativePages.length && vision.isAvailable()) {
  const candidates = nativePages.filter((p) => p.imageCoverage > 0.02);
  const pool = candidates.length ? candidates : nativePages;
  const step = Math.max(1, Math.floor(pool.length / Math.min(sampleSize, pool.length)));
  const sample = verifyMode === "full" ? pool : pool.filter((_, i) => i % step === 0).slice(0, sampleSize);

  if (sample.length) {
    log(`  verifying text layer on ${sample.length} sampled page(s)…`);
    const imgs = renderPages(sample.map((p) => p.page), dpi, "verify");
    const read = vision.ocrImages(sample.map((p) => imgs.get(p.page).path), { langs });
    let escalate = 0;
    for (let i = 0; i < sample.length; i++) {
      const nativeText = sample[i].lines.map((l) => l.text).join(" ");
      const ocrText = read[i].lines.map((l) => l.text).join(" ");
      const missed = 1 - coverage(ocrText, nativeText);
      sample[i].sampleMissed = Math.round(missed * 1000) / 1000;
      if (missed > 0.25) escalate++;
    }
    if (escalate > sample.length / 3) {
      log(`  ⚠ text layer is incomplete on ${escalate}/${sample.length} sampled pages — OCRing everything`);
      needOcr = pages;
      nativePages = [];
    }
    if (!keepImages) rmSync(join(outdir, "verify"), { recursive: true, force: true });
  }
}

// ── 3. read ─────────────────────────────────────────────────────────────────
const rendered = needOcr.length ? renderPages(needOcr.map((p) => p.page), dpi, "img") : new Map();

const useVision = engineOpt !== "tesseract" && vision.isAvailable();
const useTesseract = engineOpt !== "vision" && tesseract.isAvailable();
const wantSecond = verifyMode !== "off" && useVision && useTesseract;

if (needOcr.length) {
  if (useVision) vision.ensureBuilt({ quiet: jsonOut });
  log(`  reading ${needOcr.length} page(s) with ${[useVision && "vision", wantSecond && "tesseract"].filter(Boolean).join(" + ")}…`);
}

const visionByPage = new Map();
if (useVision && needOcr.length) {
  const order = needOcr.map((p) => p.page);
  const res = vision.ocrImages(order.map((n) => rendered.get(n).path), { langs });
  order.forEach((n, i) => visionByPage.set(n, res[i]));
}

const tessByPage = new Map();
if (needOcr.length && (wantSecond || !useVision)) {
  for (const p of needOcr) {
    try {
      tessByPage.set(p.page, tesseract.ocrImage(rendered.get(p.page).path, { lang: tessLang }));
    } catch (e) {
      log(`  ! tesseract failed on page ${p.page}: ${e.message}`);
    }
  }
}

// Attach the pixel-space lines each page will actually be laid out from.
for (const p of pages) {
  const v = visionByPage.get(p.page);
  const t = tessByPage.get(p.page);
  const img = rendered.get(p.page);
  if (v || t) {
    p.source = "ocr";
    p.width = img?.width ?? p.width;
    p.height = img?.height ?? p.height;
    p.primaryLines = v?.lines ?? t?.lines ?? [];
    p.primaryEngine = v ? "vision" : "tesseract";
    p.secondaryLines = v && t ? t.lines : null;
    p.secondaryEngine = v && t ? "tesseract" : null;
  } else {
    p.source = "native";
    p.primaryLines = p.lines;
    p.primaryEngine = "pdf-text";
    p.secondaryLines = null;
    p.secondaryEngine = null;
  }
}

// ── 4. layout ───────────────────────────────────────────────────────────────
// Chrome detection is a whole-run property: a running head is a line that keeps
// reappearing in the same margin band. It cannot be decided one page at a time.
const chrome = findChrome(pages.map((p) => ({ ...p, lines: p.primaryLines })));
log(`  page chrome: ${chrome.size} repeating margin pattern(s)`);

for (const p of pages) {
  p.primary = readingFrom(p, p.primaryLines, p.primaryEngine, chrome);
  p.secondary = p.secondaryLines
    ? readingFrom(p, p.secondaryLines, p.secondaryEngine, chrome)
    : null;

  // Prefer Vision, but not blindly: if the second engine reads materially
  // better on this page, take it and record why.
  if (p.secondary) {
    const a = qualityScore(p.primary.text).score;
    const b = qualityScore(p.secondary.text).score;
    if (b > a + 0.15) {
      p.swapped = { from: p.primary.engine, to: p.secondary.engine, scores: [a, b] };
      const tmp = p.primary;
      p.primary = p.secondary;
      p.secondary = tmp;
    }

    // Restore line-opening markers the winner dropped and the loser caught.
    // Only ever runs when both engines read the same page in the same pixel
    // space, so the geometry comparison inside is meaningful.
    const fixed = reconcile(p.primary.lines, p.secondary.lines, {
      exclude: (line) => isChrome(line, p, chrome),
    });
    if (fixed.repairs.length) {
      p.repairs = fixed.repairs;
      p.primary = readingFrom(p, fixed.lines, p.primary.engine, chrome);
    }
    p.unmatched = unmatched(p.primary.lines, p.secondary.lines);
  }
}

// ── 5. verify ───────────────────────────────────────────────────────────────
const thresholds = {
  ...DEFAULTS,
  minAgreement: Number(arg("min-agreement", String(DEFAULTS.minAgreement))),
  minQuality: Number(arg("min-quality", String(DEFAULTS.minQuality))),
};

/**
 * Score a page against checks A, B and the provenance guard.
 *
 * Re-run after any swap of primary and secondary. Scoring once and then
 * changing which reading gets written leaves report.json describing text that
 * is not in all.txt — the checks have to describe the output, not a draft.
 */
function scorePage(p) {
  p.checks = [
    checkExtraction(p.primary, p),
    checkAgreement(p.primary, p.secondary, thresholds),
    checkQuality(p.primary, thresholds),
    checkProvenance(p.primary.text, p.primary.lines),
  ];
  p.verdict = verdict(p.checks);
}

for (const p of pages) scorePage(p);

// Check C — re-read only what the first two checks could not clear.
const flagged = pages.filter((p) => p.verdict !== "pass" && p.source === "ocr");
if (verifyMode !== "off" && flagged.length && useVision) {
  log(`  re-reading ${flagged.length} flagged page(s) at ${rereadDpi}dpi without language correction…`);
  const imgs = renderPages(flagged.map((p) => p.page), rereadDpi, "reread");
  const res = vision.ocrImages(flagged.map((p) => imgs.get(p.page).path), { langs, correction: false });
  flagged.forEach((p, i) => {
    const r = { ...res[i], page: p.page };
    const laid = layoutPage({ ...p, width: r.width, height: r.height, lines: r.lines }, chrome);
    const reread = { engine: "vision-reread", text: laid.text, lines: r.lines };
    const check = checkReread(p.primary, p.secondary, reread, thresholds);
    if (check.resolution === "prefer-secondary" && p.secondary) {
      p.swapped = { from: p.primary.engine, to: p.secondary.engine, by: "reread" };
      const tmp = p.primary;
      p.primary = p.secondary;
      p.secondary = tmp;
      scorePage(p); // the checks must describe the reading we are about to write
    }
    p.checks.push(check);
    p.verdict = verdict(p.checks);
  });
  if (!keepImages) rmSync(join(outdir, "reread"), { recursive: true, force: true });
}

const doc = verifyDocument(
  pages.map((p) => ({ page: p.page, text: p.primary.text })),
  { expectQuestions },
);

// ── 6. write ────────────────────────────────────────────────────────────────
mkdirSync(join(outdir, "pages"), { recursive: true });
const blocks = [];
for (const p of pages) {
  const block = `\n\n===== PAGE ${p.page} =====\n${p.primary.text}\n`;
  writeFileSync(join(outdir, "pages", `p${String(p.page).padStart(4, "0")}.txt`), block);
  blocks.push(block);
}
const allText = blocks.join("\n");
writeFileSync(join(outdir, "all.txt"), allText);

const report = {
  pdf,
  label,
  range: [start, end],
  dpi,
  verifyMode,
  generatedFrom: { vision: useVision, tesseract: useTesseract },
  thresholds,
  document: doc,
  summary: {
    pages: pages.length,
    native: pages.filter((p) => p.source === "native").length,
    ocr: pages.filter((p) => p.source === "ocr").length,
    pass: pages.filter((p) => p.verdict === "pass").length,
    review: pages.filter((p) => p.verdict === "review").length,
    fail: pages.filter((p) => p.verdict === "fail").length,
  },
  pages: pages.map((p) => ({
    page: p.page,
    source: p.source,
    engine: p.primary.engine,
    swapped: p.swapped ?? null,
    chars: p.primary.text.length,
    columns: p.primary.columns,
    droppedLines: p.primary.dropped.length,
    repairs: p.repairs ?? [],
    unmatchedFromSecondary: (p.unmatched ?? []).length,
    triage: p.triage,
    sampleMissed: p.sampleMissed ?? null,
    verdict: p.verdict,
    checks: p.checks,
  })),
};
writeFileSync(join(outdir, "report.json"), JSON.stringify(report, null, 2));
writeFileSync(
  join(outdir, "pages.json"),
  JSON.stringify(
    pages.map((p) => ({
      page: p.page,
      width: p.width,
      height: p.height,
      source: p.source,
      engine: p.primary.engine,
      text: p.primary.text,
      lines: p.primary.lines,
    })),
    null,
    2,
  ),
);

if (!keepImages) rmSync(join(outdir, "img"), { recursive: true, force: true });

// ── 7. report ───────────────────────────────────────────────────────────────
if (jsonOut) {
  process.stdout.write(JSON.stringify(report, null, 2));
} else {
  const s = report.summary;
  const repaired = pages.reduce((n, p) => n + (p.repairs?.length ?? 0), 0);
  if (repaired) log(`  repaired ${repaired} line marker(s) from the second engine`);
  console.log(`\nWrote ${join(outdir, "all.txt")} (${allText.length} chars, ${pages.length} pages)`);
  console.log(`  ${s.native} native · ${s.ocr} OCR · ${s.pass} pass · ${s.review} review · ${s.fail} fail`);
  if (doc.status !== "pass") {
    console.log(
      `  questions: ${doc.questionsFound} found${doc.range ? ` (${doc.range[0]}-${doc.range[1]})` : ""}` +
        `${doc.gaps.length ? `, gaps ${doc.gaps.join(",")}` : ""}` +
        `${doc.duplicates.length ? `, duplicates ${doc.duplicates.map((d) => d.number).join(",")}` : ""}` +
        `${doc.inversions ? `, ${doc.inversions} out-of-order` : ""}`,
    );
  }
  const bad = pages.filter((p) => p.verdict !== "pass");
  if (bad.length) {
    console.log(`\nPages needing a human (open with: open ${outdir}/pages/):`);
    for (const p of bad) {
      const why = p.checks
        .filter((c) => c.status === "flag" || c.status === "fail")
        .map((c) => `${c.name}${c.f1 !== undefined ? ` f1=${c.f1}` : ""}${c.score !== undefined ? ` q=${c.score}` : ""}${c.resolution ? ` ${c.resolution}` : ""}`)
        .join(", ");
      console.log(`  p${p.page} [${p.verdict}] ${why}`);
    }
  }
  console.log(`\nreport.json · pages.json alongside all.txt`);
}

if (strictLevel) {
  const blocking =
    strictLevel === "review"
      ? report.summary.fail + report.summary.review
      : report.summary.fail;
  if (blocking > 0 || doc.status !== "pass") process.exit(1);
}
