// Fact-check a rewritten package's load-bearing claims against official pages,
// through Parallel — the step AGENT.md asks for before a plain rewrite ships.
//
//   npm run admission:plain-check -- germany     # → .tmp/admission-plain/germany/check.json
//
// Run it on the dry-run output (`.tmp/admission-plain/<pkg>/out/`), before
// `admission:plain --write`. The rewrite can only restate what the lessons
// already said, and those were researched a year earlier; on Italy the
// check caught a visa money figure, a grant minimum and two deadlines that
// had moved, and an embassy route that had changed. None of the guards in
// plain-rewrite.mjs can see that — a stale figure is still "in the source".
//
// Two steps: the AI CLI (agy-json, AI_CLI=codex by preference) picks the claims
// a reader would act on — fees, money for the visa, deadlines, work limits,
// which office — and Parallel checks each as its own task, all at once. The
// report is read by hand; a changed figure is corrected in the lesson and its
// official URL added to `sources/<pkg>.json`.
import fs from "node:fs";
import path from "node:path";
import { askJson } from "../lib/agy-json.mjs";
import { runParallelTask } from "../lib/parallel.mjs";
import { lessonText } from "./lesson-check.mjs";
import { loadPlan, root } from "./plan.mjs";

const packageSlug = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!packageSlug) {
  console.error("usage: admission:plain-check -- <package>");
  process.exit(1);
}
const plan = loadPlan(packageSlug);
const work = path.join(root, ".tmp/admission-plain", plan.package);
const outDir = path.join(work, "out");

const lessons = plan.lessons
  .filter((l) => fs.existsSync(path.join(outDir, `${l.slug}.json`)))
  .map((l) => ({ slug: l.slug, ...JSON.parse(fs.readFileSync(path.join(outDir, `${l.slug}.json`), "utf8")) }));
if (!lessons.length) {
  console.error(`no rewritten lessons in ${path.relative(root, outDir)} — run admission:plain first`);
  process.exit(1);
}

const claims = await askJson(
  "admission-plain-claims",
  `Below are the lessons of a study-abroad course about ${plan.package}, in Uzbek.
List the 6 to 10 load-bearing factual claims a reader would act on and that can go stale:
tuition or fee amounts, the money a visa requires, application or grant deadlines, legal
work-hour limits, post-study stay periods, which office or portal handles a step, test or
certificate requirements. One claim per item, stated in English, precise, with the figure and
the year the lesson gives. Skip general advice.

${lessons.map((l) => `## ${l.slug}\n${lessonText(l.blocks)}`).join("\n\n")}

Reply with ONE JSON object only: {"claims":[{"lesson":"<slug>","claim":"..."}]}`,
  {
    timeoutMs: 300_000,
    retries: 2,
    validate: (r) =>
      Array.isArray(r?.claims) && r.claims.length >= 4 && r.claims.every((c) => c.lesson && c.claim)
        ? ""
        : "reply must be {claims:[{lesson, claim}]} with at least 4 claims",
  },
);

console.log(`checking ${claims.claims.length} claims with Parallel…`);
const results = await Promise.all(
  claims.claims.map(async (c) => {
    try {
      const text = await runParallelTask(
        `Check this claim about studying in ${plan.package} against OFFICIAL sources only
(government ministries, immigration authorities, embassies and consulates serving Uzbekistan,
universities' own pages). Today is ${new Date().toISOString().slice(0, 10)}; the reader applies for
the next intake. Say whether it is confirmed for the current or next intake, outdated (true for an
earlier year, changed since), wrong, or unverifiable from official pages.

Claim: ${c.claim}`,
        { schema: "claim", timeoutMs: 600_000 },
      );
      return { ...c, ...JSON.parse(text) };
    } catch (e) {
      return { ...c, verdict: "error", note: e.message };
    }
  }),
);

fs.writeFileSync(path.join(work, "check.json"), JSON.stringify(results, null, 2) + "\n");
for (const r of results) {
  const mark = { confirmed: "✓", outdated: "↻", wrong: "✗", unverifiable: "?", error: "!" }[r.verdict] ?? "·";
  console.log(`${mark} [${r.lesson}] ${r.claim}`);
  if (r.verdict !== "confirmed") console.log(`    → ${r.current ?? ""} (${r.year ?? ""}) ${r.note}\n      ${r.url ?? ""}`);
}
