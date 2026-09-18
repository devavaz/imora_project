// Inject per-section transcripts into road-to-ielts-listening test JSON.
//
// Each source "answer" PDF (listening_answerN_*.pdf) contains the full
// tapescript followed by an "Answers" key. We slice the tapescript into the
// four sections using the narrator markers ("Section N" ... "That is the end
// of section N") and write them onto listening[i].transcript.
//
// Usage:
//   node scripts/cambridge/road-to-ielts/inject-transcripts.mjs \
//     --src="/path/to/test practice" [--book=road-to-ielts-listening] [--test=1]

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, "../../..");

function arg(name, def) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : def;
}

const SRC = arg("src");
const BOOK = arg("book", "road-to-ielts-listening");
const ONLY_TEST = arg("test");
if (!SRC) {
  console.error("Missing --src=<folder with listening_answerN_*.pdf>");
  process.exit(1);
}

function pdfText(pdfPath) {
  return execFileSync("pdftotext", ["-layout", pdfPath, "-"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

// Collapse the layout dump into clean paragraphs and strip page furniture.
function clean(text) {
  return text
    .replace(/\f/g, "\n")
    .split("\n")
    .filter((l) => !/^\s*©/.test(l) && !/All rights reserved/i.test(l))
    .join("\n")
    .replace(/\[\s*\d+\s*seconds?\s*\]/gi, "")
    .replace(/\n\s*(Narrator|NARRATOR):\s*$/i, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Extract the four section transcripts from a full tapescript.
function splitSections(full) {
  // Cut the tapescript off before the answer-key block. Different PDFs head it
  // with "Answers", "ANSWERS", or "Section 1, Questions 1–10".
  const keyMarkers = [
    /\n\s*Answers\s*\n/i,
    /\n\s*Section\s*1\s*,\s*Questions/i,
    /\bAnswer\s*Key\b/i,
  ];
  let cut = full.length;
  for (const re of keyMarkers) {
    const m = full.search(re);
    if (m > 0) cut = Math.min(cut, m);
  }
  const script = full.slice(0, cut);
  const out = [];
  let prevEnd = 0;
  for (let n = 1; n <= 4; n++) {
    const endM = new RegExp(`That is the end of section ${n}\\b`, "i").exec(script);
    if (!endM) {
      out.push("");
      continue;
    }
    // Start: the "Section N" narrator cue if present *before* this end marker;
    // otherwise the point where the previous section ended (some scripts omit
    // the header for later parts).
    let start = script.slice(0, endM.index).search(new RegExp(`\\n\\s*Section ${n}\\b`, "i"));
    if (start < 0) start = prevEnd;
    out.push(clean(script.slice(start, endM.index)));
    prevEnd = endM.index + endM[0].length;
  }
  return out;
}

function findAnswerPdf(testNum) {
  const files = readdirSync(SRC);
  const hit = files.find((f) =>
    new RegExp(`listening_answer${testNum}(_|\\.)`, "i").test(f),
  );
  return hit ? join(SRC, hit) : null;
}

const bookDir = join(REPO, "src/data/cambridge/books", BOOK);
const tests = ONLY_TEST
  ? [Number(ONLY_TEST)]
  : JSON.parse(readFileSync(join(bookDir, "book.json"), "utf8")).testNumbers;

for (const t of tests) {
  const pdf = findAnswerPdf(t);
  const jsonPath = join(bookDir, `test-${t}.json`);
  if (!existsSync(jsonPath)) {
    console.log(`test-${t}: no test JSON yet — skipped`);
    continue;
  }
  if (!pdf) {
    console.log(`test-${t}: no answer PDF found — skipped`);
    continue;
  }
  const sections = splitSections(pdfText(pdf));
  const data = JSON.parse(readFileSync(jsonPath, "utf8"));
  let filled = 0;
  data.listening.forEach((sec, i) => {
    if (sections[i]) {
      sec.transcript = sections[i];
      filled++;
    }
  });
  writeFileSync(jsonPath, JSON.stringify(data, null, 2) + "\n");
  console.log(
    `test-${t}: ${filled}/4 transcripts injected (${sections
      .map((s) => `${Math.round(s.length / 100) / 10}k`)
      .join(", ")})`,
  );
}
