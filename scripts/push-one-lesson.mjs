// One-off: push a single lesson's local .mdx body to Firestore.
// Usage: node scripts/push-one-lesson.mjs <skill> <courseId> <lessonId>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pushLesson } from "./lib/fb.mjs";

const [skill, courseId, lessonId] = process.argv.slice(2);
if (!skill || !courseId || !lessonId) {
  console.error("Usage: node scripts/push-one-lesson.mjs <skill> <courseId> <lessonId>");
  process.exit(1);
}

const file = join(process.cwd(), "src/data/courses/lessons", skill, courseId, `${lessonId}.mdx`);
const body = readFileSync(file, "utf8");

await pushLesson(skill, courseId, lessonId, body);
console.log(`✓ Pushed ${skill}__${courseId}__${lessonId} (${body.length} chars)`);
process.exit(0);
