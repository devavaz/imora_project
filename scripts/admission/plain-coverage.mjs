// Which facts a reader acts on did the plain rewrite lose?
//
//   npm run admission:plain-coverage -- japan
//
// Reads the verified lessons snapshotted in `.tmp/admission-plain/<pkg>/source/`
// and the rewritten package (the drafts in out/ where they exist, else the
// lessons already written) and lists every fee, sum, deadline or language level
// whose figure appears nowhere in the rewrite, under the lesson that now owns
// it. Run it after `admission:plain` and before `--write`; a loss worth keeping
// is fixed with `admission:plain -- <pkg> --only=<slug> --force`, which hands
// the writer that lesson's key facts.
import fs from "node:fs";
import path from "node:path";
import { lostFacts } from "./key-facts.mjs";
import { lessonText } from "./lesson-check.mjs";
import { lessonsDirFor, loadPlan, root, withPlainProposal } from "./plan.mjs";

const packageSlug = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!packageSlug) {
  console.error("usage: admission:plain-coverage -- <package>");
  process.exit(1);
}
const plan = withPlainProposal(loadPlan(packageSlug));
const work = path.join(root, ".tmp/admission-plain", plan.package);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

const rewritten = (slug) => {
  const draft = path.join(work, "out", `${slug}.json`);
  if (fs.existsSync(draft)) return readJson(draft).blocks;
  const written = path.join(lessonsDirFor(plan), `${slug}.json`);
  return fs.existsSync(written) ? readJson(written) : [];
};
const source = (slug) => {
  const file = path.join(work, "source", `${slug}.json`);
  return fs.existsSync(file) ? readJson(file) : null;
};

const packageText = plan.lessons.map((l) => lessonText(rewritten(l.slug))).join(" ");
let lost = 0;
for (const lesson of plan.lessons) {
  const sources = [lesson.slug, ...(lesson.plain?.from ?? [])].map(source).filter(Boolean);
  const facts = lostFacts(sources, packageText);
  if (!facts.length) continue;
  lost += facts.length;
  console.log(`\n${lesson.slug}`);
  for (const f of facts) console.log(`  - ${f.text.slice(0, 220)}`);
}
console.log(lost ? `\n${lost} key fact(s) lost in ${plan.package}` : `${plan.package}: no key fact lost`);
process.exit(lost ? 1 : 0);
