// Research ONE per-lesson dossier per lesson of a brief-directory course, via
// the courses CLI (agy by default) with web search.
//
// A directory brief is `_contract.md` plus one dossier named for each lesson
// slug (see AGENT.md → "Non-English courses + research briefs"). The dossiers
// for `eng-yaxshi-kitoblar` were compiled by hand; this script does the same job
// repeatably, so a course whose evidence base is twenty separate literatures can
// be researched without twenty manual sessions.
//
// Usage:
//   node scripts/courses/gen-dossiers.mjs <skill> <courseSlug> [--only=a,b] [--force]
//
// Resumable: a dossier that already exists (>1KB) is skipped unless --force.
import fs from "node:fs";
import path from "node:path";
import { runCoursesCli, coursesCliName } from "./cli.mjs";
import { stripMath, stripArrows } from "./lesson-clean.mjs";
import { subjectFor } from "./subjects.mjs";

const root = process.cwd();
const curriculum = JSON.parse(
  fs.readFileSync(path.join(root, "src/data/courses/curriculum.json"), "utf8"),
);

// Research is slower than writing: the CLI browses before it drafts.
const TIMEOUT_MS = Number(process.env.COURSES_DOSSIER_TIMEOUT_MS) || 600_000;

const argv = process.argv.slice(2);
const positional = argv.filter((a) => !a.startsWith("--"));
const [skillKey, courseSlug] = positional;
const force = argv.includes("--force");
const onlyFlag = argv.find((a) => a.startsWith("--only="));
const only = onlyFlag
  ? new Set(onlyFlag.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean))
  : null;

const skill = curriculum.skills.find((s) => s.key === skillKey);
const course = skill?.courses.find((c) => c.slug === courseSlug);
if (!course) {
  console.error(`Unknown course ${skillKey}/${courseSlug}.`);
  process.exit(1);
}

// A non-IELTS course brings its own dossier shape: the default section list
// below asks for landmark experiments, effect sizes and replication status,
// which is the evidence shape of a psychology topic and not of an engineering
// one (see subjects.mjs).
const subject = subjectFor(course);

const briefDir = path.join(root, "scripts/courses/briefs", course.brief || "");
if (!course.brief || !fs.existsSync(briefDir) || !fs.statSync(briefDir).isDirectory()) {
  console.error(`${courseSlug} has no brief DIRECTORY — nothing to fill.`);
  process.exit(1);
}
const contract = fs.readFileSync(path.join(briefDir, "_contract.md"), "utf8");

// The CLI answers in markdown and likes to wrap the whole file in a fence; the
// dossier is read back as plain markdown, and LaTeX in a brief becomes LaTeX in
// a lesson, which is a hard render failure downstream.
function cleanDossier(raw) {
  let out = raw.trim();
  out = out.replace(/^```(?:markdown|md)?\s*\n/i, "").replace(/\n```\s*$/i, "");
  out = out.replace(/^```.*$/gm, "");
  // stripMath leaves "$1.10" alone (correctly — it is currency), which also
  // spares a bare "$p$" or "$N$". Harmless in a brief, but the writer copies
  // it into the lesson, so flatten single-letter maths spans here.
  out = out.replace(/\$([A-Za-z])\$/g, "$1");
  return `${stripArrows(stripMath(out)).trim()}\n`;
}

// The default (IELTS / behavioural-science) dossier shape.
// A course may override the whole section list with its own `_sections.md`
// beside the contract. The default below is the shape of a psychology-of-one-
// person topic ("WHAT ACTUALLY DEBIASES IT"), which several sections of do not
// even parse for a course whose unit is a pair or a network. Precedence is
// course file > subject > default: `_sections.md` names one course, a subject
// names a family of them.
const sectionsFile = path.join(briefDir, "_sections.md");
const CHECKED_ON = new Date().toLocaleString("en-GB", {
  month: "long",
  year: "numeric",
});
// The default list is a template literal, so it stamps today's date into the
// "(checked …)" instruction itself. A file cannot, and a dossier whose freshness
// marker is the literal string "<MONTH YEAR>" is a dossier nobody can date.
const COURSE_SECTIONS = fs.existsSync(sectionsFile)
  ? fs.readFileSync(sectionsFile, "utf8").trim().replaceAll("<MONTH YEAR>", CHECKED_ON)
  : null;

// Per-course dossier length. The ledger a course demands per finding sets this,
// not house style — a dossier asked for nine fields on each of five studies
// cannot also be asked for 900 words, and a model handed both obeys the number.
const DOSSIER_WORDS = course.dossierWords || "900 to 1400";

const DEFAULT_SECTIONS = `### (1) IDENTITY
The effect's exact name in English, any alternative names, who named it, in which paper or
book, and the year. One paragraph on what it claims, stated precisely enough to be wrong.

### (2) THE LANDMARK STUDY
The single study this effect is famous for. The researchers, the year, the journal, the real
design, how many participants, what task they faced, and the actual result with its real
numbers. Retell it concretely enough that someone could describe the room. Label it honestly:
controlled experiment, field study, observational data, or anecdote.

### (3) FURTHER EVIDENCE
Two to four more studies, each with researcher names, year, sample and the number that
matters. Include at least one study from the last fifteen years if one exists.

### (4) THE CRITICS
The strongest published objections, with critic names and years, and precisely what each one
showed — not merely that they disagreed. If a critic reanalysed the original data, say what
the reanalysis found.

### (5) REPLICATION STATUS
State plainly whether this effect is robust, shrank, is contested, or failed to replicate.
Name meta-analyses and preregistered replications with their years and, where you can verify
them, their effect sizes. Write effect sizes as plain text ("d = 0.35"), never as LaTeX. If
the status is genuinely mixed, say so — do not resolve it artificially.

### (6) WHAT ACTUALLY DEBIASES IT
What the evidence says reduces the error, and what has been TESTED AND FAILED (for example,
merely warning people, or asking them to try harder). Be specific about procedures.

### (7) EVERYDAY AND IELTS TRANSFER
Where an adult Uzbek learner meets this in ordinary life — studying, money, health, work,
university — and precisely how it applies to IELTS Academic: Writing Task 2 argument quality,
Reading fact-versus-assertion and claim-strength questions, Speaking Part 3 abstract answers.
Real exam mechanics only; invent no rules about the test.

### (8) THE MYTH IT KILLS
The habit an intelligent, under-informed reader almost certainly has because of this
mechanism, named without contempt.

### (9) NUMBERS AT A GLANCE
A bullet for every number you have used anywhere above: the number, what it measures, its
source, and "(checked ${new Date().toLocaleString("en-GB", { month: "long", year: "numeric" })})".

### (10) UNVERIFIED — DO NOT CLAIM
Everything you could not confirm from a source you trust, marked UNVERIFIED, plus any widely
repeated claim about this effect that turns out to be folklore, misattributed, or a distorted
retelling. This section is as valuable as the rest: it stops the writer repeating a myth.`;

function promptFor(lesson, index) {
  return `${subject?.research ?? `You are a research assistant compiling an evidence dossier. Browse the web and verify
everything: Wikipedia for orientation, then the primary sources — the original papers, the
journals, meta-analyses, replication reports, the researchers' own pages, reputable
encyclopaedias. Prefer the paper over any summary of it.`}

The dossier is NOT a lesson and NOT prose for a reader. It is research notes that a writer
will teach from afterwards. Completeness and accuracy beat style.

Here is the contract for the course these notes serve, so you know the standard:

${contract}

WRITE THE DOSSIER FOR LESSON ${index + 1}:
- slug: ${lesson.slug}
- title: ${lesson.title}
- what it must cover: ${lesson.summary}

Use exactly these sections, in this order, as markdown headings:

${COURSE_SECTIONS ?? subject?.dossierSections ?? DEFAULT_SECTIONS}

HARD RULES
- Every number, percentage, correlation and effect size appearing ANYWHERE in the dossier must
  also appear in section 9 with its source. A number you cannot source is deleted from the
  dossier entirely — never smuggled into a prose section where the writer will read it as fact.
- Never invent a number, a date, a study, an author or a quotation. If you cannot verify it,
  it belongs in section 10 marked UNVERIFIED. An honest gap is worth more than a plausible number.
- No LaTeX and no dollar-sign maths anywhere. No code fences and no ASCII diagrams.
- Write in English (the writer translates later). Keep researcher names in their own spelling.
- ${DOSSIER_WORDS} words. Output the dossier only — no preamble, no sign-off, no commentary.`;
}

const lessons = course.lessons.filter((l) => !only || only.has(l.slug));
console.log(
  `Researching ${lessons.length} dossier(s) for ${skillKey}/${courseSlug} via ${coursesCliName()}…`,
);

let written = 0;
let skipped = 0;
for (const [i, lesson] of lessons.entries()) {
  const index = course.lessons.findIndex((l) => l.slug === lesson.slug);
  const file = path.join(briefDir, `${lesson.slug}.md`);
  if (!force && fs.existsSync(file) && fs.statSync(file).size > 1000) {
    skipped++;
    continue;
  }
  const label = `[${i + 1}/${lessons.length}] ${lesson.slug}`;
  // The CLI's stderr is discarded, so a prompt that makes it hang is otherwise
  // invisible. Dump the exact text to a directory and write nothing.
  if (process.env.COURSES_DOSSIER_DUMP) {
    fs.writeFileSync(
      path.join(process.env.COURSES_DOSSIER_DUMP, `${lesson.slug}.prompt.txt`),
      promptFor(lesson, index),
    );
    console.log(`${label} — prompt dumped`);
    continue;
  }
  const started = Date.now();
  try {
    const raw = runCoursesCli(promptFor(lesson, index), { timeoutMs: TIMEOUT_MS });
    const body = cleanDossier(raw);
    if (body.length < 1500) {
      console.error(`${label} — too short (${body.length} chars), not written`);
      continue;
    }
    fs.writeFileSync(file, body);
    written++;
    const secs = Math.round((Date.now() - started) / 1000);
    console.log(`${label} — ${body.split(/\s+/).length} words in ${secs}s`);
  } catch (err) {
    console.error(`${label} — FAILED: ${err.code || err.message}`);
  }
}
console.log(`dossiers written: ${written} · skipped (already present): ${skipped}`);
