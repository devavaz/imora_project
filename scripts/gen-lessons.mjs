// Generate long MDX lesson bodies for every curriculum lesson via the Gemini CLI.
// Resumable: skips lessons whose .mdx already exists. Run: node scripts/gen-lessons.mjs
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const curriculum = JSON.parse(fs.readFileSync(path.join(root, "src/data/courses/curriculum.json"), "utf8"));
const outRoot = path.join(root, "src/data/courses/lessons");

function gen(promptText) {
  return execFileSync("gemini", ["-y", "--skip-trust", "-p", promptText], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function clean(s) {
  return s
    .trim()
    .replace(/^```(mdx|markdown|md)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

const total = curriculum.skills.reduce((a, s) => a + s.courses.reduce((b, c) => b + c.lessons.length, 0), 0);
let done = 0, made = 0, skipped = 0, failed = 0;

for (const s of curriculum.skills) {
  for (const c of s.courses) {
    const dir = path.join(outRoot, s.key, c.slug);
    fs.mkdirSync(dir, { recursive: true });
    c.lessons.forEach((l, i) => {
      done++;
      const file = path.join(dir, `${l.slug}.mdx`);
      if (fs.existsSync(file) && fs.statSync(file).size > 300) {
        skipped++;
        console.log(`[${done}/${total}] skip ${s.key}/${c.slug}/${l.slug}`);
        return;
      }
      const prompt = `You are an expert IELTS coach. BEFORE writing, browse the web to ground this lesson in the latest, most trustworthy and up-to-date IELTS guidance — prefer official sources (ielts.org, British Council, IDP IELTS, Cambridge). Reflect the current test format and avoid outdated or unverified claims.

Then write the full lesson content for an IELTS Academic prep app, in GitHub-Flavored Markdown.

Skill: ${s.title}
Course: ${c.title}
Lesson ${i + 1} of ${c.lessons.length}: ${l.title}
Focus: ${l.summary}

Write 800-1000 words teaching this lesson to a candidate aiming for Band 7-8. Use markdown headings (## and ###), short paragraphs, bullet and numbered lists, **bold** key terms, and > blockquote tips. Include: a brief intro, the core concept/strategy explained clearly, at least one concrete worked example (a realistic sample question and how to approach it), a numbered step-by-step method, common mistakes to avoid, and a short recap.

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
        made++;
        console.log(`[${done}/${total}] ok   ${s.key}/${c.slug}/${l.slug} (${out.length}b)`);
      } catch (e) {
        failed++;
        console.log(`[${done}/${total}] FAIL ${s.key}/${c.slug}/${l.slug}: ${String(e.message).slice(0, 100)}`);
      }
    });
  }
}

console.log(`\nDONE made=${made} skipped=${skipped} failed=${failed} total=${total}`);
