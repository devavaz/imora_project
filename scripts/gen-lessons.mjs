// Generate long MDX lesson bodies for every curriculum lesson via the courses CLI
// (agy by default). Resumable: skips lessons whose .mdx already exists.
//
//   node scripts/gen-lessons.mjs
//   node scripts/gen-lessons.mjs start ielts-101
import fs from "node:fs";
import path from "node:path";
import { pushCurriculum, pushLesson } from "./lib/fb.mjs";
import { IELTS_FACTS, ACCURACY_RULES } from "./courses/ielts-facts.mjs";
import {
  LESSON_SHAPES,
  EXAMPLE_DOMAINS,
  VARIETY_RULES,
  VOICE,
} from "./courses/lesson-style.mjs";
import { coursesCliName, runCoursesCli } from "./courses/cli.mjs";

const root = process.cwd();
const curriculum = JSON.parse(
  fs.readFileSync(path.join(root, "src/data/courses/curriculum.json"), "utf8"),
);
const outRoot = path.join(root, "src/data/courses/lessons");

const positional = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const onlySkill = positional[0]?.toLowerCase();
const onlyCourse = positional[1];

// Original Task 1 teaching figures (SVG). Matched into lessons by keyword so
// visual-type courses get real charts/maps/processes, not text-only descriptions.
const figuresManifestPath = path.join(
  root,
  "public/courses/writing/task-1/manifest.json",
);
const FIGURES = fs.existsSync(figuresManifestPath)
  ? JSON.parse(fs.readFileSync(figuresManifestPath, "utf8")).figures || []
  : [];

function pickFigures(skillKey, course, lesson) {
  if (skillKey !== "writing" || !FIGURES.length) return [];
  const hay =
    `${course.slug} ${course.title} ${lesson.slug} ${lesson.title} ${lesson.summary}`.toLowerCase();
  const hits = FIGURES.filter((f) =>
    (f.keywords || []).some((k) => hay.includes(String(k).toLowerCase())),
  );
  if (hits.length) return hits.slice(0, 2);
  const visualCourse = /visual|task-1|task1|chart|graph|diagram|map/.test(
    `${course.slug} ${course.title}`.toLowerCase(),
  );
  if (!visualCourse) return [];
  const idx =
    Math.abs([...lesson.slug].reduce((a, ch) => a + ch.charCodeAt(0), 0)) %
    FIGURES.length;
  return [FIGURES[idx]];
}

function figureBlock(figures) {
  if (!figures.length) return "";
  const lines = figures.map((f) => {
    const caption = (f.caption || "").replace(/"/g, "'");
    const alt = (f.alt || "").replace(/"/g, "'");
    return `- Include EXACTLY this tag near the top (after the opening hook, before deep strategy):\n  <Figure src="${f.src}" alt="${alt}" caption="${caption}" />\n  Teach FROM this image: use its categories, years, units and trends in your worked examples. Do not invent different data that contradicts the figure.`;
  });
  return `\nFIGURES FOR THIS LESSON (required — these are original teaching assets, not official IELTS items):\n${lines.join("\n")}\n`;
}

function clean(s) {
  return s
    .trim()
    .replace(/^```(mdx|markdown|md)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

const STYLES = LESSON_SHAPES;

const skills = onlySkill
  ? curriculum.skills.filter((s) => s.key === onlySkill)
  : curriculum.skills;

const total = skills.reduce(
  (a, s) =>
    a +
    s.courses
      .filter((c) => !onlyCourse || c.slug === onlyCourse)
      .reduce((b, c) => b + c.lessons.length, 0),
  0,
);

let done = 0,
  made = 0,
  skipped = 0,
  failed = 0,
  gi = 0;

console.log(`Generating lessons via ${coursesCliName()} (scope: ${onlySkill || "all"}${onlyCourse ? `/${onlyCourse}` : ""})…`);

for (const s of skills) {
  for (const c of s.courses) {
    if (onlyCourse && c.slug !== onlyCourse) continue;
    const dir = path.join(outRoot, s.key, c.slug);
    fs.mkdirSync(dir, { recursive: true });
    for (const [i, l] of c.lessons.entries()) {
      done++;
      const idx = gi++;
      const style = STYLES[idx % STYLES.length];
      const domain = EXAMPLE_DOMAINS[idx % EXAMPLE_DOMAINS.length];
      const file = path.join(dir, `${l.slug}.mdx`);
      if (fs.existsSync(file) && fs.statSync(file).size > 300) {
        skipped++;
        console.log(`[${done}/${total}] skip ${s.key}/${c.slug}/${l.slug}`);
        continue;
      }
      const figures = pickFigures(s.key, c, l);
      const prompt = `You are an expert IELTS teacher writing one lesson for an IELTS Academic prep app. Your goal: a detailed, genuinely useful, FACTUALLY CORRECT lesson a Band 6–7 beginner (or Band 7–8 for advanced courses) can act on — no filler, no fabrication.

${IELTS_FACTS}

GROUNDING: The facts above are settled — use them and do not restate the test format incorrectly. For anything specific NOT covered above (e.g. fine details, current-year guidance), rely on official sources (ielts.org, British Council, IDP IELTS, Cambridge) and browse the web to verify if unsure. If you cannot verify a specific claim, leave it out.

${ACCURACY_RULES}

${VOICE}

LESSON TO WRITE
Skill: ${s.title}
Course: ${c.title}
Lesson ${i + 1} of ${c.lessons.length}: ${l.title}
Focus: ${l.summary}
Write 800-1000 words (overview / 101 lessons may be a bit punchier if that teaches better), teaching this ONE focus clearly and deeply.
${figureBlock(figures)}
${VARIETY_RULES}
This lesson's structural approach: ${style}
Where you need an example topic, draw it from: ${domain} (adapt naturally; don't force it). Prefer aligning examples with any FIGURES above when present.

FORMAT
Use markdown headings (## and ###) with SPECIFIC, descriptive titles, short paragraphs, lists where they help, tables where useful, and **bold** for key terms.
Make it visual with these components (and ONLY these), where they genuinely help — aim for 2-4 across the lesson, each on its own lines with a blank line before and after:
- <Callout type="tip|note|warning|example">short helpful text</Callout>
- <Flow steps="First|Second|Third" />  (a process/strategy as a flow diagram)
- <Steps><Step>first action</Step><Step>second action</Step></Steps>  (a numbered method)
- <Compare><Do>good approach</Do><Dont>what to avoid</Dont></Compare>
- <BandScale band="7" />  (illustrate a band level)
- <KeyTerm>term</KeyTerm>  (inline-highlight a key term)
- <Figure src="/path.svg" alt="short alt" caption="short caption" />  (self-closing; ONLY when a FIGURES block above requires it — copy the tag exactly)

OUTPUT RULES
- Output ONLY the markdown body. Do NOT include the lesson title as an H1 heading.
- Use ONLY the components listed above and always close every tag. No other HTML tags, no code fences, no curly braces. Outside those components avoid the characters < and > (write "less than" / "greater than").
- No frontmatter, no commentary, no "Sources" list — just the lesson body.`;
      try {
        const out = clean(runCoursesCli(prompt, { timeoutMs: 180_000 }));
        if (out.length < 200) throw new Error("output too short");
        fs.writeFileSync(file, out + "\n");
        await pushLesson(s.key, c.slug, l.slug, out + "\n");
        made++;
        console.log(
          `[${done}/${total}] ok   ${s.key}/${c.slug}/${l.slug} (${out.length}b) → Firestore`,
        );
      } catch (e) {
        failed++;
        console.log(
          `[${done}/${total}] FAIL ${s.key}/${c.slug}/${l.slug}: ${String(e.message).slice(0, 100)}`,
        );
      }
    }
  }
}

await pushCurriculum(curriculum);

console.log(
  `\nDONE made=${made} skipped=${skipped} failed=${failed} total=${total} (lessons + curriculum synced to Firestore)`,
);
