// Add ONE new course to a skill via the courses CLI (agy by default),
// web-grounded in the latest official IELTS info, then append it to curriculum.json.
//
// Usage:
//   node scripts/courses/add-course.mjs <skill> ["optional course theme/title hint"] \
//     [--slug=… --title=…]        force the course identity
//     [--lang=uz]                 write the whole course in another language
//     [--brief=file.md]           ground it in scripts/courses/briefs/<file.md>
//                                 (or a directory of per-lesson dossiers)
//     [--lessons=20]              how many lessons (default 15, max 20)
//     [--words=1100-1400]         per-lesson word range for gen-lessons.mjs
//   # then fill the lesson MDX (resumable):
//   node scripts/courses/gen-lessons.mjs
//
// <skill> is one of: start | listening | reading | writing | speaking
import fs from "node:fs";
import path from "node:path";
import { pushCurriculum } from "../lib/fb.mjs";
import { IELTS_FACTS } from "./ielts-facts.mjs";
import { coursesCliName, runCoursesCli } from "./cli.mjs";
import { briefBlock, langDirective } from "./course-lang.mjs";

const root = process.cwd();
const file = path.join(root, "src/data/courses/curriculum.json");
const curriculum = JSON.parse(fs.readFileSync(file, "utf8"));

const argv = process.argv.slice(2);
const flag = (name) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : "";
};
const positional = argv.filter((a) => !a.startsWith("--"));
const skillKey = (positional[0] || "").toLowerCase();
const hint = positional[1] || "";
// Optional: write the course in another language / ground it in a research brief.
const lang = flag("lang");
const brief = flag("brief");
// Force the identity of the course rather than hoping the model obeys the hint.
const forcedSlug = flag("slug");
const forcedTitle = flag("title");
// A course whose lessons are one-per-book needs more than 15 slots; keep a
// ceiling so a typo cannot ask the CLI for a 200-lesson course.
const lessonCount = Math.min(20, Math.max(8, Number(flag("lessons")) || 15));
const words = flag("words");
const skill = curriculum.skills.find((s) => s.key === skillKey);
if (!skill) {
  console.error(`Unknown skill "${skillKey}". Use one of: ${curriculum.skills.map((s) => s.key).join(", ")}`);
  process.exit(1);
}

const existingCourses = skill.courses.map((c) => `${c.title} (${c.slug})`).join("; ") || "(none yet)";
const existingLessons = skill.courses.flatMap((c) => c.lessons.map((l) => l.title)).join("; ");

const forced101 =
  skillKey === "start" &&
  /ielts\s*101|slug\s*ielts-101/i.test(hint);

const prompt = `You are an IELTS curriculum designer. Use the authoritative facts below as ground truth; for anything beyond them, prefer official sources (ielts.org, British Council, IDP IELTS, Cambridge) and browse the web to verify. Everything must reflect the real, current test — invent no fake question types, criteria, or format details.

${IELTS_FACTS}
${langDirective(lang)}${brief ? briefBlock(brief) : ""}
Design ONE NEW course for the "${skill.title}" section of an IELTS Academic prep app.${hint ? `\nDesired theme/angle: ${hint}` : ""}
Every lesson must teach a real, distinct, genuinely useful sub-skill for "${skill.title}" — grounded in the format and criteria above, not invented.
${forced101 ? `
HARD CONSTRAINTS FOR THIS COURSE:
- title must be exactly: IELTS 101
- slug must be exactly: ielts-101
- This is a beginner whole-exam overview (all four skills + scoring + study habits), not a deep dive into one skill.
- Order lessons foundational → exam-week ready.
` : ""}
It must NOT duplicate these existing courses: ${existingCourses}
It must NOT repeat these existing lesson topics: ${existingLessons || "(none yet)"}

Output RAW JSON ONLY (no markdown, no fences) for a single course object:
{
  "slug": "kebab-unique-course-slug",
  "title": "course title",
  "blurb": "one-sentence course description",
  "lessons": [
    { "slug": "kebab-unique-within-course", "title": "short punchy lesson title", "summary": "one sentence on what it covers", "minutes": 10 }
  ]
}

Requirements:
- EXACTLY ${lessonCount} lessons, ordered foundational -> advanced, each distinct and genuinely useful for this skill.
- The JSON KEYS stay in English; every VALUE except "slug" is written in the course language above (slugs are always ASCII kebab-case).
- slug must be unique vs the existing course slugs.
- minutes between 7 and 15.
- Valid JSON, no trailing commas. RAW JSON ONLY.`;

console.log(`Generating a new ${skill.title} course via ${coursesCliName()}…`);
const out = runCoursesCli(prompt, { timeoutMs: 180_000 });

let raw = out.trim().replace(/^```(json)?/i, "").replace(/```$/i, "").trim();
raw = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
const course = JSON.parse(raw);

if (forced101) {
  course.slug = "ielts-101";
  course.title = "IELTS 101";
}
if (forcedSlug) course.slug = forcedSlug;
if (forcedTitle) course.title = forcedTitle;

if (!course.slug || !course.title || !Array.isArray(course.lessons) || course.lessons.length < lessonCount) {
  console.error("Generated course failed validation:", JSON.stringify(course).slice(0, 200));
  process.exit(1);
}
// Keep exactly the requested count if the model overshoots.
course.lessons = course.lessons.slice(0, lessonCount);
// Persist the language + brief so gen/verify regenerate this course the same way.
if (lang) course.lang = lang;
if (brief) course.brief = brief;
if (words) course.words = words;

if (skill.courses.some((c) => c.slug === course.slug)) {
  console.error(`Course slug "${course.slug}" already exists for ${skill.key}. Re-run for a different one.`);
  process.exit(1);
}

skill.courses.push(course);
fs.writeFileSync(file, JSON.stringify(curriculum, null, 2) + "\n");
console.log(`Added "${course.title}" (${course.lessons.length} lessons) to ${skill.key}.`);

// Keep Firestore (the runtime source of truth) in sync with the local file.
await pushCurriculum(curriculum);
console.log("Synced curriculum → Firestore (curriculum/ielts).");
console.log("Next: run  node scripts/courses/gen-lessons.mjs  to write the lesson MDX (resumable, auto-syncs to Firestore).");
