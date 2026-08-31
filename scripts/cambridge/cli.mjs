#!/usr/bin/env node
/**
 * Cambridge IELTS import CLI — validate / normalize / scaffold / extract-text / seed.
 *
 *   node scripts/cambridge/cli.mjs <command> [options]
 *
 * Commands:
 *   validate      Strict quality gate on test JSON
 *   normalize     Fix types, blanks, aliases in place
 *   scaffold      Create empty book/test skeletons
 *   extract-text  pdftotext wrapper (+ optional layout)
 *   ocr           Verified PDF → text (triage + dual engine + three checks)
 *   ocr-benchmark Score an extraction against known-good text
 *   audit         Find OCR garbage already shipped in book JSON
 *   verify-keys   Stored answers vs the key printed in the source PDF
 *   verify-content Stored text vs the source OCR
 *   gen-index     Rebuild the /tests hub catalogue index
 *   structure-all Structure all tests from OCR (reading/listening)
 *   seed          Push book JSON → Firestore
 *   check-tools   Verify poppler / tesseract / etc.
 *
 * Examples:
 *   node scripts/cambridge/cli.mjs validate --book=cambridge-18
 *   node scripts/cambridge/cli.mjs validate --book=cambridge-12 --test=1 --json
 *   node scripts/cambridge/cli.mjs normalize --book=cambridge-12 --write
 *   node scripts/cambridge/cli.mjs scaffold --book=cambridge-20 --title="Cambridge IELTS 20 Academic" --year=2025
 *   node scripts/cambridge/cli.mjs extract-text --pdf=~/Desktop/tests/18/book.pdf --out=/tmp/c18
 *   node scripts/cambridge/cli.mjs seed --book=cambridge-18
 *   node scripts/cambridge/cli.mjs check-tools
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, join, basename } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { booksRoot } from "./lib/schema.mjs";
import { validateTest, formatReport } from "./lib/validate.mjs";
import { normalizeTest } from "./lib/normalize.mjs";
import { scaffoldTest, scaffoldBook } from "./lib/scaffold.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");

function arg(name, fallback = undefined) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (hit) return hit.slice(name.length + 3);
  if (process.argv.includes(`--${name}`)) return true;
  return fallback;
}

function expand(p) {
  if (!p) return p;
  if (p.startsWith("~/")) return join(homedir(), p.slice(2));
  return resolve(p);
}

function listTestFiles({ book, test }) {
  const base = booksRoot(ROOT);
  const files = [];
  if (book) {
    const dir = join(base, book);
    if (!existsSync(dir)) {
      console.error(`No book dir: ${dir}`);
      process.exit(1);
    }
    const tests = test
      ? [`test-${test}.json`]
      : readdirSync(dir).filter((f) => /^test-\d+\.json$/.test(f)).sort();
    for (const f of tests) {
      const fp = join(dir, f);
      if (existsSync(fp)) files.push(fp);
      else console.error(`Missing ${fp}`);
    }
  } else {
    // all books
    for (const b of readdirSync(base).sort()) {
      const dir = join(base, b);
      try {
        for (const f of readdirSync(dir).filter((x) => /^test-\d+\.json$/.test(x))) {
          files.push(join(dir, f));
        }
      } catch {
        /* skip */
      }
    }
  }
  return files;
}

// ─── commands ───────────────────────────────────────────────────────────────

function cmdValidate() {
  const book = arg("book");
  const test = arg("test");
  const asJson = !!arg("json");
  const noAnswers = !!arg("no-answers");
  const files = listTestFiles({ book, test });
  if (!files.length) {
    console.error("No test files found.");
    process.exit(1);
  }

  let totalErr = 0;
  let totalWarn = 0;
  let failed = 0;
  const results = [];

  for (const fp of files) {
    const label = fp.replace(ROOT + "/", "");
    let data;
    try {
      data = JSON.parse(readFileSync(fp, "utf8"));
    } catch (e) {
      console.error(`✗ ${label} — invalid JSON: ${e.message}`);
      failed++;
      totalErr++;
      continue;
    }
    const result = validateTest(data, { strictAnswers: !noAnswers });
    totalErr += result.errors;
    totalWarn += result.warnings;
    if (!result.ok) failed++;
    results.push({ file: label, ...result });
    if (!asJson) console.log(formatReport(label, result));
  }

  if (asJson) {
    console.log(JSON.stringify({ failed, totalErr, totalWarn, results }, null, 2));
  } else {
    console.log(
      `\nSummary: ${files.length} file(s) · ${failed} failed · ${totalErr} error(s) · ${totalWarn} warning(s)`,
    );
  }
  process.exit(failed > 0 ? 1 : 0);
}

function cmdNormalize() {
  const book = arg("book");
  const test = arg("test");
  const write = !!arg("write");
  const files = listTestFiles({ book, test });
  if (!files.length) {
    console.error("No test files found.");
    process.exit(1);
  }

  let changedFiles = 0;
  for (const fp of files) {
    const label = fp.replace(ROOT + "/", "");
    const data = JSON.parse(readFileSync(fp, "utf8"));
    const bookId = basename(resolve(fp, ".."));
    const m = basename(fp).match(/test-(\d+)/);
    const testNumber = m ? Number(m[1]) : undefined;
    const { test: next, changes } = normalizeTest(data, { bookId, testNumber });
    if (!changes.length) {
      console.log(`· ${label} — already clean`);
      continue;
    }
    changedFiles++;
    console.log(`✎ ${label} — ${changes.length} change(s)`);
    for (const c of changes.slice(0, 20)) console.log(`    · ${c}`);
    if (changes.length > 20) console.log(`    · … +${changes.length - 20} more`);
    if (write) {
      writeFileSync(fp, JSON.stringify(next, null, 2) + "\n");
      console.log(`    wrote ${label}`);
    }
  }
  if (!write && changedFiles) {
    console.log(`\nDry-run only. Re-run with --write to apply ${changedFiles} file(s).`);
  }
}

function cmdScaffold() {
  const book = arg("book");
  if (!book) {
    console.error("Need --book=cambridge-N");
    process.exit(1);
  }
  const title = arg("title", book);
  const year = Number(arg("year", new Date().getFullYear()));
  const testsArg = arg("tests", "1-4");
  let testNums = [1, 2, 3, 4];
  if (/^\d-\d$/.test(testsArg)) {
    const [a, b] = testsArg.split("-").map(Number);
    testNums = [];
    for (let i = a; i <= b; i++) testNums.push(i);
  } else if (/^\d(,\d)*$/.test(testsArg)) {
    testNums = testsArg.split(",").map(Number);
  }

  const dir = join(booksRoot(ROOT), book);
  mkdirSync(dir, { recursive: true });
  const force = !!arg("force");

  const bookPath = join(dir, "book.json");
  if (!existsSync(bookPath) || force) {
    writeFileSync(
      bookPath,
      JSON.stringify(scaffoldBook(book, title, year, testNums), null, 2) + "\n",
    );
    console.log(`✓ ${bookPath.replace(ROOT + "/", "")}`);
  } else {
    console.log(`· book.json exists (use --force to overwrite)`);
  }

  for (const n of testNums) {
    const fp = join(dir, `test-${n}.json`);
    if (existsSync(fp) && !force) {
      console.log(`· test-${n}.json exists (use --force to overwrite)`);
      continue;
    }
    writeFileSync(fp, JSON.stringify(scaffoldTest(book, n), null, 2) + "\n");
    console.log(`✓ ${fp.replace(ROOT + "/", "")}`);
  }

  // public asset dirs
  for (const n of testNums) {
    const pub = join(ROOT, "public/cambridge", book, `test-${n}`);
    mkdirSync(pub, { recursive: true });
  }
  console.log(`✓ public/cambridge/${book}/test-{${testNums.join(",")}}/`);
}

function cmdExtractText() {
  const pdf = expand(arg("pdf"));
  if (!pdf || !existsSync(pdf)) {
    console.error("Need --pdf=/path/to/book.pdf");
    process.exit(1);
  }
  const outDir = expand(arg("out", `/tmp/cambridge-text-${basename(pdf, ".pdf")}`));
  mkdirSync(outDir, { recursive: true });

  const plain = join(outDir, "raw.txt");
  const layout = join(outDir, "layout.txt");

  const which = spawnSync("which", ["pdftotext"], { encoding: "utf8" });
  if (which.status !== 0) {
    console.error("pdftotext not found. Install: brew install poppler");
    process.exit(1);
  }

  console.log(`Extracting text from ${pdf} → ${outDir}`);
  let r = spawnSync("pdftotext", ["-enc", "UTF-8", pdf, plain], { encoding: "utf8" });
  if (r.status !== 0) {
    console.error(r.stderr || "pdftotext failed");
    process.exit(1);
  }
  r = spawnSync("pdftotext", ["-layout", "-enc", "UTF-8", pdf, layout], {
    encoding: "utf8",
  });
  if (r.status !== 0) {
    console.error(r.stderr || "pdftotext -layout failed");
    process.exit(1);
  }

  // Page count via pdfinfo if available
  let pages = "?";
  const info = spawnSync("pdfinfo", [pdf], { encoding: "utf8" });
  if (info.status === 0) {
    const m = info.stdout.match(/Pages:\s+(\d+)/);
    if (m) pages = m[1];
  }

  // Fonts sample
  const fonts = spawnSync("pdffonts", [pdf], { encoding: "utf8" });
  if (fonts.status === 0) {
    writeFileSync(join(outDir, "fonts.txt"), fonts.stdout);
  }

  const meta = {
    pdf,
    pages,
    plain,
    layout,
    charsPlain: readFileSync(plain, "utf8").length,
    charsLayout: readFileSync(layout, "utf8").length,
    extractedAt: new Date().toISOString(),
  };
  writeFileSync(join(outDir, "meta.json"), JSON.stringify(meta, null, 2) + "\n");
  console.log(JSON.stringify(meta, null, 2));
  console.log(`\nNext: OCR low-quality pages if needed, then structure into test JSON.`);
  console.log(`  npm run cambridge:ocr -- --pdf=… --start=N --end=M --label=…`);
  console.log(`  node scripts/cambridge/structure-from-ocr.mjs --book=… --test=… --ocr=…`);
}

function passthroughTo(relPath) {
  const script = join(ROOT, relPath);
  const args = process.argv.slice(3);
  console.log(`$ node ${relPath} ${args.join(" ")}`);
  const r = spawnSync(process.execPath, [script, ...args], { cwd: ROOT, stdio: "inherit" });
  process.exit(r.status ?? 1);
}

function cmdOcr() {
  passthroughTo("scripts/cambridge/ocr-pdf.mjs");
}

function cmdOcrBenchmark() {
  passthroughTo("scripts/cambridge/ocr/benchmark.mjs");
}

function cmdAudit() {
  passthroughTo("scripts/cambridge/audit-text-quality.mjs");
}

function cmdVerifyKeys() {
  passthroughTo("scripts/cambridge/verify-answer-keys.mjs");
}

function cmdVerifyContent() {
  passthroughTo("scripts/cambridge/verify-content.mjs");
}

function cmdGenIndex() {
  passthroughTo("scripts/cambridge/gen-catalog-index.mjs");
}

function cmdStructureAll() {
  const script = join(ROOT, "scripts/cambridge/structure-all.mjs");
  const passthrough = process.argv.slice(3);
  console.log(`$ node scripts/cambridge/structure-all.mjs ${passthrough.join(" ")}`);
  const r = spawnSync(process.execPath, [script, ...passthrough], {
    cwd: ROOT,
    stdio: "inherit",
  });
  process.exit(r.status ?? 1);
}

function cmdPatchReading() {
  const script = join(ROOT, "scripts/cambridge/patch-reading-from-ocr.mjs");
  const passthrough = process.argv.slice(3);
  console.log(`$ node scripts/cambridge/patch-reading-from-ocr.mjs ${passthrough.join(" ")}`);
  const r = spawnSync(process.execPath, [script, ...passthrough], {
    cwd: ROOT,
    stdio: "inherit",
  });
  process.exit(r.status ?? 1);
}

function cmdSeed() {
  const book = arg("book");
  const dry = !!arg("dry-run");
  // Production gate: refuse seed if any passage is placeholder/thin
  if (book && !dry) {
    const files = listTestFiles({ book, test: arg("test") });
    let blocked = 0;
    for (const fp of files) {
      const data = JSON.parse(readFileSync(fp, "utf8"));
      const result = validateTest(data, { strictAnswers: true });
      const blockers = result.issues.filter(
        (i) =>
          i.severity === "error" &&
          [
            "passage_placeholder",
            "thin_passage",
            "passage_guide_contamination",
            "passage_ocr_garbage",
            "choices_wordbank",
            "choices_placeholder",
            "context_bare_blanks",
            "context_empty",
            "stub_prompt",
            "mcq_options",
            "mcq_placeholder_options",
            "choices_pool",
            "items_count",
            "paragraphs",
            "paragraphs_empty",
            "title_generic",
            "answer_missing",
            "q_count",
            "q_missing",
            "audio",
          ].includes(i.code),
      );
      if (blockers.length) {
        blocked++;
        console.error(`✗ refuse seed: ${fp.replace(ROOT + "/", "")}`);
        for (const b of blockers.slice(0, 8)) {
          console.error(`    [${b.code}] ${b.path}: ${b.message}`);
        }
      }
    }
    if (blocked) {
      console.error(
        `\nSeed blocked for ${blocked} test(s). Fix reading + listening quality (not just answers), then re-validate.`,
      );
      console.error(
        `  Reading: npm run cambridge:structure-all -- --book=${book} --ocr-dir=… --only-incomplete --force-reading`,
      );
      console.error(
        `  Listening: labeled note/form/table contexts (never bare 1_____ lines); real MCQ options + matching choices; no "note N"/"item N" stubs.`,
      );
      process.exit(1);
    }
  }
  const args = ["scripts/seed-firestore.mjs", "--only=cambridge"];
  if (book) args.push(`--books=${book}`);
  if (dry) args.push("--dry-run");
  console.log(`$ node ${args.join(" ")}`);
  const r = spawnSync("node", args, { cwd: ROOT, stdio: "inherit" });
  process.exit(r.status ?? 1);
}

function cmdCheckTools() {
  const tools = [
    ["pdftotext", ["-v"]],
    ["pdfinfo", ["-v"]],
    ["pdffonts", ["-v"]],
    ["pdftoppm", ["-v"]],
    ["tesseract", ["--version"]],
    ["magick", ["-version"]],
    ["ffmpeg", ["-version"]],
    ["swiftc", ["--version"]], // builds the Apple Vision OCR helper
    ["python3", ["--version"]],
  ];
  let missing = 0;
  for (const [bin, args] of tools) {
    const r = spawnSync(bin, args, { encoding: "utf8" });
    // many print version to stderr
    const ok = r.status === 0 || (r.stderr || r.stdout || "").length > 0;
    // spawn fails with status null / error if not found
    if (r.error && r.error.code === "ENOENT") {
      console.log(`✗ ${bin} — not installed`);
      missing++;
    } else {
      const line = ((r.stdout || r.stderr || "").split("\n")[0] || "ok").slice(0, 80);
      console.log(`✓ ${bin} — ${line}`);
    }
  }
  const pymupdf = spawnSync("python3", ["-c", "import fitz"], { encoding: "utf8" });
  if (pymupdf.status === 0) {
    console.log("✓ pymupdf — page triage + rendering");
  } else {
    console.log("✗ pymupdf — not installed (pip install pymupdf)");
    missing++;
  }

  if (missing) {
    console.log(`\nInstall missing tools (macOS):`);
    console.log(`  brew install poppler tesseract imagemagick ffmpeg`);
    console.log(`  pip install pymupdf`);
    console.log(`  swiftc ships with the Xcode command line tools: xcode-select --install`);
    process.exit(1);
  }
  console.log("\nAll tools present.");
}

// ─── main ───────────────────────────────────────────────────────────────────

const cmd = process.argv[2];
const help = `
Cambridge import CLI

Usage:
  node scripts/cambridge/cli.mjs <command> [options]

Commands:
  validate       Quality gate on test JSON
                 --book=cambridge-N  --test=1  --json  --no-answers
  normalize      Fix types / blanks / aliases
                 --book=  --test=  --write
  scaffold       Empty book + tests
                 --book=  --title=  --year=  --tests=1-4  --force
  extract-text   pdftotext plain + layout
                 --pdf=  --out=
  ocr            Verified PDF → text (triage, Vision + Tesseract, 3 checks)
                 --pdf=  --start=  --end=  --label=  --dpi=300
                 --verify=off|sample|full  --json  --engine=auto
                 --strict (fail on unresolved) | --strict=review (also on flagged)
  ocr-benchmark  Score an extraction against known-good text
                 --truth=<all.txt>  --candidate=<all.txt>  --json
  audit          Find OCR garbage already shipped in book JSON
                 --book=  --threshold=0.85  --fail-below=0.80  --json
  verify-keys    Compare stored answers against the key printed in the PDF
                 --book=  --pdf=  --pages=A-B  [--test-offset=N]  --json
  verify-content Check stored passages/stems/transcripts appear in the source
                 --books=10-19  --threshold=0.9  --json
  gen-index      Rebuild the /tests hub index (also runs on every build)
  structure-all  Prep ALL tests for agent structure (no Gemini / no API keys)
                 --book=  --ocr-dir=  --tests=1-6  --section=reading
                 --only-incomplete  --patch-reading  --ocr-map=1:path,2:path
  patch-reading  Deterministic reading body patch from OCR (no LLM)
                 --book=  --tests=1-6  --ocr-dir=  |  --test=N --ocr=path
  seed           Firestore seed (refuses thin/placeholder passages)
                 --book=  --dry-run
  check-tools    Verify poppler / tesseract / imagemagick / ffmpeg

Full agent workflow: .grok/skills/cambridge-import/SKILL.md
Legacy rules:        scripts/cambridge/AGENT.md
`;

const map = {
  validate: cmdValidate,
  normalize: cmdNormalize,
  scaffold: cmdScaffold,
  "extract-text": cmdExtractText,
  ocr: cmdOcr,
  "ocr-benchmark": cmdOcrBenchmark,
  audit: cmdAudit,
  "verify-keys": cmdVerifyKeys,
  "verify-content": cmdVerifyContent,
  "gen-index": cmdGenIndex,
  "structure-all": cmdStructureAll,
  "patch-reading": cmdPatchReading,
  seed: cmdSeed,
  "check-tools": cmdCheckTools,
  help: () => console.log(help),
  "--help": () => console.log(help),
};

if (!cmd || !map[cmd]) {
  console.log(help);
  process.exit(cmd ? 1 : 0);
}
map[cmd]();
