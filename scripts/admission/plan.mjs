// Shared plumbing for the admission-package lesson pipeline.
//
// An admission package is NOT a course: it has no entry in
// `src/data/courses/curriculum.json`, no MDX, and no Neon row. Its lessons ship
// from `src/data/admission/` as typed block JSON (see `packages.tsx` → the
// `AdmissionLessonBlock` union), which is why this pipeline is a sibling of
// `scripts/courses/` rather than a flag on it. What it does reuse is the CLI
// runner, so `COURSES_CLI=gemini` still switches both.
//
// The plan file is the spine: lesson order, slugs, titles, minutes, and the
// per-lesson `shape`/`domain`/`must` hints that keep fifteen lessons from being
// stamped from one mould.
import fs from "node:fs";
import path from "node:path";

export const root = process.cwd();

export function planPath(packageSlug) {
  return path.join(root, "scripts/admission/plan", `${packageSlug}.json`);
}

export function loadPlan(packageSlug) {
  const file = planPath(packageSlug);
  if (!fs.existsSync(file)) {
    console.error(`No plan for package "${packageSlug}" (looked in ${file}).`);
    process.exit(1);
  }
  const plan = JSON.parse(fs.readFileSync(file, "utf8"));
  plan.package = plan.package || packageSlug;
  return plan;
}

/**
 * What the package is FOR, in one clause, injected into the research and writing
 * prompts. Foundation teaches the decision; a country track teaches an
 * application system, and a writer told to teach "how to choose" while holding a
 * dossier about the permesso di soggiorno writes neither. Defaults to the
 * foundation premise so the original package is unaffected.
 */
export function premiseOf(plan) {
  return plan.premise || "choose which university abroad to apply to";
}

/**
 * The lesson's opening angle — the fact, contradiction or agent sentence it
 * should open on, written into the plan by hand.
 *
 * A ten-lesson procedure package fails in one specific way: every lesson opens
 * by announcing its own topic ("Bu darsda vizani ko’rib chiqamiz"), and the
 * reader stops at lesson three. `shape` fixes how a lesson is BUILT; `hook`
 * fixes where it STARTS, which is the sentence that decides whether the lesson
 * is read at all.
 *
 * It is a research instruction as much as an editorial one, which is why it is
 * injected into the dossier prompt too: a hook the dossier cannot support is a
 * fabrication, and the writer is told to drop it rather than assert it.
 */
export function hookOf(lesson) {
  return lesson?.hook || "";
}

export function briefDirFor(plan) {
  const dir = path.join(root, "scripts/admission/briefs", plan.brief || plan.package);
  if (!fs.existsSync(path.join(dir, "_contract.md"))) {
    console.error(`No _contract.md in ${dir}.`);
    process.exit(1);
  }
  return dir;
}

/** A lesson's dossier, or "" when it has not been researched yet. */
export function dossierFor(briefDir, slug) {
  const file = path.join(briefDir, `${slug}.md`);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}

export function lessonsDirFor(plan) {
  return path.join(root, "src/data/admission/lessons", plan.package);
}

/**
 * Word bounds for one lesson.
 *
 * A single package-wide floor is wrong: a 13-minute lesson and a 15-minute one
 * are not the same length, and holding both to the longer number rejects the
 * short one for being correctly short. Measured across this package the writer
 * lands at 100-135 Uzbek words per declared minute, so the bounds are derived
 * from `minutes` when the plan gives a `wordsPerMinute` band, and fall back to
 * the flat `words` range otherwise.
 */
export function wordBounds(plan, lesson) {
  const wpm = plan.wordsPerMinute;
  if (Array.isArray(wpm) && lesson?.minutes) {
    return [Math.round(lesson.minutes * wpm[0]), Math.round(lesson.minutes * wpm[1])];
  }
  return (plan.words || "1400-1800").split("-").map(Number);
}

export function parseArgs(argv) {
  const positional = argv.filter((a) => !a.startsWith("--"));
  const flag = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const onlyRaw = flag("only");
  return {
    packageSlug: positional[0] || "foundation",
    only: onlyRaw
      ? new Set(onlyRaw.split(",").map((s) => s.trim()).filter(Boolean))
      : null,
    force: argv.includes("--force"),
    dryRun: argv.includes("--dry-run"),
    shard: flag("shard") || null,
  };
}

/**
 * `--shard=i/n` over an ordered list. One lesson is one file, so shards never
 * contend — the same property the course quiz generator relies on.
 */
export function applyShard(items, shard) {
  if (!shard) return items;
  const [iRaw, nRaw] = shard.split("/");
  const i = Number(iRaw);
  const n = Number(nRaw);
  if (!Number.isInteger(i) || !Number.isInteger(n) || n < 1 || i < 1 || i > n) {
    console.error(`Bad --shard=${shard} (expected i/n, 1-based).`);
    process.exit(1);
  }
  return items.filter((_, idx) => idx % n === i - 1);
}

/**
 * The block union, mirrored from `src/data/admission/packages.tsx`. The renderer
 * there is a total switch, so a block kind this pipeline invents but the UI does
 * not implement renders as nothing at all — silently, with no type error, since
 * the JSON is cast on import. This list is what the validator checks against.
 */
export const BLOCK_KINDS = [
  "heading",
  "paragraph",
  "list",
  "checklist",
  "callout",
  "table",
  "stats",
  "compare",
  "task",
  "quote",
];

/**
 * A plain-reading plan proposed by `admission:plain-plan` lives in
 * `.tmp/admission-plain/<pkg>/plan.json` until the rewrite it drives is
 * written. Folding it into the plan file early would declare 7 lessons while
 * the package still ships 10, and the package test fails for every country in
 * the queue. So the rewrite applies it in memory, and `admission:plain
 * --write` saves plan and lessons together.
 */
export function withPlainProposal(plan) {
  if (plan.lessons.some((l) => l.plain)) return plan;
  const file = path.join(root, ".tmp/admission-plain", plan.package, "plan.json");
  if (!fs.existsSync(file)) return plan;
  const proposal = JSON.parse(fs.readFileSync(file, "utf8"));
  const bySlug = new Map(plan.lessons.map((l) => [l.slug, l]));
  plan.lessons = proposal.lessons.map((p) => {
    const plain = { form: p.plain.form, centrepiece: p.plain.centrepiece, owns: p.plain.owns };
    if (p.plain.from?.length) plain.from = p.plain.from;
    return { ...bySlug.get(p.slug), plain, stage: p.stage };
  });
  if (!plan.plainShared) plan.plainShared = loadPlan("italy").plainShared;
  return plan;
}
