#!/usr/bin/env node
/**
 * OCR Cambridge book PDF page ranges into ~/ocr-work/<label>/all.txt
 * Column-split for better reading order on two-column pages.
 *
 *   node scripts/cambridge/ocr-test-pages.mjs --pdf=... --start=10 --end=35 --label=c9-t1
 */
import { execFileSync, execSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync, readFileSync, unlinkSync, existsSync } from "node:fs";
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
const dpi = arg("dpi", "180");

if (!pdf) {
  console.error("Need --pdf= --start= --end= --label=");
  process.exit(1);
}

const outdir = join(homedir(), "ocr-work", label);
mkdirSync(outdir, { recursive: true });

console.log(`OCR ${pdf} pages ${start}-${end} → ${outdir} @${dpi}dpi`);
execFileSync(
  "pdftoppm",
  ["-f", String(start), "-l", String(end), "-png", "-r", dpi, pdf, join(outdir, "p")],
  { stdio: "inherit" },
);

const pngs = readdirSync(outdir)
  .filter((f) => f.startsWith("p") && f.endsWith(".png"))
  .sort();

const chunks = [];
for (const png of pngs) {
  const base = png.replace(/\.png$/, "");
  const full = join(outdir, png);
  // Get dimensions
  const dim = execFileSync("identify", ["-format", "%w %h", full], { encoding: "utf8" }).trim();
  const [w, h] = dim.split(" ").map(Number);
  const half = Math.floor(w / 2) + 15;
  const L = join(outdir, `${base}-L.jpg`);
  const R = join(outdir, `${base}-R.jpg`);
  execFileSync("magick", [full, "-crop", `${half}x${h}+0+0`, "+repage", "-colorspace", "Gray", L]);
  execFileSync("magick", [
    full,
    "-crop",
    `${half}x${h}+${Math.floor(w / 2) - 15}+0`,
    "+repage",
    "-colorspace",
    "Gray",
    R,
  ]);
  const lTxt = join(outdir, `${base}-L`);
  const rTxt = join(outdir, `${base}-R`);
  execFileSync("tesseract", [L, lTxt, "--psm", "6"], { stdio: "pipe" });
  execFileSync("tesseract", [R, rTxt, "--psm", "6"], { stdio: "pipe" });
  const left = readFileSync(`${lTxt}.txt`, "utf8");
  const right = readFileSync(`${rTxt}.txt`, "utf8");
  const pageText = `\n\n===== PAGE ${base} =====\n${left}\n---COL---\n${right}\n`;
  writeFileSync(join(outdir, `${base}.txt`), pageText);
  chunks.push(pageText);
  // cleanup images
  for (const f of [full, L, R]) {
    try {
      unlinkSync(f);
    } catch {}
  }
}

const all = chunks.join("\n");
writeFileSync(join(outdir, "all.txt"), all);
console.log(`Wrote ${outdir}/all.txt (${all.length} chars, ${pngs.length} pages)`);
