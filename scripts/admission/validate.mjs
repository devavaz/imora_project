// Static check over every generated admission lesson on disk.
//
// The bodies are `.json` cast to `AdmissionLessonBlock[]` on import, so tsc
// cannot see inside them: a ragged table row, an unknown block kind or a missing
// field is not a type error, it is a silently misrendered lesson. This is the
// check that stands in for the compiler, and it runs the same `checkBlocks` the
// generator gates on — so a lesson cannot pass generation and fail here.
//
// Usage: node scripts/admission/validate.mjs [package] [--only=a,b]
import fs from "node:fs";
import path from "node:path";
import { loadPlan, lessonsDirFor, parseArgs, wordBounds, root, BLOCK_KINDS } from "./plan.mjs";
import { checkBlocks, wordCount, lessonText } from "./lesson-check.mjs";

const { packageSlug, only } = parseArgs(process.argv.slice(2));
const plan = loadPlan(packageSlug);
const dir = lessonsDirFor(plan);

const sourcesFile = path.join(root, "src/data/admission/sources", `${plan.package}.json`);
const sources = fs.existsSync(sourcesFile)
  ? JSON.parse(fs.readFileSync(sourcesFile, "utf8")).lessons || {}
  : {};

// Uzbek Latin uses ASCII letters, so "does this read as Uzbek" cannot be a
// character test. Counting function words works because the populations do not
// overlap — the same approach `localize-lessons.mjs` settled on for courses.
const UZ_MARKERS =
  /\b(va|bu|uchun|bilan|emas|lekin|ammo|yoki|ham|har|qanday|nima|siz|sizning|bo['’]?ladi|kerak|degan|shuning|agar|qilish|qiladi|o['’]?sha|birinchi|keyin|faqat|ko['’]?p|barcha)\b/gi;

let problems = 0;
let checked = 0;
const missing = [];

for (const lesson of plan.lessons) {
  if (only && !only.has(lesson.slug)) continue;
  const file = path.join(dir, `${lesson.slug}.json`);
  if (!fs.existsSync(file)) {
    missing.push(lesson.slug);
    continue;
  }
  checked++;

  let blocks;
  try {
    blocks = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    console.error(`✗ ${lesson.slug} — invalid JSON: ${err.message}`);
    problems++;
    continue;
  }

  const [minWords, maxWords] = wordBounds(plan, lesson);
  const bad = checkBlocks(blocks, { minWords, maxWords, kinds: BLOCK_KINDS });

  const text = lessonText(blocks);
  const uz = (text.match(UZ_MARKERS) || []).length;
  if (uz < 25) {
    bad.push(`reads as ${uz} Uzbek function words — the package is Uzbek`);
  }
  // A lesson that never names a year is a lesson whose figures cannot be
  // judged stale, which is the one thing the contract will not allow.
  if (!/\b(19|20)\d{2}\b/.test(text)) {
    bad.push("no year appears anywhere — every figure must state its reference period");
  }
  if (!sources[lesson.slug]?.length) {
    bad.push("no sources entry — run admission:sources");
  }

  if (bad.length) {
    console.error(`✗ ${lesson.slug}`);
    bad.forEach((b) => console.error(`    ${b}`));
    problems += bad.length;
  } else {
    const kinds = [...new Set(blocks.map((b) => b.kind))];
    console.log(
      `✓ ${lesson.slug} — ${wordCount(blocks)} words, ${blocks.length} blocks, ` +
        `${sources[lesson.slug].length} sources (${kinds.join(", ")})`,
    );
  }
}

if (missing.length) {
  console.log(`\nnot written yet (${missing.length}): ${missing.join(", ")}`);
}
console.log(`\n${checked} lesson(s) checked · ${problems} problem(s)`);
if (problems) process.exitCode = 1;
