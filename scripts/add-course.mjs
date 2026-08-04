// Add ONE new course (15 lessons) to a skill via the courses CLI (agy by default),
// web-grounded in the latest official IELTS info, then append it to curriculum.json.
//
// Usage:
//   node scripts/add-course.mjs <skill> ["optional course theme/title hint"]
//   # then fill the lesson MDX (resumable):
//   node scripts/gen-lessons.mjs
//
// <skill> is one of: start | listening | reading | writing | speaking
import fs from "node:fs";
import path from "node:path";
import { pushCurriculum } from "./lib/fb.mjs";
import { IELTS_FACTS } from "./courses/ielts-facts.mjs";
import { coursesCliName, runCoursesCli } from "./courses/cli.mjs";

const root = process.cwd();
const file = path.join(root, "src/data/courses/curriculum.json");
const curriculum = JSON.parse(fs.readFileSync(file, "utf8"));

const skillKey = (process.argv[2] || "").toLowerCase();
const hint = process.argv[3] || "";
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
- EXACTLY 15 lessons, ordered foundational -> advanced, each distinct and genuinely useful for this skill.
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

if (!course.slug || !course.title || !Array.isArray(course.lessons) || course.lessons.length < 15) {
  console.error("Generated course failed validation:", JSON.stringify(course).slice(0, 200));
  process.exit(1);
}
// Keep exactly 15 if the model overshoots.
course.lessons = course.lessons.slice(0, 15);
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
console.log("Next: run  node scripts/gen-lessons.mjs  to write the lesson MDX (resumable, auto-syncs to Firestore).");
