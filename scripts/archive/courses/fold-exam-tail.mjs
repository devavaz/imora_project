#!/usr/bin/env node
/**
 * Fold a lesson's exam-transfer material into ONE closing section.
 *
 * A brief-grounded course asks every lesson to say what its mechanism changes
 * about exam preparation. Nothing tells the writer *where* to put that, so it
 * arrives threaded through the teaching: a Band reference inside the landmark
 * study, a Task 2 aside in the middle of a critique. Measured across
 * mindset/atrofdagi-odamlar, 73 of 178 exam mentions sat before the final
 * section and nine lessons of twenty scattered it.
 *
 * That is a structural problem, not a factual one, so this is a RESTRUCTURE
 * pass and the contract is inverted the way `proof-uz-lessons.mjs` inverts
 * its own: the prompt says what may move and forbids everything else, and the
 * output is gated on evidence rather than trust. A model asked to "improve"
 * a lesson rewrites the teaching.
 *
 *   node scripts/courses/fold-exam-tail.mjs <skill> <course> [--only=a,b] [--dry]
 *
 * Gates — any failure leaves the original byte-for-byte untouched:
 *   - length drift over FOLD_MAX_DRIFT (default 12%; moving text is not
 *     rewriting it, but a tail section legitimately gains connective words)
 *   - a number in the output that is not in the input (a moved sentence keeps
 *     its figures; an invented one does not)
 *   - any heading, component or table count that changed beyond the headings
 *     the fold itself removes
 *   - introduced Cyrillic, or output that stops reading as Uzbek
 *   - exam mentions still before the final section
 */
import fs from "node:fs";
import path from "node:path";
import { runCoursesCli, coursesCliName } from "./cli.mjs";
import { cleanLessonBody } from "./lesson-clean.mjs";

const root = process.cwd();
const curriculum = JSON.parse(
  fs.readFileSync(path.join(root, "src/data/courses/curriculum.json"), "utf8"),
);

const argv = process.argv.slice(2);
const positional = argv.filter((a) => !a.startsWith("--"));
const [skillKey, courseSlug] = positional;
const dry = argv.includes("--dry") || argv.includes("--dry-run");
const onlyFlag = argv.find((a) => a.startsWith("--only="));
const only = onlyFlag
  ? new Set(onlyFlag.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean))
  : null;

const MAX_DRIFT = Number(process.env.FOLD_MAX_DRIFT || 0.12);
const TIMEOUT_MS = Number(process.env.COURSES_TIMEOUT_MS) || 420_000;

const skill = curriculum.skills.find((s) => s.key === skillKey);
const course = skill?.courses.find((c) => c.slug === courseSlug);
if (!course) {
  console.error(`Unknown course ${skillKey}/${courseSlug}.`);
  process.exit(1);
}

const EXAM_RE = /IELTS|Task [12]|Band \d|Speaking Part|Writing Task/g;
// Absolute count, not a ratio: an Uzbek lesson carrying long English exam
// wording still scores high, while a ratio test misfiles it as English.
const UZ_RE = /\b(va|bu|uchun|bilan|emas|ular|siz|qanday|lekin|ammo|ya'ni|ham|kerak|bo'lgan|qilish)\b/gi;

const numbers = (t) => (t.match(/\d+(?:[.,]\d+)?/g) || []);
const count = (t, re) => (t.match(re) || []).length;
const headings = (t) => (t.match(/^#{2,3} /gm) || []).length;
const components = (t) => (t.match(/<(Callout|Flow|Steps|Step|Compare|Do|Dont|KeyTerm|Figure|BandScale)\b/g) || []).length;

/** Exam mentions that sit before the lesson's final `##` section. */
function strays(text) {
  const h2 = [...text.matchAll(/^## /gm)].map((m) => m.index);
  const cut = h2.length ? h2[h2.length - 1] : 0;
  return [...text.matchAll(EXAM_RE)].filter((m) => m.index < cut).length;
}

function promptFor(lesson, body) {
  return `You are restructuring ONE finished Uzbek lesson. This is a MOVE operation, not a rewrite.

THE ONLY CHANGE YOU MAY MAKE
Every reference to the IELTS exam — the word IELTS, Band scores, Writing Task 1/2, Speaking Parts,
Reading, Listening, exam strategy, exam preparation advice — must end up in ONE section at the very
END of the lesson. Nothing exam-related may remain earlier in the body.

HOW TO DO IT
- Where an exam reference sits inside a teaching paragraph, REMOVE it from there and carry its
  substance into the closing section. The paragraph it leaves must still read as a complete,
  grammatical Uzbek paragraph about the research — repair the seam, do not leave a stub.
- If the lesson already has a closing exam section, merge everything into it rather than adding a
  second one.
- If it has none, add exactly one final \`##\` section for it.
- The closing section's heading must be specific to THIS lesson's mechanism, not a generic label.

WHAT YOU MAY NOT DO — these are hard failures
- Do not add any fact, study, researcher, date, percentage, effect size or number that is not
  already somewhere in the lesson below. Moving a number is fine; inventing one is not.
- Do not rewrite, improve, shorten or re-explain the research sections. Apart from removing the
  exam asides and repairing the seam, that prose stays as it is.
- Do not change the opening. Do not change any heading except by adding the one closing heading.
- Do not translate anything into English. The lesson stays Uzbek, with the same English technical
  terms and researcher names it already uses.
- Do not add or remove <Callout>, <Flow>, <Steps>, <Compare>, <KeyTerm> or <Figure> components.
- No LaTeX, no dollar-sign maths, no code fences, no ASCII diagrams.

Output the complete lesson MDX and nothing else — no preamble, no commentary, no fence.

LESSON: ${lesson.title}

${body}`;
}

const lessons = course.lessons.filter((l) => !only || only.has(l.slug));
const dir = path.join(root, "src/data/courses/lessons", skillKey, courseSlug);
console.log(
  `Folding exam tail for ${lessons.length} lesson(s) in ${skillKey}/${courseSlug} via ${coursesCliName()}…`,
);

let folded = 0, skipped = 0, failed = 0;
for (const [i, lesson] of lessons.entries()) {
  const file = path.join(dir, `${lesson.slug}.mdx`);
  const label = `[${i + 1}/${lessons.length}] ${lesson.slug}`;
  if (!fs.existsSync(file)) {
    console.error(`${label} — no body, skipped`);
    continue;
  }
  const before = fs.readFileSync(file, "utf8");
  const strayBefore = strays(before);
  if (strayBefore === 0) {
    skipped++;
    console.log(`${label} — already folded (0 strays)`);
    continue;
  }

  let out;
  try {
    out = cleanLessonBody(runCoursesCli(promptFor(lesson, before), { timeoutMs: TIMEOUT_MS }));
  } catch (err) {
    failed++;
    console.error(`${label} — FAILED: ${err.message?.slice(0, 60)}`);
    continue;
  }
  out = out.replace(/^```(?:mdx|markdown)?\s*\n/i, "").replace(/\n```\s*$/i, "").trim() + "\n";

  const reject = (why) => {
    failed++;
    console.error(`${label} — REJECTED (${why}); original kept`);
  };

  const drift = Math.abs(out.length - before.length) / before.length;
  if (drift > MAX_DRIFT) { reject(`length drift ${(drift * 100).toFixed(0)}%`); continue; }
  if (/[Ѐ-ӿ]/.test(out)) { reject("Cyrillic introduced"); continue; }
  if (count(out, UZ_RE) < 25) { reject("output does not read as Uzbek"); continue; }
  if (components(out) !== components(before)) {
    reject(`component count ${components(before)} → ${components(out)}`); continue;
  }
  if (headings(out) > headings(before) + 1 || headings(out) < headings(before) - 1) {
    reject(`heading count ${headings(before)} → ${headings(out)}`); continue;
  }
  const had = new Set(numbers(before));
  const invented = numbers(out).filter((n) => !had.has(n));
  if (invented.length) { reject(`new number(s): ${[...new Set(invented)].slice(0, 4).join(", ")}`); continue; }
  const strayAfter = strays(out);
  if (strayAfter > 0) { reject(`${strayAfter} exam mention(s) still before the final section`); continue; }

  folded++;
  console.log(`${label} — ${strayBefore} stray → 0${dry ? " (dry run)" : ""}`);
  if (!dry) fs.writeFileSync(file, out);
}

console.log(`\nfolded=${folded} already-clean=${skipped} failed=${failed}${dry ? " (dry run)" : ""}`);
