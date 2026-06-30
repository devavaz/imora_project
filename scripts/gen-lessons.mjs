// Generate long MDX lesson bodies for every curriculum lesson via the Gemini CLI.
// Resumable: skips lessons whose .mdx already exists. Run: node scripts/gen-lessons.mjs
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pushCurriculum, pushLesson } from "./lib/fb.mjs";
import { IELTS_FACTS, ACCURACY_RULES } from "./courses/ielts-facts.mjs";
import { LESSON_SHAPES, EXAMPLE_DOMAINS, VARIETY_RULES } from "./courses/lesson-style.mjs";

const root = process.cwd();
const curriculum = JSON.parse(fs.readFileSync(path.join(root, "src/data/courses/curriculum.json"), "utf8"));
const outRoot = path.join(root, "src/data/courses/lessons");

function gen(promptText) {
  return execFileSync("gemini", ["-y", "--skip-trust", "-p", promptText], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
    timeout: 150000, // don't let a hung browse stall the whole run
    killSignal: "SIGKILL",
  });
}

function clean(s) {
  return s
    .trim()
    .replace(/^```(mdx|markdown|md)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

// Rotating lesson "shapes" + example domains so consecutive lessons don't feel
// formulaic. Shape and domain advance on DIFFERENT cycles (14 vs 12) so their
// pairing keeps changing across a course.
const STYLES = LESSON_SHAPES;

const total = curriculum.skills.reduce((a, s) => a + s.courses.reduce((b, c) => b + c.lessons.length, 0), 0);
let done = 0, made = 0, skipped = 0, failed = 0, gi = 0;

for (const s of curriculum.skills) {
  for (const c of s.courses) {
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
      const prompt = `You are an expert IELTS teacher writing one lesson for an IELTS Academic prep app. Your goal: a detailed, genuinely useful, FACTUALLY CORRECT lesson a Band 7-8 candidate can act on — no filler, no fabrication.

${IELTS_FACTS}

GROUNDING: The facts above are settled — use them and do not restate the test format incorrectly. For anything specific NOT covered above (e.g. fine details, current-year guidance), rely on official sources (ielts.org, British Council, IDP IELTS, Cambridge) and browse the web to verify if unsure. If you cannot verify a specific claim, leave it out.

${ACCURACY_RULES}

LESSON TO WRITE
Skill: ${s.title}
Course: ${c.title}
Lesson ${i + 1} of ${c.lessons.length}: ${l.title}
Focus: ${l.summary}
Write 800-1000 words, teaching this ONE focus clearly and deeply.

${VARIETY_RULES}
This lesson's structural approach: ${style}
Where you need an example topic, draw it from: ${domain} (adapt naturally; don't force it).

FORMAT
Use markdown headings (## and ###) with SPECIFIC, descriptive titles, short paragraphs, lists where they help, tables where useful, and **bold** for key terms.
Make it visual with these components (and ONLY these), where they genuinely help — aim for 2-4 across the lesson, each on its own lines with a blank line before and after:
- <Callout type="tip|note|warning|example">short helpful text</Callout>
- <Flow steps="First|Second|Third" />  (a process/strategy as a flow diagram)
- <Steps><Step>first action</Step><Step>second action</Step></Steps>  (a numbered method)
- <Compare><Do>good approach</Do><Dont>what to avoid</Dont></Compare>
- <BandScale band="7" />  (illustrate a band level)
- <KeyTerm>term</KeyTerm>  (inline-highlight a key term)

OUTPUT RULES
- Output ONLY the markdown body. Do NOT include the lesson title as an H1 heading.
- Use ONLY the components listed above and always close every tag. No other HTML tags, no code fences, no curly braces. Outside those components avoid the characters < and > (write "less than" / "greater than").
- No frontmatter, no commentary, no "Sources" list — just the lesson body.`;
      try {
        const out = clean(gen(prompt));
        if (out.length < 200) throw new Error("output too short");
        fs.writeFileSync(file, out + "\n");
        await pushLesson(s.key, c.slug, l.slug, out + "\n");
        made++;
        console.log(`[${done}/${total}] ok   ${s.key}/${c.slug}/${l.slug} (${out.length}b) → Firestore`);
      } catch (e) {
        failed++;
        console.log(`[${done}/${total}] FAIL ${s.key}/${c.slug}/${l.slug}: ${String(e.message).slice(0, 100)}`);
      }
    }
  }
}

// Ensure the curriculum doc is in sync too (cheap, idempotent).
await pushCurriculum(curriculum);

console.log(`\nDONE made=${made} skipped=${skipped} failed=${failed} total=${total} (lessons + curriculum synced to Firestore)`);
