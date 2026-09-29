// Frame a country package for plain reading — the half of the Italy rewrite
// that was done by hand, asked of a model and checked here.
//
//   npm run admission:plain-plan -- germany            # propose → .tmp/admission-plain/germany/plan.json
//   npm run admission:plain-plan -- germany --write    # apply it to plan/germany.json by hand (optional:
//                                                      #   admission:plain reads the .tmp proposal and
//                                                      #   --write saves plan and lessons together)
//   npm run admission:plain-plan -- germany --glance   # after the rewrite: propose the "At a glance" card
//   npm run admission:plain-plan -- germany --glance --write   # insert it into packages.tsx
//
// Order for one country: plan → `admission:plain` → review → `admission:plain-check` →
// `admission:plain --write` → glance → glance --write → `admission:build`.
//
// The plan step decides what Italy decided by hand: which of ~10 lessons fold
// into which (`plain.from`), the stage each sits in (choose / fund / apply /
// arrive, in that order down the page), and a different `plain.form` and
// `plain.owns` per lesson. The checks below hold what a proposal must not do:
// lose a lesson (every old slug is kept or folded exactly once), leave a stage
// empty, run stages backwards, or give two lessons the same form.
//
// The glance step summarises the rewritten lessons. Every figure on the card
// must already be in one of them — the card is where a reader decides, and a
// number that appears only there has no citation.
import fs from "node:fs";
import path from "node:path";
import { askJson } from "../lib/agy-json.mjs";
import { keyFacts } from "./key-facts.mjs";
import { lessonText, wordCount } from "./lesson-check.mjs";
import { lessonsDirFor, loadPlan, root, withPlainProposal } from "./plan.mjs";

const STAGES = ["choose", "fund", "apply", "arrive"];
/** A package never drops below this many lessons, unless it had fewer to begin with. */
const MIN_LESSONS = 7;

/**
 * The one block that carries a lesson's page. A form alone varies the prose
 * but not the page: seven lessons that all read paragraph, table, task,
 * checklist look like one lesson seven times, which is the complaint this
 * whole rewrite answers. So each lesson picks its centrepiece and no kind
 * carries more than two lessons of a package. `admission:plain` checks it.
 */
const CENTREPIECES = {
  table: "one small table the lesson is built around",
  stats: "one stats block of 2-4 figures near the top",
  compare: "a do / don’t compare block at the lesson’s turning point",
  steps: "a numbered list the reader follows in order",
  quote: "a quote block stating the lesson’s core rule in one plain, memorable sentence (attribution: “Asosiy qoida”), which the lesson then unpacks",
  callouts: "two or three callouts, each a warning or a tip at the moment it matters",
};

const argv = process.argv.slice(2);
const packageSlug = argv.find((a) => !a.startsWith("--"));
if (!packageSlug) {
  console.error("usage: admission:plain-plan -- <package> [--glance] [--write]");
  process.exit(1);
}
const flags = new Set(argv.filter((a) => a.startsWith("--")));
const plan = flags.has("--glance") ? withPlainProposal(loadPlan(packageSlug)) : loadPlan(packageSlug);
const planFile = path.join(root, "scripts/admission/plan", `${plan.package}.json`);
const work = path.join(root, ".tmp/admission-plain", plan.package);
const lessonsDir = lessonsDirFor(plan);
const italy = loadPlan("italy");
const shared = loadPlan("application-path");

const body = (slug) => JSON.parse(fs.readFileSync(path.join(lessonsDir, `${slug}.json`), "utf8"));
/**
 * The glance reads the rewritten lessons: the reviewed drafts in out/ when
 * they exist (a cloud session writes the card before the package is), else
 * the lessons already in the package.
 */
const glanceBody = (slug) => {
  const draft = path.join(work, "out", `${slug}.json`);
  return fs.existsSync(draft) ? JSON.parse(fs.readFileSync(draft, "utf8")).blocks : body(slug);
};
/**
 * How much research a lesson carries — its verified body as it stood before any
 * rewrite, and the sources cited for it. The count is meant to follow the
 * content, so the planner has to see the content's size, not only its headings.
 */
const sourceFile = path.join(root, "src/data/admission/sources", `${plan.package}.json`);
const citations = fs.existsSync(sourceFile) ? JSON.parse(fs.readFileSync(sourceFile, "utf8")).lessons ?? {} : {};
/** A lesson as verified, before any rewrite — a re-plan must not read its own output, or a lesson it folded away. */
const original = (slug) => {
  const snap = path.join(work, "source", `${slug}.json`);
  return fs.existsSync(snap) ? JSON.parse(fs.readFileSync(snap, "utf8")) : body(slug);
};
const research = (slug) => {
  const blocks = original(slug);
  return `${wordCount(blocks)} words, ${keyFacts(blocks).length} key facts (fees, sums, deadlines, levels), ${citations[slug]?.length ?? 0} sources`;
};
const headings = (slug) =>
  original(slug)
    .filter((b) => b.kind === "heading")
    .map((b) => b.text);

/* ---------------------------------------------------------------- plan --- */

/** The first sentence of every form another package already has. */
function usedForms() {
  const dir = path.join(root, "scripts/admission/plan");
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json") && !["application-path.json", `${plan.package}.json`].includes(f))
    .flatMap((f) => {
      // A proposal still waiting in .tmp counts as used, or the queue would
      // hand every country the framings the last one already took.
      const draft = path.join(root, ".tmp/admission-plain", f.replace(/\.json$/, ""), "plan.json");
      return JSON.parse(fs.readFileSync(fs.existsSync(draft) ? draft : path.join(dir, f), "utf8")).lessons;
    })
    .filter((l) => l.plain?.form && !l.plain.extend)
    .map((l) => l.plain.form.split(/(?<=\.)\s/)[0]);
}

function planPrompt() {
  const current = plan.lessons
    .map(
      (l, i) =>
        `${i + 1}. ${l.slug} — "${l.title}"\n   summary: ${l.summary}\n   must: ${l.must}\n   sections: ${headings(l.slug).join(" | ")}\n   research: ${research(l.slug)}`,
    )
    .join("\n\n");
  const example = italy.lessons
    .map((l) => JSON.stringify({ slug: l.slug, stage: l.stage, plain: { ...l.plain, extend: undefined } }))
    .join("\n");
  const sharedList = shared.lessons.map((l) => `- ${l.slug}: ${l.plain.owns}`).join("\n");
  const used = usedForms();
  return `You are restructuring one country package of an Uzbek-language study-abroad course.
Its lessons are accurate but dense (~1,600 words each), all built on one skeleton, and they
re-teach the same facts. They will be rewritten by another writer into short plain lessons
(750-1,050 words). Your job is only the PLAN that writer follows.

PACKAGE: ${plan.package} — ${plan.premise}

CURRENT LESSONS (in order):
${current}

A SHARED PACKAGE ("Ariza yo’li") already teaches these once, for every country — country
lessons must not re-teach them, only point there:
${sharedList}

WHAT TO DECIDE
1. Decide how many lessons THIS country's content needs — at least 7, otherwise no target
   number: 7 is a floor, not an aim, and rich research should keep more. Keep a
   lesson when its topic is distinct and matters to an Uzbek applicant here; fold one into
   another only when they really overlap, or when it mostly re-teaches the shared package (a
   lesson only about generic documents, bank statements or the generic visa file). A country
   whose research covers many separate topics keeps more lessons; a thin one keeps fewer.
   Read each lesson's "research" line: a rewritten lesson holds 750-1,050 words, so folding
   two lessons that each carry many key facts squeezes one of them out. Fold a lesson whose
   research is thin or repeated; keep one whose research is rich and its own.
   Keep a lesson by keeping its slug; fold another into it by listing that slug in the
   keeper's "from". Every current slug must appear exactly once: as a kept slug, or in exactly
   one "from". Never invent a slug. Say in "why" (one sentence) why this count fits.
2. Give each kept lesson a "stage": "choose" (which institution / programme / whether the
   door is open), "fund" (fees, grants, scholarships, living cost), "apply" (the application
   itself, documents, recognition, the visa), "arrive" (first weeks, permits, work, after
   graduating). Order the lessons so stages never go backwards, and use all four stages.
3. Give each lesson a "form": HOW it is told, written as instructions to the writer, 2-4
   sentences. Every lesson in the package gets a DIFFERENT form. Choose what fits the
   content — for example: a Q&A in the reader's own questions, a month-by-month calendar,
   a budget built line by line, myth versus reality, a guided search told as a labelled
   hypothetical applicant's story, one road with its stops as headings, a countdown diary
   after landing, a decision tree of "if this, then that", two paths compared side by side,
   three costly mistakes and how to avoid each. Say what the headings are and how it ends.
   Name the one core idea the lesson must land. Do not copy the Italy example's wording.
   Other countries are ALREADY written with the framings listed below. A reader who opens two
   countries must not meet the same lesson twice: do not reuse a framing that appears below
   more than once, and give at least four of your lessons a framing that does not appear below
   at all. Invent framings that suit THIS country's peculiarities.
4. Give each lesson a "centrepiece" — the one block its page is built around:
${Object.entries(CENTREPIECES).map(([k, v]) => `   - ${k}: ${v}`).join("\n")}
   Use at least five different centrepieces across the package, none on more than a third of
   the lessons, and make
   each fit its form (a budget suits a table, a warning-heavy topic suits callouts).
5. Give each lesson "owns": the topics ONLY it teaches, as a semicolon list, taken from the
   current lessons' content. Add "NOT ..." for a nearby topic another lesson or the shared
   package owns. No topic may be owned twice.

WORKED EXAMPLE — the Italy package, which the reader loved (its content happened to fit 7
lessons from 10; that number is not a target):
${example}

FRAMINGS OTHER COUNTRIES ALREADY USE (first sentence of each form):
${used.length ? used.map((u) => `- ${u}`).join("\n") : "- (none yet beyond Italy)"}

Reply with ONE JSON object only:
{"why":"...","lessons":[{"slug":"...","stage":"choose|fund|apply|arrive","plain":{"form":"...","centrepiece":"${Object.keys(CENTREPIECES).join("|")}","owns":"...","from":["..."]}}]}
Omit "from" on a lesson that folds nothing in.`;
}

function planProblems(reply) {
  const out = [];
  const lessons = reply?.lessons;
  if (!Array.isArray(lessons)) return "reply must be {lessons:[...]}";
  // No target count — the content decides, above a floor of 7 (fewer reads as
  // a thin package), or the old size when that is smaller. The ceiling is the
  // old package size: a plan that folds nothing is allowed when every lesson is distinct.
  const floor = Math.min(MIN_LESSONS, plan.lessons.length);
  if (lessons.length < floor || lessons.length > plan.lessons.length) out.push(`${lessons.length} lessons — between ${floor} and ${plan.lessons.length}`);
  if (typeof reply.why !== "string" || reply.why.length < 20) out.push('"why" missing — one sentence on why this lesson count fits the content');
  const known = new Set(plan.lessons.map((l) => l.slug));
  const seen = new Map();
  for (const l of lessons) {
    for (const s of [l.slug, ...(l.plain?.from ?? [])]) {
      if (!known.has(s)) out.push(`unknown slug ${s}`);
      seen.set(s, (seen.get(s) ?? 0) + 1);
    }
    if (!STAGES.includes(l.stage)) out.push(`${l.slug}: stage must be one of ${STAGES.join("/")}`);
    if (typeof l.plain?.form !== "string" || l.plain.form.length < 80) out.push(`${l.slug}: form missing or too short`);
    if (typeof l.plain?.owns !== "string" || l.plain.owns.length < 40) out.push(`${l.slug}: owns missing or too short`);
    if ((l.plain?.from ?? []).length > 2) out.push(`${l.slug}: folds in more than two lessons`);
    if (!(l.plain?.centrepiece in CENTREPIECES)) out.push(`${l.slug}: centrepiece must be one of ${Object.keys(CENTREPIECES).join("/")}`);
  }
  const pieces = lessons.map((l) => l.plain?.centrepiece);
  const most = Math.ceil(lessons.length / 3);
  if (new Set(pieces).size < Math.min(5, lessons.length)) out.push("use at least five different centrepieces");
  for (const p of new Set(pieces)) if (pieces.filter((x) => x === p).length > most) out.push(`centrepiece ${p} used more than ${most} times`);
  for (const s of known) if (seen.get(s) !== 1) out.push(`${s} appears ${seen.get(s) ?? 0} times — exactly once`);
  const order = lessons.map((l) => STAGES.indexOf(l.stage));
  if (order.some((o, i) => i && o < order[i - 1])) out.push("stages go backwards");
  for (const st of STAGES) if (!lessons.some((l) => l.stage === st)) out.push(`no lesson in stage ${st}`);
  return out.join("; ");
}

async function proposePlan() {
  if (fs.existsSync(path.join(work, "plan.json")) && !flags.has("--force")) {
    console.log(`${plan.package}: proposal already in .tmp — --force to ask again`);
    return;
  }
  if (plan.lessons.some((l) => l.plain)) {
    console.error(`${plan.package} already has a plain plan — edit plan/${plan.package}.json by hand`);
    process.exit(1);
  }
  const reply = await askJson(`admission-plain-plan`, planPrompt(), {
    timeoutMs: 420_000,
    settleMs: 15_000,
    retries: 3,
    validate: planProblems,
  });
  fs.mkdirSync(work, { recursive: true });
  fs.writeFileSync(path.join(work, "plan.json"), JSON.stringify(reply, null, 2) + "\n");
  for (const l of reply.lessons) {
    console.log(`${l.stage.padEnd(6)} ${l.slug}${l.plain.from ? ` ← ${l.plain.from.join(", ")}` : ""}`);
    console.log(`       ${l.plain.form.slice(0, 110)}…`);
  }
  console.log(`\nreview .tmp/admission-plain/${plan.package}/plan.json, then --write`);
}

function writePlan() {
  const file = path.join(work, "plan.json");
  const proposal = JSON.parse(fs.readFileSync(file, "utf8"));
  const problem = planProblems(proposal);
  if (problem) throw new Error(problem);
  const bySlug = new Map(plan.lessons.map((l) => [l.slug, l]));
  plan.lessons = proposal.lessons.map((p) => {
    const plain = { form: p.plain.form, centrepiece: p.plain.centrepiece, owns: p.plain.owns };
    if (p.plain.from?.length) plain.from = p.plain.from;
    return { ...bySlug.get(p.slug), plain, stage: p.stage };
  });
  if (!plan.plainShared) plan.plainShared = italy.plainShared;
  fs.writeFileSync(planFile, JSON.stringify(plan, null, 2) + "\n");
  console.log(`wrote plan/${plan.package}.json — ${plan.lessons.length} lessons`);
  console.log(`now: npm run admission:plain -- ${plan.package}`);
}

/* -------------------------------------------------------------- glance --- */

const PACKAGES_TSX = path.join(root, "src/data/admission/packages.tsx");

/** Every figure in a text, digits only — the same reading the rewrite's guard uses. */
function figures(text) {
  return new Set(
    // A space only joins digits as a thousands group ("TRY 4 500"); any other
    // space ends the number, or a year at the end of one block glues onto the
    // figure that starts the next ("2026" + "1,500" read as 20261500).
    (text.match(/\d{1,3}(?:[ ,.]\d{3}(?!\d))+(?:\.\d+)?|\d[\d.,]*\d|\d/g) || [])
      .map((n) => n.replace(/[\s,]/g, "").replace(/\.0+$/, ""))
      .filter(Boolean),
  );
}

function italyGlance() {
  const src = fs.readFileSync(PACKAGES_TSX, "utf8");
  const start = src.indexOf("glance: {", src.indexOf('slug: "italy"'));
  return src.slice(start, src.indexOf("    lessons: ITALY_LESSONS", start)).trim();
}

function glancePrompt(texts) {
  return `Write the "At a glance" card for one country package of an Uzbek-language study-abroad
course. A 17-year-old in Uzbekistan reads it on a phone to decide whether this country is worth
their next hour. Write in plain spoken Uzbek (Latin, typographic apostrophe: o’, g’). The three
fact labels stay in short English, as in the example.

FACT RULE: every number, date and name on the card must already be in the lessons below.
Take the year the lessons' figures describe as "year". Add nothing from your own knowledge.

FIELDS
- year: the intake the figures describe, e.g. "2025/2026".
- spine: 1-2 sentences — the single thing that decides the outcome in this country.
- facts: exactly 3 of {label, value, note}: label in English (2-3 words), value short
  (a range or a few words), note one short Uzbek line. Pick the three a family weighs first:
  usually the fee, the living cost, and what the course is taught in or who can enter.
- deadline: one sentence with the date that most often decides the year. Today is
  ${new Date().toISOString().slice(0, 10)}: a date that has already passed must never read as the next
  one — say it closed, and use it to show how early the reader has to move.
- trap: one sentence — the mistake that costs Uzbek applicants the most.
- fit: one sentence — who this country suits, drawn from the lessons (judgement, no new facts).

EXAMPLE (Italy):
${italyGlance()}

THE LESSONS (${plan.package}):
${texts}

Reply with ONE JSON object only: {"year","spine","facts":[{"label","value","note"}],"deadline","trap","fit"}`;
}

function glanceProblems(g, known) {
  const out = [];
  for (const k of ["year", "spine", "deadline", "trap", "fit"]) {
    if (typeof g?.[k] !== "string" || !g[k].trim()) out.push(`${k} missing`);
  }
  if (!Array.isArray(g?.facts) || g.facts.length !== 3) out.push("facts must be exactly 3");
  if (out.length) return out.join("; ");
  if (g.spine.length > 220) out.push("spine over 220 characters");
  for (const k of ["deadline", "trap", "fit"]) if (g[k].length > 200) out.push(`${k} over 200 characters`);
  for (const f of g.facts) {
    if (!f.label || !f.value || !f.note) out.push("every fact needs label, value and note");
    else if (f.value.length > 32) out.push(`fact value "${f.value}" over 32 characters`);
  }
  const text = [g.spine, g.deadline, g.trap, g.fit, ...g.facts.flatMap((f) => [f.value, f.note])].join(" ");
  const extra = [...figures(text)].filter((n) => !known.has(n) && !(Number(n) <= 10));
  if (extra.length) out.push(`figures not in any lesson: ${extra.join(", ")}`);
  return out.join("; ");
}

async function proposeGlance() {
  const texts = plan.lessons.map((l) => `## ${l.title}\n${lessonText(glanceBody(l.slug))}`).join("\n\n");
  const known = figures(texts);
  const reply = await askJson(`admission-plain-glance`, glancePrompt(texts), {
    timeoutMs: 300_000,
    settleMs: 10_000,
    retries: 3,
    validate: (g) => glanceProblems(g, known),
  });
  fs.mkdirSync(work, { recursive: true });
  fs.writeFileSync(path.join(work, "glance.json"), JSON.stringify(reply, null, 2) + "\n");
  console.log(JSON.stringify(reply, null, 2));
}

/** The card as packages.tsx writes it, indented for a package object. */
function glanceTs(g) {
  const q = (s) => JSON.stringify(s.trim());
  return [
    `    glance: {`,
    `      year: ${q(g.year)},`,
    `      spine:`,
    `        ${q(g.spine)},`,
    `      facts: [`,
    ...g.facts.map((f) => `        { label: ${q(f.label)}, value: ${q(f.value)}, note: ${q(f.note)} },`),
    `      ],`,
    `      deadline: ${q(g.deadline)},`,
    `      trap: ${q(g.trap)},`,
    `      fit: ${q(g.fit)},`,
    `    },`,
  ].join("\n");
}

function writeGlance() {
  const g = JSON.parse(fs.readFileSync(path.join(work, "glance.json"), "utf8"));
  const texts = plan.lessons.map((l) => lessonText(glanceBody(l.slug))).join(" ");
  const problem = glanceProblems(g, figures(texts));
  if (problem) throw new Error(problem);
  let src = fs.readFileSync(PACKAGES_TSX, "utf8");
  const at = src.indexOf(`    slug: ${JSON.stringify(plan.package)},`);
  if (at === -1) throw new Error(`no package "${plan.package}" in packages.tsx`);
  const lessonsAt = src.indexOf("\n    lessons: ", at);
  if (src.slice(at, lessonsAt).includes("glance: {")) {
    console.error(`${plan.package} already has a glance in packages.tsx — edit it by hand`);
    process.exit(1);
  }
  src = src.slice(0, lessonsAt) + "\n" + glanceTs(g) + src.slice(lessonsAt);
  fs.writeFileSync(PACKAGES_TSX, src);
  console.log(`inserted the glance card for ${plan.package} into packages.tsx`);
}

/* ---------------------------------------------------------------- main --- */

if (flags.has("--glance")) {
  if (flags.has("--write")) writeGlance();
  else await proposeGlance();
} else if (flags.has("--write")) writePlan();
else await proposePlan();
