// Generate long MDX lesson bodies for every curriculum lesson via the Gemini CLI.
// Resumable: skips lessons whose .mdx already exists. Run: node scripts/gen-lessons.mjs
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pushCurriculum, pushLesson } from "./lib/fb.mjs";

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

// Rotating lesson "shapes" so consecutive lessons don't feel formulaic.
const STYLES = [
  "Open with a realistic exam scenario or a question a learner just got wrong, then teach the technique through it.",
  "Start by busting a common myth or misconception about this skill, then show what actually works.",
  "Build the whole lesson around ONE worked example, walking through it from start to finish and drawing out the principles as you go.",
  "Use a question-and-answer / FAQ style that answers the real questions learners have about this topic.",
  "Contrast a weak attempt with a strong attempt side by side, then generalise the takeaways.",
  "Start from what examiners reward (the band descriptors) and work backwards to concrete tactics.",
  "Frame it as a short, punchy field guide / checklist the learner can apply immediately, explaining each item.",
  "Tell it as a mini before-and-after improvement story of a candidate raising their band on this skill.",
];

const total = curriculum.skills.reduce((a, s) => a + s.courses.reduce((b, c) => b + c.lessons.length, 0), 0);
let done = 0, made = 0, skipped = 0, failed = 0, gi = 0;

for (const s of curriculum.skills) {
  for (const c of s.courses) {
    const dir = path.join(outRoot, s.key, c.slug);
    fs.mkdirSync(dir, { recursive: true });
    for (const [i, l] of c.lessons.entries()) {
      done++;
      const style = STYLES[gi++ % STYLES.length];
      const file = path.join(dir, `${l.slug}.mdx`);
      if (fs.existsSync(file) && fs.statSync(file).size > 300) {
        skipped++;
        console.log(`[${done}/${total}] skip ${s.key}/${c.slug}/${l.slug}`);
        continue;
      }
      const prompt = `You are an expert IELTS coach. BEFORE writing, browse the web to ground this lesson in the latest, most trustworthy and up-to-date IELTS guidance — prefer official sources (ielts.org, British Council, IDP IELTS, Cambridge). Reflect the current test format and avoid outdated or unverified claims.

Then write the full lesson content for an IELTS Academic prep app, in GitHub-Flavored Markdown.

Skill: ${s.title}
Course: ${c.title}
Lesson ${i + 1} of ${c.lessons.length}: ${l.title}
Focus: ${l.summary}

Write 800-1000 words teaching this lesson to a candidate aiming for Band 7-8.

STRUCTURE THIS LESSON UNIQUELY — do NOT follow a fixed template and do NOT reuse generic section headings. Approach for THIS lesson: ${style} Vary your opening and the order and names of sections so it never feels formulaic. It must still teach the core idea clearly, include at least one concrete worked example, and give actionable tactics — but weave those into the chosen approach naturally instead of a rigid intro/concept/steps/mistakes/recap checklist.

Use markdown headings (## and ###) with SPECIFIC, descriptive titles (never generic ones like "Introduction", "Overview", "Conclusion" or "Recap"), short paragraphs, lists where they help, and **bold** key terms.

Make it visual and engaging with these components (and ONLY these), where they genuinely help — aim for 2-4 across the lesson, each on its own lines with a blank line before and after:
- <Callout type="tip|note|warning|example">short helpful text</Callout>
- <Flow steps="First|Second|Third" />  (a process/strategy as a flow diagram)
- <Steps><Step>first action</Step><Step>second action</Step></Steps>  (a numbered method)
- <Compare><Do>good approach</Do><Dont>what to avoid</Dont></Compare>
- <BandScale band="7" />  (illustrate a band level)
- <KeyTerm>term</KeyTerm>  (inline-highlight a key term)

Rules:
- Output ONLY the markdown body. Do NOT include the lesson title as an H1 heading.
- Use ONLY the components listed above and always close every tag. No other HTML tags, no code fences, no curly braces. Outside those components avoid the characters < and > (write "less than" / "greater than").
- Keep using normal markdown too: ## and ### headings, paragraphs, **bold**, bullet/numbered lists, and tables.
- No frontmatter, no commentary before or after.`;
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
