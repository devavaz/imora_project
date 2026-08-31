// Write the body of every admission-package lesson that does not have one yet,
// from that lesson's dossier, via the courses CLI (agy by default).
//
// Output is block JSON, not MDX — `src/data/admission/lessons/<pkg>/<slug>.json`
// holds one `AdmissionLessonBlock[]`. One lesson is one file, so the job is
// resumable and shardable; `build-index.mjs` folds them into the typed barrel
// that `packages.tsx` imports.
//
// Usage:
//   node scripts/admission/gen-lessons.mjs <package> [--only=a,b] [--force] [--shard=i/n]
import fs from "node:fs";
import path from "node:path";
import { runCoursesCli, coursesCliName } from "../courses/cli.mjs";
import {
  loadPlan,
  briefDirFor,
  dossierFor,
  lessonsDirFor,
  parseArgs,
  applyShard,
  wordBounds,
  BLOCK_KINDS,
} from "./plan.mjs";
import { checkBlocks, wordCount } from "./lesson-check.mjs";

const TIMEOUT_MS = Number(process.env.ADMISSION_TIMEOUT_MS) || 600_000;

const { packageSlug, only, force, shard } = parseArgs(process.argv.slice(2));
const plan = loadPlan(packageSlug);
const briefDir = briefDirFor(plan);
const outDir = lessonsDirFor(plan);
fs.mkdirSync(outDir, { recursive: true });


// The block vocabulary, written out for the model. Kept beside BLOCK_KINDS
// rather than derived from it: the model needs the field names and the
// editorial rule for each kind, which a list of names cannot carry.
const BLOCK_SPEC = `
{"kind":"heading","text":"..."}
  A specific heading that belongs to this lesson alone. Never "Kirish", "Xulosa",
  "Amaliyot", "Asosiy nuqtalar" or any other generic label.

{"kind":"paragraph","text":"..."}
  Two to four sentences. This is read on a phone. No markdown inside — plain text only.

{"kind":"list","items":["...","..."],"ordered":true|false}
  3-6 items. Drop "ordered" unless the order genuinely matters.

{"kind":"checklist","items":["...","..."]}
  Things the reader ticks off later. Not a summary of the lesson.

{"kind":"callout","title":"...","text":"..."}
  One warning, trap or aside worth pulling out of the flow. Title is 2-6 words.

{"kind":"table","head":["...","..."],"rows":[["...","..."]],"caption":"..."}
  2-5 columns, 3-8 rows, every row the same length as head. First column is the row
  label. Cells are short — a figure, a phrase, not a sentence. Put the source and the
  reference year in the caption.

{"kind":"stats","items":[{"value":"30%","label":"...","note":"..."}]}
  2-4 figures the lesson turns on. "value" is short and typographic ("30%", "GBP 9,535",
  "1 : 12"). "label" says what it measures. "note" carries the source and year.

{"kind":"compare","doTitle":"...","doItems":["..."],"dontTitle":"...","dontItems":["..."]}
  Right way against wrong way, 2-4 items a side. Titles are 2-5 words.

{"kind":"task","title":"...","minutes":10,"steps":["...","..."],"result":"..."}
  Work the reader does with a laptop open: which page to open, what to search for, what
  to write down. 3-6 steps. "result" names the artefact it leaves behind.

{"kind":"quote","text":"...","attribution":"..."}
  Only for a real, verifiable quotation that appears in the dossier. If the dossier has
  no quotation, do not use this block. Never invent or paraphrase into quotation marks.
`.trim();

function promptFor(lesson, index, contract) {
  const [minWords, maxWords] = wordBounds(plan, lesson);
  const dossier = dossierFor(briefDir, lesson.slug);
  if (!dossier) {
    return null;
  }
  const others = plan.lessons
    .map((l, i) => `${i + 1}. ${l.title}${i === index ? "  <-- THIS ONE" : ""}`)
    .join("\n");

  return `You are writing lesson ${index + 1} of ${plan.lessons.length} of an Uzbek-language package that
teaches a school leaver how to CHOOSE which university abroad to apply to. Write the lesson
body and nothing else.

=== THE TEACHING CONTRACT FOR THIS PACKAGE ===
${contract}

=== THE EVIDENCE DOSSIER FOR THIS LESSON ===
This is the ONLY factual source you may use. Every number, fee, rate, register name, URL,
study, researcher and year in your lesson must come from it. If the dossier does not carry a
figure, teach the direction without a figure. Anything the dossier lists under UNVERIFIED does
not appear in the lesson at all.

${dossier}

=== THE LESSON ===
- number: ${index + 1} of ${plan.lessons.length}
- title (already fixed — do not restate it as a heading): ${lesson.title}
- summary the reader has already seen: ${lesson.summary}
- assigned structural shape, which you must genuinely obey: ${lesson.shape}
- it must carry: ${lesson.must}
- target reading time: ${lesson.minutes} minutes

Every lesson in the package, so you neither repeat nor contradict a neighbour:
${others}

=== OUTPUT FORMAT ===
Return a JSON array of blocks and NOTHING else. No markdown fence, no preamble, no
commentary, no trailing note. The array must parse with JSON.parse on the first try.

Allowed block kinds, with their exact fields:
${BLOCK_SPEC}

=== HARD REQUIREMENTS ===
1. ${minWords}-${maxWords} Uzbek words of body text in total across all blocks.
2. At least ONE "task" block. This is what makes the package practical.
3. At least FOUR different block kinds, and at least TWO of: table, stats, compare, task.
4. Open with a paragraph, not a heading, and do not open by announcing the topic. Open
   inside the story, the number, the contradiction, or the sentence an agent would say.
5. Name at least one checkable primary source in the prose itself — the register, ministry,
   statistics agency or paper — with its year. The reader must be able to go and look.
6. Give the English term for the concept once, inside the Uzbek sentence, so the reader can
   search for it later.
7. State the intake year or reference period on every figure you use.
8. Uzbek (Latin). Institution names, register names, portal names, document names and
   English technical terms keep their original spelling. Apostrophes as o’, g’, ta’lim.
9. No emoji, no hype, no motivational filler, no "azizim o’quvchi", no guarantees of
   admission, visa, scholarship or salary. No agency, consultancy or private service named.
10. Never invent a number, fee, date, deadline, URL, institution or quotation. Where the
    evidence is thin, contested, or missing for Uzbekistan, say so in the lesson.
10a. Never invent the NUMBER of a law, decree, resolution, regulation or reference. If the
    dossier names a regulation without its number, describe it without a number.
10b. An illustrative example may not carry invented figures attributed to a real source.
    If you build a worked comparison, either use figures the dossier actually contains, or
    label the example a hypothetical ("namuna") and attribute it to nobody. A made-up salary
    next to a real portal's name is a fabricated citation, not an example.
11. Plain text inside every string: no markdown, no asterisks, no backticks, no headings
    inside a paragraph, no LaTeX, no bare currency symbols (write "USD 12,000").

Write it now. JSON array only.`;
}

/** The CLI wraps JSON in a fence about half the time, and sometimes chats first. */
function extractJson(raw) {
  let out = raw.trim();
  const fence = out.match(/```(?:json)?\s*\n([\s\S]*?)\n```/);
  if (fence) out = fence[1].trim();
  const start = out.indexOf("[");
  const end = out.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(out.slice(start, end + 1));
  } catch {
    return null;
  }
}

const contract = fs.readFileSync(path.join(briefDir, "_contract.md"), "utf8");
let queue = plan.lessons.filter((l) => !only || only.has(l.slug));
queue = applyShard(queue, shard);

console.log(
  `Writing ${queue.length} lesson(s) for admission/${packageSlug} via ${coursesCliName()}…`,
);

let written = 0;
let skipped = 0;
let failed = 0;

for (const [i, lesson] of queue.entries()) {
  const index = plan.lessons.findIndex((l) => l.slug === lesson.slug);
  const file = path.join(outDir, `${lesson.slug}.json`);
  const label = `[${i + 1}/${queue.length}] ${lesson.slug}`;

  if (!force && fs.existsSync(file) && fs.statSync(file).size > 800) {
    skipped++;
    continue;
  }

  const prompt = promptFor(lesson, index, contract);
  if (!prompt) {
    console.error(`${label} — no dossier yet, run gen-dossiers first`);
    failed++;
    continue;
  }

  const started = Date.now();
  let blocks = null;
  let problems = [];

  // Two attempts: the first failure is nearly always a fixable contract breach
  // (short body, one block kind, a fence), and re-asking with the specific
  // complaint costs one CLI call against re-running the whole package by hand.
  for (let attempt = 1; attempt <= 2 && !blocks; attempt++) {
    const ask =
      attempt === 1
        ? prompt
        : `${prompt}

=== YOUR PREVIOUS ATTEMPT WAS REJECTED ===
${problems.map((p) => `- ${p}`).join("\n")}

Fix exactly these problems and return the full corrected JSON array again. Do not shorten
anything that was already acceptable.

If the problem is length, do NOT pad with filler, restatement or a longer conclusion. Add
substance the dossier already contains: another concrete figure with its source and year,
another row to a table, one more real example, or a further step in the task. The reader
should get more to use, not more to read.`;

    let parsed;
    try {
      parsed = extractJson(runCoursesCli(ask, { timeoutMs: TIMEOUT_MS }));
    } catch (err) {
      problems = [`the CLI failed: ${err.code || err.message}`];
      continue;
    }

    if (!parsed) {
      problems = ["the output did not parse as a JSON array — return the array alone"];
      continue;
    }

    const [minWords, maxWords] = wordBounds(plan, lesson);
    problems = checkBlocks(parsed, { minWords, maxWords, kinds: BLOCK_KINDS });
    if (problems.length === 0) blocks = parsed;
  }

  if (!blocks) {
    console.error(`${label} — FAILED after 2 attempts: ${problems.join("; ")}`);
    failed++;
    continue;
  }

  fs.writeFileSync(file, `${JSON.stringify(blocks, null, 2)}\n`);
  written++;
  const secs = Math.round((Date.now() - started) / 1000);
  console.log(
    `${label} — ${wordCount(blocks)} words, ${blocks.length} blocks ` +
      `(${[...new Set(blocks.map((b) => b.kind))].join(", ")}) in ${secs}s`,
  );
}

console.log(`lessons written: ${written} · skipped: ${skipped} · failed: ${failed}`);
if (failed) process.exitCode = 1;
