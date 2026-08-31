/**
 * Tesseract engine adapter — the independent second opinion.
 *
 * Tesseract is no longer the primary reader (it invents words out of dotted
 * answer leaders, which is exactly the kind of error that silently corrupts a
 * gap-fill test). It stays in the pipeline because an error it shares with
 * Vision is far more likely to be real, and because a page where the two
 * disagree is precisely the page a human should look at.
 *
 * TSV output rather than plain text: it carries per-word confidence and
 * geometry, so its readings land in the same line record every other producer
 * uses and go through the same layout engine.
 */
import { execFileSync } from "node:child_process";

export function isAvailable() {
  try {
    execFileSync("tesseract", ["--version"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

/**
 * `--psm 3` (fully automatic segmentation) rather than the `--psm 6` the old
 * scripts used. psm 6 asserts "one uniform block of text", which is false for
 * every exam page — it is what forced the manual half-page cropping.
 */
export function ocrImage(path, { psm = "3", lang = "eng" } = {}) {
  const tsv = execFileSync(
    "tesseract",
    [path, "stdout", "--psm", psm, "-l", lang, "-c", "preserve_interword_spaces=1", "tsv"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
  );
  return parseTsv(tsv, path);
}

export function parseTsv(tsv, image = "") {
  const rows = tsv.split(/\r?\n/).filter(Boolean);
  const header = rows.shift()?.split("\t") ?? [];
  const col = Object.fromEntries(header.map((h, i) => [h, i]));
  const groups = new Map();
  let width = 0;
  let height = 0;

  for (const row of rows) {
    const f = row.split("\t");
    const level = Number(f[col.level]);
    if (level === 1) {
      // Page-level record carries the image dimensions.
      width = Number(f[col.left]) + Number(f[col.width]);
      height = Number(f[col.top]) + Number(f[col.height]);
      continue;
    }
    if (level !== 5) continue; // words only
    const text = (f[col.text] ?? "").trim();
    if (!text) continue;
    const conf = Number(f[col.conf]);
    if (!Number.isFinite(conf) || conf < 0) continue;
    const key = `${f[col.block_num]}/${f[col.par_num]}/${f[col.line_num]}`;
    const word = {
      text,
      conf: conf / 100,
      x: Number(f[col.left]),
      y: Number(f[col.top]),
      w: Number(f[col.width]),
      h: Number(f[col.height]),
    };
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(word);
  }

  const lines = [];
  for (const words of groups.values()) {
    if (!words.length) continue;
    words.sort((a, b) => a.x - b.x);
    const x = Math.min(...words.map((w) => w.x));
    const y = Math.min(...words.map((w) => w.y));
    const x1 = Math.max(...words.map((w) => w.x + w.w));
    const y1 = Math.max(...words.map((w) => w.y + w.h));
    lines.push({
      text: words.map((w) => w.text).join(" "),
      conf: words.reduce((s, w) => s + w.conf, 0) / words.length,
      x,
      y,
      w: x1 - x,
      h: y1 - y,
    });
  }
  lines.sort((a, b) => a.y - b.y || a.x - b.x);
  return { image, width, height, engine: "tesseract", lines };
}
