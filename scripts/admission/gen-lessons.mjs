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
  premiseOf,
  hookOf,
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
teaches a school leaver how to ${premiseOf(plan)}. Write the lesson
body and nothing else.

=== THE TEACHING CONTRACT FOR THIS PACKAGE ===
${contract}

=== THE EVIDENCE DOSSIER FOR THIS LESSON ===
This is the ONLY factual source you may use. Every number, fee, rate, register name, URL,
study, researcher and year in your lesson must come from it. If the dossier does not carry a
figure, teach the direction without a figure.

The dossier's UNVERIFIED section holds two different things, and they are handled differently.
A FACT the dossier could not confirm may not appear in the lesson at all — not as a figure, not
as a hedge, not as "ba\u2019zi manbalarga ko\u2019ra". A MYTH the dossier records in order to
refute it is the opposite: that is teaching material, and you may state the false belief and
then correct it with what the dossier verified. If you cannot tell which one an entry is, treat
it as a fact and leave it out.

${dossier}

=== THE LESSON ===
- number: ${index + 1} of ${plan.lessons.length}
- title (already fixed — do not restate it as a heading): ${lesson.title}
- summary the reader has already seen: ${lesson.summary}
- assigned structural shape, which you must genuinely obey: ${lesson.shape}
- it must carry: ${lesson.must}
- target reading time: ${lesson.minutes} minutes${
    hookOf(lesson)
      ? `
- THE ANGLE TO OPEN ON: ${hookOf(lesson)}
  Open on this, in your own words, as a concrete fact and not a tease. Check it against the
  dossier first. If the dossier does not support it, drop it entirely and open on something
  the dossier does support — never assert it anyway, and never soften it into "ba\u2019zi
  manbalarga ko\u2019ra".`
      : ""
  }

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
4. Open with a paragraph, not a heading, and do not open by announcing the topic. The first
   sentence carries the whole lesson: if it could open any lesson in the package, it is wrong.
   Banned openings — "Bu darsda ...", "Ushbu darsda ...", "Keling, ... ko\u2019rib chiqamiz",
   "... haqida gaplashamiz", and any restatement of the title. Open instead on the specific
   number that is not what the reader expects, the two official pages that contradict each
   other, the deadline that falls before the thing it depends on, the form field that ends
   applications, or the sentence an agent says about this step. Earn the second paragraph.
4a. Keep earning it. Every heading is a reason to keep reading, not a filing label, and the
   lesson gets at least one moment that genuinely surprises a reader who thought they knew
   this step. The surprise is always a fact from the dossier — never manufactured suspense,
   never a promise that the answer is coming later.
5. Name at least one checkable primary source in the prose itself — the register, ministry,
   statistics agency or paper — with its year. The reader must be able to go and look.
5a. THE READER IS IN UZBEKISTAN, AND THE LESSON MUST SHOW IT. Every lesson carries at least
   one thing that is true for an applicant applying FROM Uzbekistan and would be different for
   anyone else: how an Uzbek attestat, diploma or transcript is treated; which mission, visa
   centre or examination seat actually serves Tashkent and whether one exists at all; the
   apostille or legalisation route for an Uzbek document; a quota, bilateral agreement or
   published figure for Uzbekistan; a document an Uzbek family cannot obtain in the form asked
   for, and what is accepted instead. Write it as a fact about their situation, not as a
   paragraph headed "for Uzbek students". Where the dossier says nothing verifiable exists for
   Uzbekistan, say that plainly — an honest gap is itself the Uzbekistan-specific fact, and is
   far more useful than a rule quietly borrowed from another country\u2019s procedure.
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
10c. THE MOMENT YOU NAME A REAL INSTITUTION, EVERY NUMBER IN THAT SENTENCE MUST BE THE
    DOSSIER'S. Naming a real university, college, ministry or register and then attaching a
    figure to it is a citation, whichever way the sentence is phrased — so the figure must
    appear in the dossier for that institution, unrounded and unadjusted. Do not soften a
    dossier's 95,000 to 90,000 because it reads better, and do not pick a number "in the
    range" the dossier gives for other institutions. If the dossier does not state that
    institution's own figure, either use one it does state, or build the example around an
    unnamed institution ("bir davlat universitetida") and label it namuna. This is the single
    most common way a lesson that is otherwise correct ships a fabricated citation.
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

/**
 * A straight apostrophe BETWEEN two letters is never right in this corpus, and
 * it arrives two different ways: the writer typing `ta'lim` for `ta’lim`, and a
 * legitimately elided foreign word the lesson has to quote — `l'universite`,
 * `d'admission`, `dell'ateneo`. Both want U+2019, so this is a substitution and
 * not a judgement call.
 *
 * It runs before `checkBlocks` rather than instead of it: the check still holds
 * the invariant, and a whole lesson is no longer thrown away over a glyph the
 * re-ask cannot reliably fix — three France and Netherlands lessons failed twice
 * each on nothing else.
 */
function normaliseApostrophes(node) {
  if (typeof node === "string") return node.replace(/(\p{L})'(?=\p{L})/gu, "$1\u2019");
  if (Array.isArray(node)) return node.map(normaliseApostrophes);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node).map(([k, v]) => [k, normaliseApostrophes(v)]),
    );
  }
  return node;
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

    parsed = normaliseApostrophes(parsed);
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
