#!/usr/bin/env node
/**
 * OCR a scanned Cambridge PDF that embeds full-page images (often landscape).
 * Uses PyMuPDF via a small Python helper to extract the largest image per page,
 * rotates landscape → portrait, then tesseract (full page + dual-column).
 *
 *   node scripts/cambridge/ocr-scan-pdf.mjs \
 *     --pdf="/path/to.pdf" --start=98 --end=116 --label=trainer-t3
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
import {
  mkdirSync,
  readdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { tmpdir } from "node:os";

function arg(k, d) {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
}

const pdf = arg("pdf");
const start = parseInt(arg("start", "1"), 10);
const end = parseInt(arg("end", "1"), 10);
const label = arg("label", "ocr");
const mode = arg("mode", "full"); // full | dual

if (!pdf) {
  console.error("Need --pdf= --start= --end= --label=");
  process.exit(1);
}

const outdir = join(homedir(), "ocr-work", label);
mkdirSync(outdir, { recursive: true });

const py = `
import fitz, sys, json
from pathlib import Path
pdf, start, end, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), Path(sys.argv[4])
doc = fitz.open(pdf)
out.mkdir(parents=True, exist_ok=True)
meta = []
for i in range(start-1, min(end, doc.page_count)):
    page = doc[i]
    imgs = page.get_images(full=True)
    if not imgs:
        pix = page.get_pixmap(dpi=200)
        path = out / f"p{i+1:03d}.png"
        pix.save(str(path))
        meta.append({"page": i+1, "path": str(path), "w": pix.width, "h": pix.height})
        continue
    # pick largest by width*height
    best = None
    best_area = 0
    for im in imgs:
        xref = im[0]
        try:
            info = doc.extract_image(xref)
        except Exception:
            continue
        area = info["width"] * info["height"]
        if area > best_area:
            best_area = area
            best = info
    if not best:
        continue
    ext = best["ext"]
    raw = out / f"p{i+1:03d}-raw.{ext}"
    raw.write_bytes(best["image"])
    meta.append({
        "page": i+1,
        "path": str(raw),
        "w": best["width"],
        "h": best["height"],
    })
print(json.dumps(meta))
`;

const pyFile = join(tmpdir(), `ocr-extract-${label}.py`);
writeFileSync(pyFile, py);

console.log(`Extract pages ${start}-${end} from ${pdf} → ${outdir}`);
const metaRaw = execFileSync(
  "python3",
  [pyFile, pdf, String(start), String(end), outdir],
  { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 },
);
const meta = JSON.parse(metaRaw.trim().split("\n").pop());

const chunks = [];
for (const m of meta) {
  const page = m.page;
  const rotated = join(outdir, `p${String(page).padStart(3, "0")}.png`);
  // Landscape scans need 90° CW to become portrait (verified on this book)
  if (m.w > m.h) {
    execFileSync("magick", [m.path, "-rotate", "90", "-colorspace", "Gray", "-contrast-stretch", "2%x2%", rotated], {
      stdio: "pipe",
    });
  } else {
    execFileSync("magick", [m.path, "-colorspace", "Gray", "-contrast-stretch", "2%x2%", rotated], {
      stdio: "pipe",
    });
  }
  try {
    unlinkSync(m.path);
  } catch {}

  let pageText;
  if (mode === "dual") {
    const dim = execFileSync("identify", ["-format", "%w %h", rotated], { encoding: "utf8" }).trim();
    const [w, h] = dim.split(" ").map(Number);
    const half = Math.floor(w / 2) + 20;
    const L = join(outdir, `p${page}-L.jpg`);
    const R = join(outdir, `p${page}-R.jpg`);
    execFileSync("magick", [rotated, "-crop", `${half}x${h}+0+0`, "+repage", L], { stdio: "pipe" });
    execFileSync("magick", [rotated, "-crop", `${half}x${h}+${Math.floor(w / 2) - 20}+0`, "+repage", R], {
      stdio: "pipe",
    });
    const lBase = join(outdir, `p${page}-L`);
    const rBase = join(outdir, `p${page}-R`);
    execFileSync("tesseract", [L, lBase, "--psm", "6"], { stdio: "pipe" });
    execFileSync("tesseract", [R, rBase, "--psm", "6"], { stdio: "pipe" });
    const left = readFileSync(`${lBase}.txt`, "utf8");
    const right = readFileSync(`${rBase}.txt`, "utf8");
    pageText = `\n\n===== PAGE ${page} =====\n${left}\n---COL---\n${right}\n`;
    for (const f of [L, R, `${lBase}.txt`, `${rBase}.txt`]) {
      try {
        unlinkSync(f);
      } catch {}
    }
  } else {
    const base = join(outdir, `p${String(page).padStart(3, "0")}-ocr`);
    execFileSync("tesseract", [rotated, base, "--psm", "6"], { stdio: "pipe" });
    pageText = `\n\n===== PAGE ${page} =====\n${readFileSync(`${base}.txt`, "utf8")}\n`;
    try {
      unlinkSync(`${base}.txt`);
    } catch {}
  }

  writeFileSync(join(outdir, `p${String(page).padStart(3, "0")}.txt`), pageText);
  chunks.push(pageText);
  console.log(`  page ${page} ok (${pageText.length} chars)`);
  // keep rotated png for visual crop later; optional cleanup of huge files
}

const all = chunks.join("\n");
writeFileSync(join(outdir, "all.txt"), all);
console.log(`\nWrote ${outdir}/all.txt (${all.length} chars, ${meta.length} pages)`);
