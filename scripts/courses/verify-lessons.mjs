// Fact-check pass for generated lesson MDX. Runs each lesson back through the
// Gemini CLI as a skeptical IELTS examiner, checking every factual claim against
// the canonical facts contract + official sources. It ONLY corrects factual /
// accuracy errors (wrong timings, fabricated stats or quotes, invented rules,
// overclaims) — it must preserve the lesson's wording, structure, headings,
// components and length so the variety isn't homogenised.
//
// Auto-fixes in place and writes a report. Idempotent: a clean lesson reports
// "none" and is left byte-for-byte unchanged.
//
//   node scripts/courses/verify-lessons.mjs                 # check + auto-fix every lesson
//   node scripts/courses/verify-lessons.mjs writing         # one skill
//   node scripts/courses/verify-lessons.mjs writing slug    # one course
//   node scripts/courses/verify-lessons.mjs writing slug lesson-slug   # one lesson (retry a timeout)
//   node scripts/courses/verify-lessons.mjs --dry           # report only, write nothing
import fs from "node:fs";
import path from "node:path";
import { pushLesson } from "../lib/fb.mjs";
import { IELTS_FACTS, ACCURACY_RULES } from "./ielts-facts.mjs";
import { subjectFor } from "./subjects.mjs";
import { coursesCliName, runCoursesCli } from "./cli.mjs";
import { briefBlock, langDirective, lessonBriefBlock } from "./course-lang.mjs";
import { cleanLessonBody } from "./lesson-clean.mjs";

const root = process.cwd();
const curriculum = JSON.parse(fs.readFileSync(path.join(root, "src/data/courses/curriculum.json"), "utf8"));
const outRoot = path.join(root, "src/data/courses/lessons");

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const positional = args.filter((a) => !a.startsWith("--"));
const onlySkill = positional[0]?.toLowerCase();
const onlyCourse = positional[1];
const onlyLesson = positional[2];

const DELIM = "---LESSON---";
// Same budget knob as gen-lessons.mjs: a long lesson plus a research brief does
// not fit the 3-minute default.
const TIMEOUT_MS = Number(process.env.COURSES_TIMEOUT_MS) || 180_000;

function gen(promptText) {
  return runCoursesCli(promptText, { timeoutMs: TIMEOUT_MS });
}

function buildPrompt(meta, body) {
  // The lesson's own dossier goes in too — without it the checker has no way to
  // tell a real framework name or study date from a plausible invention, and
  // "corrects" correct book facts back towards its own recollection.
  const grounding = `${meta.brief ? briefBlock(meta.brief) : ""}${meta.brief ? lessonBriefBlock(meta.brief, meta.lessonSlug) : ""}${meta.lang ? langDirective(meta.lang) : ""}`;
  // A subject course is fact-checked against its own ground truth. Handed the
  // IELTS contract instead, the checker "corrects" a correct software claim
  // towards exam vocabulary it has no business applying here.
  const subject = meta.subject ? subjectFor({ subject: meta.subject }) : null;
  return `${subject?.verifierPersona ?? "You are a meticulous IELTS examiner and fact-checker. Check the lesson below for FACTUAL errors only."}

${subject?.facts ?? IELTS_FACTS}

${subject?.rules ?? ACCURACY_RULES}
${grounding}
LESSON CONTEXT
Skill: ${meta.skillTitle}
Course: ${meta.courseTitle}
Lesson: ${meta.lessonTitle}

YOUR JOB
${subject
    ? "Find every claim that is factually wrong or unverifiable: a law, principle, pattern or book attributed to the wrong person or year; an invented study, benchmark or statistic; a standard cited by the wrong number or edition; a distorted retelling of an origin paper (Royce and waterfall is the classic); a documented incident described with the wrong cause, date or figure; engineering judgment stated as settled fact; anything contradicting the ground truth above."
    : "Find every claim that is factually wrong or unverifiable: incorrect timings, question counts, criteria, word counts or format; invented statistics or percentages; fabricated quotes or \"official rules\"; exact raw-score-to-band claims stated as fixed; guarantees; anything contradicting the facts above."}
- If you find problems, CORRECT them with the minimum change needed. Preserve the lesson's wording, voice, structure, headings, the custom components (<Callout>, <Flow>, <Steps>, <Compare>, <BandScale>, <KeyTerm>, <Figure>), tables, length and formatting EXACTLY — change ONLY the inaccurate words/claims. Do NOT rewrite for style, do NOT reorder, do NOT shorten.
- If there are NO factual problems, output the lesson completely unchanged.
- Any correction you make is written in the same language as the lesson. Never translate the lesson.

OUTPUT EXACTLY THIS, nothing else:
A line beginning "ISSUES:" — either "ISSUES: none" or a brief semicolon-separated list of what you fixed.
Then a line containing only ${DELIM}
Then the full lesson MDX (corrected, or identical if clean). No code fences, no commentary.

LESSON MDX:
${body}`;
}

function parse(out) {
  const i = out.indexOf(DELIM);
  if (i === -1) return null; // malformed — skip rather than risk clobbering
  const issuesPart = out.slice(0, i).trim();
  let bodyPart = out.slice(i + DELIM.length).trim();
  bodyPart = bodyPart.replace(/^```(mdx|markdown|md)?\s*/i, "").replace(/```\s*$/i, "").trim();
  bodyPart = cleanLessonBody(bodyPart).trim();
  const m = issuesPart.match(/ISSUES:\s*([\s\S]*)$/i);
  const issues = (m ? m[1] : issuesPart).trim();
  const clean = /^none\b/i.test(issues);
  return { issues, clean, body: bodyPart };
}

const report = [];
let checked = 0, fixed = 0, cleanCount = 0, failed = 0;

console.log(`Verifying lessons via ${coursesCliName()}${dry ? " (dry)" : ""}…`);

for (const s of curriculum.skills) {
  if (onlySkill && s.key !== onlySkill) continue;
  for (const c of s.courses) {
    if (onlyCourse && c.slug !== onlyCourse) continue;
    for (const l of c.lessons) {
      if (onlyLesson && l.slug !== onlyLesson) continue;
      const file = path.join(outRoot, s.key, c.slug, `${l.slug}.mdx`);
      if (!fs.existsSync(file)) continue;
      checked++;
      const body = fs.readFileSync(file, "utf8");
      const meta = { skillTitle: s.title, courseTitle: c.title, lessonTitle: l.title, lessonSlug: l.slug, lang: c.lang, brief: c.brief, subject: c.subject };
      try {
        const parsed = parse(gen(buildPrompt(meta, body)));
        if (!parsed) throw new Error("malformed output");
        if (parsed.clean || parsed.body.length < 200) {
          cleanCount++;
          console.log(`[${checked}] clean ${s.key}/${c.slug}/${l.slug}`);
          continue;
        }
        report.push({ lesson: `${s.key}/${c.slug}/${l.slug}`, issues: parsed.issues });
        if (!dry) {
          fs.writeFileSync(file, parsed.body.endsWith("\n") ? parsed.body : parsed.body + "\n");
          await pushLesson(s.key, c.slug, l.slug, parsed.body + "\n");
        }
        fixed++;
        console.log(`[${checked}] FIX  ${s.key}/${c.slug}/${l.slug}${dry ? " (dry)" : " → Firestore"}: ${parsed.issues.slice(0, 120)}`);
      } catch (e) {
        failed++;
        console.log(`[${checked}] FAIL ${s.key}/${c.slug}/${l.slug}: ${String(e.message).slice(0, 100)}`);
      }
    }
  }
}

if (report.length) {
  const reportFile = path.join(root, "scripts/courses/verify-report.json");
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n");
  console.log(`\nReport → ${reportFile}`);
}
console.log(`\nDONE checked=${checked} fixed=${fixed} clean=${cleanCount} failed=${failed}${dry ? " (dry run — no writes)" : ""}`);
