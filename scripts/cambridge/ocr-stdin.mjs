#!/usr/bin/env node
/**
 * OCR PDF pages via magick|tesseract stdin (workaround for broken tesseract file IO).
 *
 *   node scripts/cambridge/ocr-stdin.mjs --pdf=... --start=1 --end=50 --label=ee-t1 --dpi=180
 */

// DEPRECATED — superseded by scripts/cambridge/ocr-pdf.mjs (npm run cambridge:ocr).
// Measured against known-good text on a degraded scan, this script's defaults
// score 9.7% on reading order: it OCRs pages that already have a text layer and
// crops every page at width/2, which duplicates and interleaves single-column
// prose. The replacement scores 98.9% on the same pages. Kept only so old
// invocations in notes and transcripts still run.
console.error(
  "[deprecated] %s — use: npm run cambridge:ocr -- --pdf=… --start=N --end=M --label=…",
  import.meta.url.split("/").pop(),
);

import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync, unlinkSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

function arg(k, d) {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.split("=")[1] : d;
}

const pdf = arg("pdf");
const start = parseInt(arg("start", "1"), 10);
const end = parseInt(arg("end", "1"), 10);
const label = arg("label", "ocr");
const dpi = arg("dpi", "160");
const columns = arg("columns", "1") !== "0"; // split two-col when true

if (!pdf) {
  console.error("Need --pdf= --start= --end= --label=");
  process.exit(1);
}

const outdir = join(homedir(), "ocr-work", label);
mkdirSync(outdir, { recursive: true });

console.log(`OCR ${pdf} pages ${start}-${end} → ${outdir} @${dpi}dpi columns=${columns}`);
execFileSync(
  "pdftoppm",
  ["-f", String(start), "-l", String(end), "-png", "-r", dpi, pdf, join(outdir, "p")],
  { stdio: "inherit" },
);

function ocrImage(imgPath) {
  // magick → jpeg stdin → tesseract (file open is broken for tesseract on this host)
  const jpg = execFileSync(
    "magick",
    [imgPath, "-colorspace", "Gray", "-normalize", "-contrast-stretch", "2%x2%", "jpg:-"],
    { maxBuffer: 40 * 1024 * 1024 },
  );
  return execFileSync("tesseract", ["stdin", "stdout", "--psm", "6"], {
    input: jpg,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
}

const pngs = readdirSync(outdir)
  .filter((f) => f.startsWith("p-") && f.endsWith(".png"))
  .sort();

const chunks = [];
for (const png of pngs) {
  const full = join(outdir, png);
  const pageNum = png.match(/(\d+)/)?.[1] || png;
  let pageText = "";
  try {
    if (columns) {
      const dim = execFileSync("identify", ["-format", "%w %h", full], { encoding: "utf8" }).trim();
      const [w, h] = dim.split(" ").map(Number);
      const half = Math.floor(w / 2) + 20;
      const L = join(outdir, `${png}-L.jpg`);
      const R = join(outdir, `${png}-R.jpg`);
      execFileSync("magick", [
        full,
        "-crop",
        `${half}x${h}+0+0`,
        "+repage",
        "-colorspace",
        "Gray",
        "-normalize",
        L,
      ]);
      execFileSync("magick", [
        full,
        "-crop",
        `${half}x${h}+${Math.floor(w / 2) - 20}+0`,
        "+repage",
        "-colorspace",
        "Gray",
        "-normalize",
        R,
      ]);
      const left = ocrImage(L);
      const right = ocrImage(R);
      pageText = `${left}\n---COL---\n${right}`;
      for (const f of [L, R]) {
        try {
          unlinkSync(f);
        } catch {}
      }
    } else {
      pageText = ocrImage(full);
    }
  } catch (e) {
    pageText = `[OCR_ERROR: ${e.message}]`;
    console.error(`fail ${png}:`, e.message);
  }
  const block = `\n\n===== PAGE ${pageNum} =====\n${pageText}\n`;
  writeFileSync(join(outdir, `${png.replace(".png", "")}.txt`), block);
  chunks.push(block);
  console.log(`  ${png}: ${pageText.length} chars`);
  try {
    unlinkSync(full);
  } catch {}
}

const all = chunks.join("\n");
writeFileSync(join(outdir, "all.txt"), all);
console.log(`Wrote ${outdir}/all.txt (${all.length} chars, ${pngs.length} pages)`);
