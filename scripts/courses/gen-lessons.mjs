// Generate long MDX lesson bodies for every curriculum lesson via the courses CLI
// (agy by default). Resumable: skips lessons whose .mdx already exists.
//
//   node scripts/courses/gen-lessons.mjs
//   node scripts/courses/gen-lessons.mjs start ielts-101
//   node scripts/courses/gen-lessons.mjs start ielts-101 --only=slug-a,slug-b
//
// `--only` exists so a long course can be sharded across several concurrent
// runs. The CLI call is network-bound (unlike TTS synthesis), so N shards over
// disjoint lesson lists finish in roughly 1/N of the wall clock. Keep the lists
// disjoint: the resume guard only checks whether the .mdx already exists, so two
// shards handed the same slug would both write it.
import fs from "node:fs";
import path from "node:path";
import { pushCurriculum, pushLesson } from "../lib/fb.mjs";
import { cleanLessonBody } from "./lesson-clean.mjs";
import { IELTS_FACTS, ACCURACY_RULES } from "./ielts-facts.mjs";
import {
  EXAMPLE_DOMAINS,
  VARIETY_RULES,
  VOICE,
  paletteFor,
  shapesForCourse,
} from "./lesson-style.mjs";
import { coursesCliName, runCoursesCli } from "./cli.mjs";
import { subjectFor } from "./subjects.mjs";
import { briefBlock, langDirective, lessonBriefBlock } from "./course-lang.mjs";

const root = process.cwd();
const curriculum = JSON.parse(
  fs.readFileSync(path.join(root, "src/data/courses/curriculum.json"), "utf8"),
);
const outRoot = path.join(root, "src/data/courses/lessons");
// A long lesson grounded in a research brief needs more than the 3-minute default.
const TIMEOUT_MS = Number(process.env.COURSES_TIMEOUT_MS) || 180_000;

const positional = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const onlySkill = positional[0]?.toLowerCase();
const onlyCourse = positional[1];
const onlyFlag = process.argv.slice(2).find((a) => a.startsWith("--only="));
const onlyLessons = onlyFlag
  ? new Set(onlyFlag.slice("--only=".length).split(",").map((x) => x.trim()).filter(Boolean))
  : null;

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
  const body = s
    .trim()
    .replace(/^```(mdx|markdown|md)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  // Models like to sign off with a report on the task; that is not lesson copy.
  return cleanLessonBody(body).trim();
}

const skills = onlySkill
  ? curriculum.skills.filter((s) => s.key === onlySkill)
  : curriculum.skills;

const total = skills.reduce(
  (a, s) =>
    a +
    s.courses
      .filter((c) => !onlyCourse || c.slug === onlyCourse)
      .reduce(
        (b, c) =>
          b + c.lessons.filter((l) => !onlyLessons || onlyLessons.has(l.slug)).length,
        0,
      ),
  0,
);

let done = 0,
  made = 0,
  skipped = 0,
  failed = 0;

console.log(`Generating lessons via ${coursesCliName()} (scope: ${onlySkill || "all"}${onlyCourse ? `/${onlyCourse}` : ""})…`);

for (const s of skills) {
  for (const c of s.courses) {
    if (onlyCourse && c.slug !== onlyCourse) continue;
    const dir = path.join(outRoot, s.key, c.slug);
    fs.mkdirSync(dir, { recursive: true });
    // Optional per-course overrides (see scripts/courses/course-lang.mjs).
    const courseBrief = c.brief ? briefBlock(c.brief) : "";
    const courseLang = c.lang ? langDirective(c.lang) : "";
    // Shapes rotate WITHIN the course, not across the whole curriculum: a course
    // whose bank is at least as long as its lesson list then uses every shape
    // exactly once, instead of landing wherever the global counter happens to be.
    const shapes = shapesForCourse(c.slug);
    // A course may declare its own subject; that replaces the IELTS factual
    // contract wholesale rather than adding to it (see courses/subjects.mjs).
    const subject = subjectFor(c);
    const words = c.words || "800-1000";
    const domainOffset = [...c.slug].reduce((a, ch) => a + ch.charCodeAt(0), 0);
    for (const [i, l] of c.lessons.entries()) {
      if (onlyLessons && !onlyLessons.has(l.slug)) continue;
      done++;
      // Shape, palette and example domain are all derived from the lesson's
      // position in ITS course, never from a running counter — otherwise a
      // sharded run (--only) would assign a different blueprint to the same
      // lesson than a full run does.
      const style = shapes[i % shapes.length];
      const palette = paletteFor(i);
      const domain = EXAMPLE_DOMAINS[(domainOffset + i) % EXAMPLE_DOMAINS.length];
      const file = path.join(dir, `${l.slug}.mdx`);
      if (fs.existsSync(file) && fs.statSync(file).size > 300) {
        skipped++;
        console.log(`[${done}/${total}] skip ${s.key}/${c.slug}/${l.slug}`);
        continue;
      }
      const figures = pickFigures(s.key, c, l);
      const prompt = `${subject?.writerPersona ?? "You are an expert IELTS teacher writing one lesson for an IELTS Academic prep app. Your goal: a detailed, genuinely useful, FACTUALLY CORRECT lesson a Band 6–7 beginner (or Band 7–8 for advanced courses) can act on — no filler, no fabrication."}

${subject?.facts ?? IELTS_FACTS}

${subject?.grounding ?? "GROUNDING: The facts above are settled — use them and do not restate the test format incorrectly. For anything specific NOT covered above (e.g. fine details, current-year guidance), rely on official sources (ielts.org, British Council, IDP IELTS, Cambridge) and browse the web to verify if unsure. If you cannot verify a specific claim, leave it out."}

${subject?.rules ?? ACCURACY_RULES}

${subject?.voice ?? VOICE}
${courseBrief}${c.brief ? lessonBriefBlock(c.brief, l.slug) : ""}${courseLang}
LESSON TO WRITE
Skill: ${s.title}
Course: ${c.title}
Lesson ${i + 1} of ${c.lessons.length}: ${l.title}
Focus: ${l.summary}
Write ${words} words (overview / 101 lessons may be a bit punchier if that teaches better), teaching this ONE focus clearly and deeply.
${figureBlock(figures)}
${VARIETY_RULES}
This lesson's structural approach: ${style}
COMPONENT PALETTE FOR THIS LESSON (a hard constraint — the neighbouring lessons get different palettes, and using one of each every time is what makes a course look stamped): ${palette}
Where you need an example topic, draw it from: ${domain} (adapt naturally; don't force it). Prefer aligning examples with any FIGURES above when present.

FORMAT
Use markdown headings (## and ###) with SPECIFIC, descriptive titles, short paragraphs, lists where they help, tables where useful, and **bold** for key terms.
Make it visual with these components (and ONLY these), each on its own lines with a blank line before and after:
- <Callout type="tip|note|warning|example">short helpful text</Callout>
- <Flow steps="First|Second|Third" />  (a process/strategy as a flow diagram)
- <Steps><Step>first action</Step><Step>second action</Step></Steps>  (a numbered method)
- <Compare><Do>good approach</Do><Dont>what to avoid</Dont></Compare>
${subject ? "" : "- <BandScale band=\"7\" />  (illustrate a band level)\n"}- <KeyTerm>term</KeyTerm>  (inline-highlight a key term)
- <Figure src="/path.svg" alt="short alt" caption="short caption" />  (self-closing; ONLY when a FIGURES block above requires it — copy the tag exactly)

OUTPUT RULES
- Output ONLY the markdown body. Do NOT include the lesson title as an H1 heading.
- Use ONLY the components listed above and always close every tag. No other HTML tags, no curly braces. Outside those components avoid the characters < and > (write "less than" / "greater than").
- NO code fences anywhere — not even to draw an ASCII box, ladder or diagram. To show a structure use a markdown table or <Flow steps="…" />.
- Inside <Step>, <Do>, <Dont> and <Callout>, write ONE single-line paragraph: no bullet lists, no headings, no blank lines, no line breaks. If a step needs several parts, split it into several <Step> elements.
- No frontmatter, no commentary, no "Sources" list — just the lesson body.${courseLang ? "\n- The whole body, including every heading and component, is in the course language stated above. The English spelling rule in VOICE does not apply — it only governs English words you keep as technical terms." : ""}`;
      try {
        // Code fences are the one format rule models break repeatedly (they want
        // to draw an ASCII diagram), and a fence renders as a grey code block in
        // the middle of a lesson. It is cheaper to ask again than to hand-repair.
        let out = clean(runCoursesCli(prompt, { timeoutMs: TIMEOUT_MS }));
        if (/(^|\n)```/.test(out)) {
          console.log(`[${done}/${total}] retry ${s.key}/${c.slug}/${l.slug}: code fence`);
          out = clean(
            runCoursesCli(
              `${prompt}\n\nYour previous attempt used a code fence (\`\`\`). Write the lesson again with NO code fences at all: render any diagram, ladder or box as a markdown table or a <Flow steps="…" /> instead.`,
              { timeoutMs: TIMEOUT_MS },
            ),
          );
        }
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
