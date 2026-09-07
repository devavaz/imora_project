// Extract the citation list for each lesson of a brief-directory course.
//
// Lessons deliberately ship without visible citations (see AGENT.md → Rules):
// a "Sources" footer in the body would break the reading voice, and the model
// writing one inline is exactly how fake references appear. But a course whose
// promise is "every claim is answerable to a study" has to be able to SHOW the
// studies — so the citations are lifted from the dossier the lesson was written
// from, into JSON the lesson shell renders in a provenance modal.
//
// The dossier is the right source for this: it is what the writer actually had
// in front of it, and its section 9 already names a source per number. Asking a
// model to cite a finished lesson instead would invite it to invent references
// for claims it half-recognises.
//
// Usage:
//   node scripts/courses/gen-sources.mjs <skill> <courseSlug> [--only=a,b] [--force]
import fs from "node:fs";
import path from "node:path";
import { runCoursesCli, coursesCliName } from "./cli.mjs";
import { subjectFor } from "./subjects.mjs";

const root = process.cwd();
const curriculum = JSON.parse(
  fs.readFileSync(path.join(root, "src/data/courses/curriculum.json"), "utf8"),
);

const TIMEOUT_MS = Number(process.env.COURSES_SOURCES_TIMEOUT_MS) || 300_000;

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
if (!course?.brief) {
  console.error(`Unknown course ${skillKey}/${courseSlug}, or it has no brief.`);
  process.exit(1);
}

// A subject course cites standards and inquiry reports, not landmark
// experiments and replications, and the role labels have to say so.
const subject = subjectFor(course);

const briefDir = path.join(root, "scripts/courses/briefs", course.brief);
const outDir = path.join(root, "src/data/courses/sources");
const outFile = path.join(outDir, `${skillKey}__${courseSlug}.json`);
fs.mkdirSync(outDir, { recursive: true });

const existing = fs.existsSync(outFile)
  ? JSON.parse(fs.readFileSync(outFile, "utf8"))
  : { skill: skillKey, course: courseSlug, lessons: {} };

// Titles are compared loosely — the dossier may italicise or punctuate one
// differently — but the words themselves must be the dossier's.
function norm(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function inDossier(dossier, title) {
  return norm(dossier).includes(norm(title));
}

// Recover the real title: find where the dossier talks about this study, then
// take the nearest quoted or italicised span, which is how every dossier writes
// a paper title.
function recoverTitle(dossier, authors, year) {
  const surname = (authors.match(/[A-Z][a-zA-Z\u00C0-\u024F'-]{2,}/) || [])[0];
  if (!surname) return "";
  const anchors = [];
  const re = new RegExp(surname, "g");
  let m;
  while ((m = re.exec(dossier))) anchors.push(m.index);
  for (const at of anchors) {
    const window = dossier.slice(Math.max(0, at - 200), at + 500);
    if (year && !window.includes(String(year))) continue;
    const quoted = window.match(/[""\"]([^""\"]{15,200})[""\"]/) || window.match(/\*([^*\n]{15,200})\*/);
    if (quoted) return quoted[1].trim().replace(/[.,;]$/, "");
  }
  return "";
}

function promptFor(lesson, dossier) {
  return `Below is a research dossier that a lesson was written from. List the real
published sources it cites — nothing else.

RULES
- Include ONLY sources that actually appear in the dossier. Invent nothing, and add no
  source you merely know of. If the dossier names a study without a title or without a venue,
  leave that field as an empty string rather than filling it in from memory — an untitled
  reference is fine, an invented title is not.
- ${subject?.sources?.sections ?? "List EVERY study the dossier cites across its landmark, further-evidence, critics and\n  replication sections. Missing one implies the lesson had no source for it."}
- Skip anything the dossier marks UNVERIFIED, and skip its myth-correction entries.
- ${subject?.sources?.roles ?? `"role" is one short phrase describing what the source does in this lesson, in Uzbek:
  "asosiy tadqiqot" (the landmark study), "qo'shimcha dalil" (further evidence),
  "tanqid" (a critic), "takrorlanish tekshiruvi" (replication or meta-analysis),
  "amaliy usul" (a debiasing method), "kitob" (a book).`}
- ${subject?.sources?.order ?? "Order: landmark study first, then further evidence, then critics, then replication work."}
- Between 4 and 12 sources.

Output RAW JSON ONLY — an array, no markdown fence, no commentary:
[{"authors":"Surname, Initial. and Surname, Initial.","year":1974,"title":"Exact title","venue":"Journal or publisher, empty string if the dossier does not give one","role":"asosiy tadqiqot"}]

DOSSIER
${dossier}`;
}

const lessons = course.lessons.filter((l) => !only || only.has(l.slug));
console.log(`Extracting sources for ${lessons.length} lesson(s) via ${coursesCliName()}…`);

let written = 0;
for (const [i, lesson] of lessons.entries()) {
  if (!force && Array.isArray(existing.lessons[lesson.slug]) && existing.lessons[lesson.slug].length) {
    continue;
  }
  const dossierFile = path.join(briefDir, `${lesson.slug}.md`);
  if (!fs.existsSync(dossierFile)) {
    console.error(`[${i + 1}/${lessons.length}] ${lesson.slug} — no dossier, skipped`);
    continue;
  }
  const dossier = fs.readFileSync(dossierFile, "utf8");
  try {
    const raw = runCoursesCli(promptFor(lesson, dossier), { timeoutMs: TIMEOUT_MS });
    if (process.env.COURSES_SOURCES_DEBUG) {
      const dump = path.join(process.env.COURSES_SOURCES_DEBUG, `${lesson.slug}.raw.txt`);
      fs.writeFileSync(dump, raw);
      console.log(`      raw → ${dump} (${raw.length} chars)`);
    }
    let text = raw.trim().replace(/^```(json)?/i, "").replace(/```$/i, "").trim();
    text = text.slice(text.indexOf("["), text.lastIndexOf("]") + 1);
    const parsed = JSON.parse(text);
    const clean = parsed
      // A dossier often names a study by author and year without a title, and
      // an untitled reference is still checkable. Requiring a title here threw
      // away seven of anchoring's eight sources; authors are what identify it.
      .filter((s) => s && typeof s.authors === "string" && s.authors.trim())
      .map((s) => ({
        authors: String(s.authors || "").trim(),
        year: Number(s.year) || null,
        title: String(s.title).trim(),
        venue: String(s.venue || "").trim(),
        role: String(s.role || "").trim(),
      }))
      // A paraphrased title is a fabricated reference. In the pilot run Keren &
      // Schul (2009) came back as "Two Exchangeable Systems? On the Pros and
      // Cons of Dual Systems Prototyping" — the dossier has the real title, the
      // model reworded it. Anything not present verbatim in the dossier is
      // recovered from it or dropped; a modal that invents citations is worse
      // than no modal.
      .map((s) => {
        if (!s.title || inDossier(dossier, s.title)) return s;
        const recovered = recoverTitle(dossier, s.authors, s.year);
        if (recovered) {
          console.log(`      recovered title: "${s.title}" → "${recovered}"`);
          return { ...s, title: recovered };
        }
        console.error(`      dropped (title not in dossier): ${s.authors} — ${s.title}`);
        return null;
      })
      .filter(Boolean);
    if (!clean.length) throw new Error("no usable sources");
    existing.lessons[lesson.slug] = clean;
    // Write after each lesson so a mid-run failure keeps what it earned.
    fs.writeFileSync(outFile, `${JSON.stringify(existing, null, 2)}\n`);
    written++;
    console.log(`[${i + 1}/${lessons.length}] ${lesson.slug} — ${clean.length} sources`);
  } catch (err) {
    console.error(`[${i + 1}/${lessons.length}] ${lesson.slug} — FAILED: ${err.message}`);
  }
}

console.log(`\nsources written for ${written} lesson(s) → ${path.relative(root, outFile)}`);
