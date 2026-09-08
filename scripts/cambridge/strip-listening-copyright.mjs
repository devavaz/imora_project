/**
 * Strip publisher copyright intros from Cambridge listening tests.
 *
 * 1. Sets `audioStartOffsetSec` on sections whose audio starts with a
 *    publisher copyright blurb ("This recording is copyright", book title,
 *    CD/Test announcement). The player seeks past this so students never hear
 *    it — the real IELTS intro + dialogue are untouched.
 * 2. Removes the matching boilerplate from `transcript` text so review mode
 *    doesn't show it either.
 *
 * Offsets were measured with Whisper (word timestamps) to the first
 * "You will hear…" / "Section N" of the real test. Re-measure with:
 *   ffmpeg -t 30 -i <mp3> -ar 16000 -ac 1 /tmp/x.wav
 *   whisper /tmp/x.wav --model base --word_timestamps True
 *
 * Usage:
 *   node scripts/cambridge/strip-listening-copyright.mjs           # write changes
 *   node scripts/cambridge/strip-listening-copyright.mjs --dry-run # preview only
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const dryRun = process.argv.includes("--dry-run");
const booksRoot = "src/data/cambridge/books";

/**
 * audioUrl → seconds to skip (start of real IELTS intro).
 * Only section-1 (or full-test) files that open with a copyright blurb.
 */
const OFFSET_BY_AUDIO = {
  "/cambridge/cambridge-1/test-1/listening-section-1.mp3": 18.1,
  "/cambridge/cambridge-1/test-3/listening-section-1.mp3": 19.1,
  "/cambridge/cambridge-3/test-1/listening-section-1.mp3": 17.5,
  "/cambridge/cambridge-3/test-3/listening-section-1.mp3": 16.7,
  "/cambridge/cambridge-4/test-1/listening-section-1.mp3": 19.0,
  "/cambridge/cambridge-4/test-3/listening-section-1.mp3": 18.8,
  "/cambridge/cambridge-5/test-3/listening-section-1.mp3": 19.9,
  "/cambridge/cambridge-9/test-1/listening-section-1.mp3": 22.8,
  "/cambridge/cambridge-10/test-1/listening-section-1.mp3": 18.9,
  "/cambridge/cambridge-10/test-3/listening-section-1.mp3": 19.9,
  "/cambridge/cambridge-11/test-1/listening-section-1.mp3": 26.1,
  "/cambridge/cambridge-11/test-3/listening-section-1.mp3": 25.1,
  "/cambridge/gold-1/test-14/listening-section-1.mp3": 12.2,
  "/cambridge/zim-1/test-1/listening.mp3": 10.7,
  "/cambridge/zim-1/test-2/listening.mp3": 7.8,
  "/cambridge/zim-1/test-3/listening.mp3": 11.9,
  "/cambridge/zim-1/test-4/listening.mp3": 12.2,
  "/cambridge/zim-1/test-5/listening.mp3": 10.5,
};

/**
 * Remove publisher copyright boilerplate from the start of a transcript.
 * Keeps the real IELTS narrator intro from "You will hear…" / "You will now hear…"
 * / "Section N" onward.
 */
function stripCopyrightTranscript(text) {
  if (!text || !/this recording is copyright/i.test(text)) return text;

  // Prefer cutting at the standard test intro.
  const introRe = /You will (?:now )?hear|You'?ll hear/i;
  const introMatch = introRe.exec(text);
  if (introMatch) {
    const idx = introMatch.index;
    const before = text.slice(0, idx);
    // Same line as "Narrator:" → keep the label.
    const lastNarrator = before.lastIndexOf("Narrator:");
    if (lastNarrator !== -1 && !before.slice(lastNarrator).includes("\n")) {
      return (`Narrator: ${text.slice(idx)}`).replace(/^\s+/, "");
    }
    const lineStart = text.lastIndexOf("\n", idx - 1) + 1;
    return text.slice(lineStart).replace(/^\s+/, "");
  }

  // Zim-style: copyright then "Section 1." without full "You will hear" in that sentence.
  const sectionRe = /(?:^|\n)((?:Narrator:\s*)?Section\s+\d+)/i;
  const sectionMatch = sectionRe.exec(text);
  if (sectionMatch) {
    return text.slice(sectionMatch.index).replace(/^\n+/, "");
  }

  // Last resort: drop only the copyright sentence.
  return text
    .replace(/\s*This recording is copyright\.?\s*/gi, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function processTestFile(filePath) {
  const raw = readFileSync(filePath, "utf8");
  const test = JSON.parse(raw);
  if (!Array.isArray(test.listening)) return { changed: false };

  let changed = false;
  const notes = [];

  test.listening = test.listening.map((section) => {
    const next = { ...section };
    const url = section.audioUrl || "";
    const offset = OFFSET_BY_AUDIO[url];
    const hadCopyright = /this recording is copyright/i.test(section.transcript || "");

    if (typeof offset === "number" && offset > 0) {
      // Shared full-test MP3s (zim) carry the copyright only at t=0; apply
      // the offset to every section that reuses that file so a restart from
      // section 2/3/4 also skips the blurb. Per-section MP3s only need it on s1.
      const isSharedFullTest = /\/listening\.mp3$/i.test(url);
      if (section.number === 1 || isSharedFullTest || hadCopyright) {
        if (next.audioStartOffsetSec !== offset) {
          next.audioStartOffsetSec = offset;
          changed = true;
          notes.push(`s${section.number}: offset ${offset}s`);
        }
      }
    }

    if (hadCopyright) {
      const cleaned = stripCopyrightTranscript(section.transcript);
      if (cleaned !== section.transcript) {
        next.transcript = cleaned;
        changed = true;
        notes.push(`s${section.number}: transcript cleaned`);
      }
    }

    return next;
  });

  if (changed && !dryRun) {
    writeFileSync(filePath, `${JSON.stringify(test, null, 2)}\n`);
  }
  return { changed, notes };
}

// Walk all books
let filesChanged = 0;
let filesScanned = 0;
for (const book of readdirSync(booksRoot).sort()) {
  const dir = join(booksRoot, book);
  if (!statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir).filter((x) => /^test-\d+\.json$/.test(x)).sort()) {
    const path = join(dir, f);
    filesScanned++;
    const { changed, notes } = processTestFile(path);
    if (changed) {
      filesChanged++;
      console.log(`${dryRun ? "[dry] " : ""}${book}/${f}`);
      for (const n of notes || []) console.log(`  · ${n}`);
    }
  }
}

console.log(
  `\n${dryRun ? "Would update" : "Updated"} ${filesChanged}/${filesScanned} test files.` +
    (dryRun ? " Re-run without --dry-run to write." : " Seed Firestore to publish."),
);
