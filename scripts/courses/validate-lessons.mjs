/**
 * Static check on generated lesson MDX before it is published.
 *
 * The lesson page renders these bodies through MDXRemote, so a stray `{`, an
 * unclosed component or an invented tag is not a cosmetic problem — it throws at
 * render time and the lesson 500s in production. This catches all of that on disk.
 *
 *   node scripts/courses/validate-lessons.mjs                 # every lesson
 *   node scripts/courses/validate-lessons.mjs start ielts-101 # one course
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, basename } from "node:path";

const [onlySkill, onlyCourse] = process.argv.slice(2).filter((a) => !a.startsWith("--"));

// The static rules below catch the usual damage, but the only real authority on
// whether a body renders is the MDX compiler the lesson page uses. It ships as a
// transitive dep of next-mdx-remote, so it is imported optionally: present in a
// normal install, skipped rather than fatal if the tree is pruned.
let compileMdx = null;
let remarkGfm = null;
try {
  ({ compile: compileMdx } = await import("@mdx-js/mdx"));
  remarkGfm = (await import("remark-gfm")).default;
} catch {
  console.log("note: @mdx-js/mdx unavailable — running static checks only");
}

// Kept in sync with the component map in
// src/app/courses/[skill]/[courseId]/[lessonId]/page.tsx.
const ALLOWED = new Set([
  "Callout", "Flow", "Steps", "Step", "Compare", "Do", "Dont", "BandScale", "KeyTerm", "Figure",
]);
const SELF_CLOSING = new Set(["Flow", "BandScale", "Figure"]);

const DIR = "src/data/courses/lessons";
if (!existsSync(DIR)) { console.error(`✗ ${DIR} not found`); process.exit(1); }

const files = [];
(function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p);
    else if (entry.endsWith(".mdx")) files.push(p);
  }
})(DIR);

let checked = 0;
const problems = [];

for (const file of files) {
  const parts = file.split("/");
  const skill = parts.at(-3);
  const course = parts.at(-2);
  if (onlySkill && skill !== onlySkill) continue;
  if (onlyCourse && course !== onlyCourse) continue;
  checked++;

  const body = readFileSync(file, "utf8");
  const id = `${skill}/${course}/${basename(file, ".mdx")}`;
  const fail = (msg) => problems.push(`${id}: ${msg}`);

  // MDX would read these as a JS expression.
  if (/[{}]/.test(body)) fail(`curly braces (MDX expression) — ${(body.match(/.{0,30}[{}].{0,30}/) || [])[0]?.trim()}`);
  if (/\$\$?[^$\n]*[\\^_][^$\n]*\$/.test(body)) fail("LaTeX maths left in the body");
  if (/^# /m.test(body)) fail("H1 heading (the shell renders the title already)");
  if (/```/.test(body)) fail("code fence");

  // Tag balance + whitelist.
  const open = new Map();
  // Attribute values may themselves contain ">" (e.g. Flow steps="A -> B"), so
  // quoted strings have to be consumed before the closing bracket is honoured.
  for (const m of body.matchAll(/<(\/?)([A-Z][A-Za-z]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g)) {
    const [, closing, name, attrs, selfClosed] = m;
    if (!ALLOWED.has(name)) { fail(`unknown component <${name}>`); continue; }
    if (selfClosed) {
      if (!SELF_CLOSING.has(name) && !attrs.trim()) fail(`<${name} /> used empty`);
      continue;
    }
    if (closing) open.set(name, (open.get(name) ?? 0) - 1);
    else open.set(name, (open.get(name) ?? 0) + 1);
  }
  for (const [name, n] of open) {
    if (n > 0) fail(`${n} unclosed <${name}>`);
    if (n < 0) fail(`${-n} stray </${name}>`);
  }
  if (/<Figure(?:"[^"]*"|'[^']*'|[^>"'])*?(?<!\/)>/.test(body)) fail("<Figure> must be self-closing");

  const words = body.replace(/<[^>]*>/g, " ").split(/\s+/).filter(Boolean).length;
  if (words < 450) fail(`only ${words} words`);

  if (compileMdx) {
    try {
      await compileMdx(body, { remarkPlugins: [remarkGfm] });
    } catch (e) {
      fail(`MDX will not compile — ${String(e.message).split("\n")[0]}`);
    }
  }
}

if (problems.length) {
  console.log(problems.map((p) => `  ✗ ${p}`).join("\n"));
  console.log(`\n${problems.length} problem(s) in ${checked} lesson(s)`);
  process.exit(1);
}
console.log(`✓ ${checked} lesson(s) valid`);
