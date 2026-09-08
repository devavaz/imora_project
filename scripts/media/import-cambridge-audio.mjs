#!/usr/bin/env node
/**
 * Import Cambridge listening MP3s from /Users/avazbek/Desktop/tests/{1..19}
 * into public/cambridge/cambridge-N/test-T/listening-section-S.mp3
 *
 * Handles every naming convention found in the source folder.
 *
 *   node scripts/media/import-cambridge-audio.mjs
 *   node scripts/media/import-cambridge-audio.mjs --dry-run
 *   node scripts/media/import-cambridge-audio.mjs --only=7,8,9
 */

import { readdirSync, mkdirSync, copyFileSync, statSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(process.cwd());
const SRC_ROOT = "/Users/avazbek/Desktop/tests";
const OUT_ROOT = join(ROOT, "public", "cambridge");
const dryRun = process.argv.includes("--dry-run");
const onlyArg = (process.argv.find((a) => a.startsWith("--only=")) || "").split("=")[1];
const onlyBooks = onlyArg
  ? onlyArg.split(",").map((s) => parseInt(s.trim(), 10)).filter(Boolean)
  : null;

function listMp3(dir) {
  try {
    return readdirSync(dir)
      .filter((f) => /\.mp3$/i.test(f))
      .map((f) => ({ name: f, full: join(dir, f), size: statSync(join(dir, f)).size }));
  } catch {
    return [];
  }
}

/**
 * Parse source filename → { test, section } or null.
 * Book number is known from the folder.
 */
function parseMapping(bookNum, filename) {
  const n = filename;

  // Book 12 uses "Test 5..8" for academic tests 1..4
  if (bookNum === 12) {
    const m = n.match(/Test\s*([5-8])\s*Section\s*([1-4])/i);
    if (m) return { test: parseInt(m[1], 10) - 4, section: parseInt(m[2], 10) };
  }

  // Book 7: "01-AudioTrack 01.mp3" / "01-AudioTrack 01 (2).mp3"
  // Tracks 1-4 = T1 S1-4, 5-8 = T2 S1-4; "(2)" variants = T3/T4
  if (bookNum === 7) {
    const m = n.match(/(\d{2})-AudioTrack\s*(\d{2})(\s*\(2\))?/i);
    if (m) {
      const track = parseInt(m[2], 10); // 1..8
      const isAlt = Boolean(m[3]);
      if (track >= 1 && track <= 4) {
        return { test: isAlt ? 3 : 1, section: track };
      }
      if (track >= 5 && track <= 8) {
        return { test: isAlt ? 4 : 2, section: track - 4 };
      }
    }
  }

  // Book 8: "Track 01.mp3" / "Track 01 (2).mp3" — same mapping as book 7
  if (bookNum === 8) {
    const m = n.match(/Track\s*(\d{2})(\s*\(2\))?/i);
    if (m) {
      const track = parseInt(m[1], 10);
      const isAlt = Boolean(m[2]);
      if (track >= 1 && track <= 4) {
        return { test: isAlt ? 3 : 1, section: track };
      }
      if (track >= 5 && track <= 8) {
        return { test: isAlt ? 4 : 2, section: track - 4 };
      }
    }
  }

  // Book 14: C14T1S1.mp3
  {
    const m = n.match(/C\d+T(\d)S(\d)/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  // Book 15: IELTS15_test1_audio1.mp3
  {
    const m = n.match(/IELTS\d+_test(\d)_audio(\d)/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  // Book 11: IELTS11_Test1_Section1.mp3
  {
    const m = n.match(/IELTS\d+_Test(\d)_Section(\d)/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  // Book 10: IELTS 10 Test 1 Section 1.mp3
  {
    const m = n.match(/IELTS\s*\d+\s*Test\s*(\d)\s*Section\s*(\d)/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  // Book 13: IELTS13-Test 1, Section 2.mp3 / IELTS13-Test 1,Section-1.mp3 / IELTS13-Tests 3, Section 1.mp3
  {
    const m = n.match(/IELTS\d+-Tests?\s*(\d)\s*,\s*Section[-\s]*(\d)/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  // Book 6: Test1-s1.mp3
  {
    const m = n.match(/^Test(\d)-s(\d)\.mp3$/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  // Book 9: Test1,Part1.mp3
  {
    const m = n.match(/^Test(\d),Part(\d)\.mp3$/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  // Books 16-19: Test 1 Part 1.mp3
  {
    const m = n.match(/^Test\s*(\d)\s*Part\s*(\d)\.mp3$/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  // Books 1-2: Test 1 - Section 1.mp3 / Test 1 - Section 3 (2).mp3
  {
    const m = n.match(/Test\s*(\d)\s*-\s*Section\s*(\d)(?:\s*\(\d+\))?\.mp3$/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  // Books 3-5: TEST 2 - part 1.mp3 / test1 section 1.mp3 / test 1 section 3.mp3
  {
    const m = n.match(/TEST\s*(\d)\s*-\s*part\s*(\d)\.mp3$/i);
    if (m) return { test: +m[1], section: +m[2] };
  }
  {
    const m = n.match(/test\s*(\d)\s*section\s*(\d)\.mp3$/i);
    if (m) return { test: +m[1], section: +m[2] };
  }

  return null;
}

let copied = 0;
let skipped = 0;
let unmapped = 0;
const coverage = {};

const books = onlyBooks || Array.from({ length: 19 }, (_, i) => i + 1);

for (const bookNum of books) {
  const srcDir = join(SRC_ROOT, String(bookNum));
  const files = listMp3(srcDir);
  if (!files.length) {
    console.warn(`⚠ book ${bookNum}: no mp3s in ${srcDir}`);
    continue;
  }

  const bookId = `cambridge-${bookNum}`;
  coverage[bookId] = coverage[bookId] || {};

  // Prefer larger file when two map to same slot (dedupe)
  const slots = new Map(); // key "t-s" → { file, size }

  for (const f of files) {
    const mapped = parseMapping(bookNum, f.name);
    if (!mapped) {
      console.warn(`  ? unmapped: book ${bookNum} / ${f.name}`);
      unmapped++;
      continue;
    }
    const { test, section } = mapped;
    if (test < 1 || test > 4 || section < 1 || section > 4) {
      console.warn(`  ? out of range: book ${bookNum} / ${f.name} → T${test}S${section}`);
      unmapped++;
      continue;
    }
    const key = `${test}-${section}`;
    const prev = slots.get(key);
    if (!prev || f.size > prev.size) {
      slots.set(key, f);
    }
  }

  for (const [key, f] of slots) {
    const [test, section] = key.split("-").map(Number);
    const destDir = join(OUT_ROOT, bookId, `test-${test}`);
    const dest = join(destDir, `listening-section-${section}.mp3`);

    coverage[bookId][key] = true;

    if (existsSync(dest) && statSync(dest).size === f.size) {
      skipped++;
      continue;
    }

    if (dryRun) {
      console.log(`[dry] ${f.full} → ${dest}`);
    } else {
      mkdirSync(destDir, { recursive: true });
      copyFileSync(f.full, dest);
    }
    copied++;
  }
}

console.log("\n── Coverage ──");
for (const bookNum of books) {
  const bookId = `cambridge-${bookNum}`;
  const c = coverage[bookId] || {};
  const parts = [1, 2, 3, 4].map((t) => {
    const secs = [1, 2, 3, 4].filter((s) => c[`${t}-${s}`]);
    return secs.length === 4 ? `T${t}:✓` : `T${t}:${secs.join("") || "—"}`;
  });
  const total = Object.keys(c).length;
  console.log(`${bookId.padEnd(14)} ${String(total).padStart(2)}/16  ${parts.join("  ")}`);
}

console.log(
  `\n${dryRun ? "DRY-RUN " : ""}done: copied=${copied} skipped_same=${skipped} unmapped=${unmapped}`,
);
