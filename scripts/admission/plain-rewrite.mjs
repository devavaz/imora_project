// Rewrite an admission package's lessons for plain reading, through agy.
//
//   npm run admission:plain -- italy                 # dry run → .tmp/admission-plain/italy/out/
//   npm run admission:plain -- italy --only=dsu-scholarships
//   npm run admission:plain -- italy --write         # copy the reviewed output into the package
//
// Why this exists: the generated lessons were correct and unreadable — ~1,600
// words each, a decree number in every other sentence, and every lesson (and
// every country) built on one skeleton. A reader could not come away with the
// main ideas. The rewrite keeps the facts and changes the reading.
//
// It is NOT a second research pass. The only permitted source is the verified
// lesson body as it stood before its first rewrite, snapshotted to
// `.tmp/admission-plain/<pkg>/source/` on first run. Two guards hold that:
//   - the prompt forbids any fact, name or figure not in the source;
//   - `numbersOk` rejects a reply carrying any figure the source does not.
// So a rewrite can only drop or reword — never add. Citations are unaffected:
// `sources/<pkg>.json` still names every source the lesson may lean on.
//
// Variety is declared per lesson in the plan as `plain.form` (a Q&A, a
// calendar, myth versus reality…) and `plain.owns` (the topics only that lesson
// teaches), because "don't make them all the same" has to be written down per
// lesson or the model converges on one shape again.
import fs from "node:fs";
import path from "node:path";
import { QuotaError, askJson } from "../lib/agy-json.mjs";
import { checkBlocks, wordCount, lessonText } from "./lesson-check.mjs";
import { keyFacts } from "./key-facts.mjs";
import { BLOCK_KINDS, briefDirFor, dossierFor, lessonsDirFor, loadPlan, parseArgs, root, withPlainProposal } from "./plan.mjs";

const MIN_WORDS = 750;
const MAX_WORDS = 1050;
/** Share of the reply's 6-word runs that may also occur in the source. */
const MAX_COPIED = 0.2;

const { packageSlug, only, flags } = parseCli(process.argv.slice(2));
const plan = withPlainProposal(loadPlan(packageSlug));
const work = path.join(root, ".tmp/admission-plain", plan.package);
const sourceDir = path.join(work, "source");
const outDir = path.join(work, "out");
const lessonsDir = lessonsDirFor(plan);

function parseCli(argv) {
  const packageSlug = argv.find((a) => !a.startsWith("--"));
  if (!packageSlug) {
    console.error("usage: admission:plain -- <package> [--only=slug] [--write]");
    process.exit(1);
  }
  const only = argv.find((a) => a.startsWith("--only="))?.slice(7);
  return { packageSlug, only, flags: new Set(argv.filter((a) => a.startsWith("--"))) };
}
void parseArgs; // plan.mjs's parser assumes the generator's flags; this script has its own.

/**
 * The verified body a lesson is rewritten FROM — its own, plus those of any
 * lessons folded into it (`plain.from`), which is how a package loses lessons
 * without losing the facts they carried.
 */
function sourceFor(lesson) {
  return [lesson.slug, ...(lesson.plain?.from ?? [])].flatMap(sourceBody);
}

/** One lesson's verified body — frozen on first sight. */
function sourceBody(slug) {
  const snap = path.join(sourceDir, `${slug}.json`);
  if (!fs.existsSync(snap)) {
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.copyFileSync(path.join(lessonsDir, `${slug}.json`), snap);
  }
  return JSON.parse(fs.readFileSync(snap, "utf8"));
}

/**
 * The research behind a lesson: the dossier each of its slugs was written
 * from (scripts/admission/briefs/<pkg>/<slug>.md, with official URLs). The
 * dense lessons used a fraction of it, and a plain lesson may reach for a
 * clearer example or a fact the old draft left out — still only from research
 * we already hold, never from the model's memory.
 */
function dossiersFor(lesson) {
  const dir = briefDirFor(plan);
  return [lesson.slug, ...(lesson.plain?.from ?? [])]
    .map((slug) => dossierFor(dir, slug).slice(0, 14_000))
    .filter(Boolean)
    .join("\n\n---\n\n");
}

/**
 * The researched universities corpus for this country (content/admission/
 * universities), each record checked on the university's own pages. It is
 * newer than the lessons, so a university's own fee or deadline wins.
 */
const COUNTRY = (() => {
  const src = fs.readFileSync(path.join(root, "src/data/admission/packages.tsx"), "utf8");
  const at = src.indexOf(`slug: ${JSON.stringify(plan.package)},`);
  return at === -1 ? null : src.slice(at).match(/country: "([a-z]{2})"/)?.[1] ?? null;
})();
const UNIVERSITIES = (() => {
  const dir = path.join(root, "content/admission/universities");
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json") && f !== "index.json")
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
    .filter((u) => COUNTRY && u.country === COUNTRY);
})();

function universityLine(u) {
  return [
    `${u.name} (${u.city}; ${u.type}; ${u.level})`,
    u.tuition?.local && `fee ${u.tuition.local}`,
    u.scholarship?.name && `scholarship ${u.scholarship.name}${u.scholarship.local ? ` — ${u.scholarship.local}` : ""}`,
    u.band ? `IELTS ${u.band}` : u.englishNote,
    u.deadline && `deadline ${u.deadline}`,
    u.intake && `intake ${u.intake}`,
    u.language && `taught in ${u.language}`,
    `checked ${u.sources?.[0]?.checked ?? ""}`,
  ]
    .filter(Boolean)
    .join("; ");
}
const UNIVERSITY_TEXT = UNIVERSITIES.map(universityLine).join("\n");

/**
 * Figures `admission:plain-check` found on official pages. A correction made
 * by hand from that report is research too, and the figure guard must not
 * undo it (a --recheck once deleted two corrected lessons for it).
 */
const CHECKED_TEXT = (() => {
  const file = path.join(work, "check.json");
  if (!fs.existsSync(file)) return "";
  return JSON.parse(fs.readFileSync(file, "utf8"))
    .map((r) => `${r.current ?? ""} ${r.note ?? ""}`)
    .join(" ");
})();

function currentBody(slug) {
  return JSON.parse(fs.readFileSync(path.join(lessonsDir, `${slug}.json`), "utf8"));
}

/** Every figure in a text, digits only ("EUR 12,000" and "12000" are one number). */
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

/**
 * A figure none of our research states is an invention. Small counts (1-10)
 * are prose. "Research" is the lesson, its dossiers and the universities corpus.
 */
function numbersOk(blocks, source, lesson) {
  // A sibling lesson's verified figure is still ours: Spain's regional-systems
  // lesson compares per-credit prices and reaches for the 240-credit degree
  // that the fees lesson carries, and was rejected six times for it.
  const siblings = plan.lessons.filter((l) => l.slug !== lesson?.slug).flatMap((l) => sourceFor(l));
  const known = figures(`${lessonText(source)} ${lessonText(siblings)} ${lesson ? dossiersFor(lesson) : ""} ${UNIVERSITY_TEXT} ${CHECKED_TEXT}`);
  const extra = [...figures(lessonText(blocks))].filter((n) => !known.has(n) && !(Number(n) <= 10));
  return extra.length ? `figures not in our research: ${extra.join(", ")}` : "";
}

/**
 * How much of the reply is the source with light edits. The first trial run
 * came back as a paraphrase — same table, same stats, same order — which is
 * the old lesson at a different length, not a readable one.
 */
function copiedShare(blocks, source) {
  const grams = (t) => {
    const w = t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
    const out = [];
    for (let i = 0; i + 6 <= w.length; i++) out.push(w.slice(i, i + 6).join(" "));
    return out;
  };
  const known = new Set(grams(lessonText(source)));
  const mine = grams(lessonText(blocks));
  return mine.length ? mine.filter((g) => known.has(g)).length / mine.length : 0;
}

/** What each `plain.centrepiece` asks for — see CENTREPIECES in plain-plan.mjs. */
const CENTREPIECE_BRIEF = {
  table: "one small table the lesson is built around",
  stats: "one stats block of 2-4 figures near the top",
  compare: "a compare block (do / don’t) at the lesson’s turning point",
  steps: "a numbered list (list with ordered: true) the reader follows in order",
  quote: "a quote block stating the lesson’s core rule in one plain, memorable sentence, attribution exactly “Asosiy qoida” (never present it as anyone’s real words), which the lesson then unpacks",
  callouts: "two or three callout blocks, each a warning or a tip placed at the moment it matters",
};

function centrepieceMissing(blocks, piece) {
  const has = (k) => blocks.filter((b) => b.kind === k).length;
  const ok = {
    table: () => has("table") === 1,
    stats: () => has("stats") === 1,
    compare: () => has("compare") >= 1,
    steps: () => blocks.some((b) => b.kind === "list" && b.ordered),
    quote: () => has("quote") >= 1,
    callouts: () => has("callout") >= 2,
    undefined: () => true,
  }[piece];
  return ok && !ok() ? `the centrepiece of this lesson must be: ${CENTREPIECE_BRIEF[piece]}` : "";
}

function normaliseApostrophes(node) {
  // The straight quote, the left quote and the modifier letter all stand in
  // for the one apostrophe the site uses (o’, g’, ta’lim).
  if (typeof node === "string") return node.replace(/(\p{L})['‘ʻ`](?=\p{L})/gu, "$1’");
  if (Array.isArray(node)) return node.map(normaliseApostrophes);
  if (node && typeof node === "object") {
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, normaliseApostrophes(v)]));
  }
  return node;
}

function problemsOf(reply, source, lesson) {
  if (!reply || typeof reply !== "object" || !Array.isArray(reply.blocks)) {
    return "reply must be an object with title, summary and blocks";
  }
  if (typeof reply.title !== "string" || reply.title.length > 70) return "title missing or over 70 characters";
  if (typeof reply.summary !== "string" || reply.summary.length > 200) return "summary missing or over 200 characters";
  const blocks = normaliseApostrophes(reply.blocks);
  const bad = checkBlocks(blocks, { minWords: MIN_WORDS, maxWords: MAX_WORDS, kinds: BLOCK_KINDS });
  if (wordCount(blocks) > MAX_WORDS) bad.push(`${wordCount(blocks)} words — keep it under ${MAX_WORDS}`);
  const nums = numbersOk(blocks, source, lesson);
  if (nums) bad.push(nums);
  const copied = copiedShare(blocks, source);
  if (copied > MAX_COPIED) bad.push(`${Math.round(copied * 100)}% copied from the source — write it fresh`);
  // The reader knows lessons by title, and never sees "the source" we write from.
  const text = lessonText(blocks);
  const slugs = plan.lessons.map((l) => l.slug).filter((sl) => text.includes(sl));
  if (slugs.length) bad.push(`names a lesson by its slug (${slugs.join(", ")}) — use its title in plain words`);
  if (blocks.some((b) => b.kind === "heading" && /_{3,}/.test(b.text))) bad.push("a heading holds fill-in blanks (____) — headings state an idea or ask a question");
  if (!/\b20\d\d\b/.test(text)) bad.push("no year anywhere — say which year or intake the rules and figures describe");
  // "according to the source" leaks how we write; "pul manbasi" (source of
  // funds) is a real topic and stays.
  if (/\bmanba(da|dagi|ga|lar|larda|larga)\b/i.test(text)) bad.push(`says "manbada/manbaga…" — state the fact plainly, never mention a source`);
  const piece = centrepieceMissing(blocks, lesson.plain.centrepiece);
  if (piece) bad.push(piece);
  const heavy = blocks.filter((b) => b.kind === "table" || b.kind === "stats");
  if (heavy.length > 1) bad.push("use one table OR one stats block, not both");
  for (const t of blocks.filter((b) => b.kind === "table")) {
    if (t.rows.length > 5 || t.head.length > 3) bad.push("a table may have at most 5 rows and 3 columns");
  }
  return bad.join("; ");
}

function outline() {
  return plan.lessons
    .map((l, i) => `${i + 1}. ${l.slug} — "${l.title}"\n   teaches: ${l.plain?.owns ?? l.must}`)
    .join("\n");
}

/**
 * The approved lesson whose voice every rewrite imitates — not its structure.
 * Italy's first lesson is the one the reader signed off, so every country
 * borrows it rather than its own (still dense) first lesson.
 */
const EXEMPLAR = path.join(root, "src/data/admission/lessons/italy/italy-system-map.json");
function exemplar() {
  return JSON.stringify(JSON.parse(fs.readFileSync(EXEMPLAR, "utf8")), null, 1);
}

function prompt(lesson) {
  const source = sourceFor(lesson);
  // Only a lesson whose approved plain version is being extended, not replaced.
  const extend = Boolean(lesson.plain.extend);
  return `You are rewriting one lesson of an Uzbek-language study-abroad course so that a 17-year-old
school leaver in Uzbekistan, reading on a phone, understands the main ideas AS THEY READ and
enjoys reading it. The current lesson is accurate but reads like a legal memo. Your job is
the reading, not the research.

PACKAGE: ${plan.premise}
Every lesson in this package, and the topics ONLY that lesson teaches:
${outline()}
${plan.plainShared ? `\n${plan.plainShared}\n` : ""}
THE LESSON YOU ARE WRITING: ${lesson.slug}
It teaches: ${lesson.plain.owns}
Its form — follow this; it is what makes this lesson different from the others:
${lesson.plain.form}
${lesson.plain.centrepiece ? `Its centrepiece — the one block the page is built around: ${CENTREPIECE_BRIEF[lesson.plain.centrepiece]}.
Other lessons in this package are built around other blocks, so do not reach for a table (or a
stats block) by habit; place blocks where this form needs them, not in a fixed order.\n` : ""}
FACTS — the hard rule
- Your only facts are the three bodies of our own research below: the VERIFIED LESSON, the
  RESEARCH DOSSIER it was written from, and the RESEARCHED UNIVERSITIES. Every fact, name, date
  and number you write must be in one of them. Add nothing from your own knowledge.
- The lesson is the backbone. Use the dossier for a clearer example or a fact the lesson left
  out that serves your 3-4 ideas — not to make the lesson longer or denser.
- Where the lesson's form wants a concrete case (a fee, a deadline, a scholarship, an English
  score), you may name up to three real universities from the RESEARCHED UNIVERSITIES list,
  with their figures exactly as listed; say the year or that it is the university's own figure.
  Those records are the newest we hold: if one disagrees with the lesson about that
  university, the record wins.
- You may drop anything. Drop freely: law and decree numbers, statistics that do not change a
  decision, lists of institutions, local-language terms the reader never has to type or say.
- Do not re-teach a topic another lesson owns. If the reader needs it, one sentence that
  points to that lesson BY ITS TITLE (never its slug) is enough.
- Never mention "the source" (no "manbada", "manbaga ko’ra"): the reader never sees it.
- A hypothetical person or example must be labelled as one (for example "masalan" or "namuna")
  and must not carry any fact that is not in the source.

KEY FACTS — what the reader acts on
These are the fees, sums, deadlines and language levels in your verified lesson. Keep every one
that belongs to the topics THIS lesson teaches, with its figure exactly as written; a reader
who plans with this package needs them. One that belongs to another lesson's topic is left to
that lesson. Drop one only if it is an example, an address or a duplicate of another fact.
${keyFacts(source.flat()).map((f) => `- ${f.text}`).join("\n") || "(none)"}

REBUILD, DO NOT PARAPHRASE
- First decide the 3-4 ideas a reader must walk away with. Build the whole lesson around them.
  Everything in the source that does not serve those ideas is left out — expect to use well
  under half of the source.
- Write every sentence fresh. Do not copy or lightly edit the source's sentences, its headings,
  its order, or its tables. (A program measures overlap and rejects a copy.)
- At most one table OR one stats block in the whole lesson, not both. A table has at most 5 rows
  and 3 columns, in plain Uzbek, not local-language labels.
- Official document and office names in the local language: only the ones the reader must type
  into a search box or say at a desk, and never more than one per paragraph.

READING — what "easy" means here
- Open on a person, a moment or a surprise, not on the topic's name. The first block is a paragraph.
- Each heading states the idea of its section (or asks the reader's own question, if the form
  says so). Someone who reads only the headings should get the lesson.
- One idea per paragraph, two to four short sentences. Plain spoken Uzbek, "siz" form, warm and
  direct. No bureaucratic chains of genitives.
- A foreign term appears only when the reader will meet it on a real form or website. Explain it
  in plain Uzbek the first time, then use it consistently.
- A number appears only when it changes what the reader does. Say what it means in the same sentence.
- Do not end every lesson with a recap box; end the way this lesson's form ends.

SHAPE — checked by a program; a reply that fails is thrown away
- Reply with ONE JSON object: {"title": string, "summary": string, "blocks": [...]}.
  title: plain Uzbek, under 60 characters, says what the reader gets. summary: one or two
  plain sentences, under 180 characters.
- ${MIN_WORDS}-${MAX_WORDS} words across all blocks — aim for 900; under ${MIN_WORDS} is rejected, so
  count before you reply.
- Never compute a new number (no totals, sums, per-month splits or conversions); a figure the
  source does not state word for word is rejected.
- At least 8 blocks, at least 4 different kinds, at least one "task", and at least two of
  table / stats / compare / task.
- Block kinds and fields (nothing else):
  {"kind":"paragraph","text"} {"kind":"heading","text"} {"kind":"list","items":[...],"ordered":bool}
  {"kind":"checklist","items":[...]} {"kind":"callout","title","text"} {"kind":"quote","text","attribution"}
  {"kind":"table","head":[...],"rows":[[...]],"caption"} (every row as wide as head)
  {"kind":"stats","items":[{"value","label","note"}]} (2-4 items)
  {"kind":"compare","doTitle","doItems":[...],"dontTitle","dontItems":[...]}
  {"kind":"task","title","minutes","steps":[...],"result"} (3+ steps)
- Include one "checklist" of 3-6 items the reader can tick; it is shown beside the lesson,
  not inside it, so it may repeat what the task asks.
- Plain text only: no markdown, no asterisks. Uzbek Latin with the typographic apostrophe:
  o’, g’, ta’lim. Money as "EUR 12,000". Never promise admission, a visa or a grant.

${
  extend
    ? `CURRENT PLAIN VERSION (the reader loved this; extend it, keep its voice and sections):\n${JSON.stringify(currentBody(lesson.slug), null, 1)}\n`
    : `VOICE EXAMPLE — a lesson from this package the reader loved. Copy its voice and plainness,
NOT its structure or its country (your structure comes from your form above):\n${exemplar()}\n`
}
VERIFIED LESSON (the backbone):
${JSON.stringify(source, null, 1)}

RESEARCH DOSSIER (English research notes behind this lesson; facts only, never copy its wording):
${dossiersFor(lesson) || "(none)"}

RESEARCHED UNIVERSITIES in this country (checked on each university's own pages):
${UNIVERSITY_TEXT || "(none)"}

Reply with the JSON object only.`;
}

async function rewrite(lesson) {
  const source = sourceFor(lesson);
  const reply = await askJson(`admission-plain-${plan.package}`, prompt(lesson), {
    timeoutMs: 420_000,
    settleMs: 15_000,
    retries: 3,
    validate: (r) => problemsOf(r, source, lesson),
  });
  const blocks = normaliseApostrophes(reply.blocks);
  const out = { title: reply.title.trim(), summary: reply.summary.trim(), blocks };
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${lesson.slug}.json`), JSON.stringify(out, null, 2) + "\n");
  console.log(`✓ ${lesson.slug} — ${wordCount(blocks)} words, ${blocks.length} blocks · ${out.title}`);
}

/**
 * Minutes follow the words, not the other way round: ~100 Uzbek words a
 * minute, which also keeps the plan's wordsPerMinute floor honest.
 */
function minutesFor(blocks) {
  return Math.max(5, Math.min(15, Math.floor(wordCount(blocks) / 100)));
}

/**
 * A lesson folded into another (`plain.from`) leaves the package: its body file
 * goes (the frozen source keeps it), and its citations join the lesson that now
 * carries its facts, so the provenance modal still names every source.
 */
function foldMerged(lessons) {
  const sourcesFile = path.join(root, "src/data/admission/sources", `${plan.package}.json`);
  const sources = fs.existsSync(sourcesFile) ? JSON.parse(fs.readFileSync(sourcesFile, "utf8")) : null;
  for (const lesson of lessons) {
    if (!fs.existsSync(path.join(outDir, `${lesson.slug}.json`))) continue;
    for (const gone of lesson.plain.from ?? []) {
      const file = path.join(lessonsDir, `${gone}.json`);
      if (fs.existsSync(file)) fs.rmSync(file);
      if (sources?.lessons?.[gone]) {
        const mine = (sources.lessons[lesson.slug] ??= []);
        const seen = new Set(mine.map((c) => c.url));
        for (const c of sources.lessons[gone]) {
          if (!seen.has(c.url)) {
            mine.push(c);
            seen.add(c.url);
          }
        }
        delete sources.lessons[gone];
      }
      console.log(`folded ${gone} into ${lesson.slug}`);
    }
  }
  if (sources) {
    citeUniversities(lessons, sources);
    fs.writeFileSync(sourcesFile, JSON.stringify(sources, null, 2) + "\n");
  }
}

/** A university a lesson names as an example is cited, from its own record. */
function citeUniversities(lessons, sources) {
  for (const lesson of lessons) {
    const file = path.join(outDir, `${lesson.slug}.json`);
    if (!fs.existsSync(file)) continue;
    const text = lessonText(JSON.parse(fs.readFileSync(file, "utf8")).blocks);
    const mine = (sources.lessons[lesson.slug] ??= []);
    const seen = new Set(mine.map((c) => c.url));
    // One page per university: the one behind the figures a lesson quotes
    // (fee, scholarship, deadline). Every page of a record buried a lesson
    // under forty citations to three universities.
    const named = new Map(UNIVERSITIES.filter((u) => text.includes(u.name)).map((u) => [u.name, u]));
    for (const u of named.values()) {
      const src =
        u.sources?.find((c) => c.fields?.some((f) => ["tuition", "scholarship", "deadline"].includes(f))) ?? u.sources?.[0];
      if (!src || seen.has(src.url) || mine.some((c) => c.authors === u.name)) continue;
      seen.add(src.url);
      mine.push({ authors: u.name, year: Number(src.checked?.slice(0, 4)) || 2026, title: src.title, venue: "", role: "universitetning o’z sahifasi", url: src.url });
    }
  }
}

function write(lessons) {
  for (const lesson of lessons) {
    const file = path.join(outDir, `${lesson.slug}.json`);
    if (!fs.existsSync(file)) {
      console.log(`- ${lesson.slug}: no rewrite yet, left as is`);
      continue;
    }
    const out = JSON.parse(fs.readFileSync(file, "utf8"));
    sourceBody(lesson.slug); // freeze the original before it is overwritten
    fs.writeFileSync(path.join(lessonsDir, `${lesson.slug}.json`), JSON.stringify(out.blocks, null, 2) + "\n");
    lesson.title = out.title;
    lesson.summary = out.summary;
    lesson.minutes = minutesFor(out.blocks);
    console.log(`wrote ${lesson.slug} (${lesson.minutes} min)`);
  }
  foldMerged(lessons);
  const planFile = path.join(root, "scripts/admission/plan", `${plan.package}.json`);
  fs.writeFileSync(planFile, JSON.stringify(plan, null, 2) + "\n");
  console.log(`\nnow: npm run admission:index -- ${plan.package} && npm run admission:validate -- ${plan.package}`);
}

const targets = plan.lessons.filter((l) => (only ? only.split(",").includes(l.slug) : true));
if (targets.some((l) => !l.plain)) {
  console.error(`every lesson needs a "plain": {form, owns} entry in plan/${plan.package}.json`);
  process.exit(1);
}
targets.forEach((l) => sourceBody(l.slug));

if (flags.has("--recheck")) {
  // Guards grow; a rewrite that passed older ones is checked again and, if it
  // fails, removed from out/ so the next run redoes it.
  for (const l of targets) {
    const file = path.join(outDir, `${l.slug}.json`);
    if (!fs.existsSync(file)) continue;
    const out = JSON.parse(fs.readFileSync(file, "utf8"));
    const problem = problemsOf(out, sourceFor(l), l);
    if (problem) {
      fs.rmSync(file);
      console.log(`✗ ${l.slug}: ${problem} — removed, will be redone`);
    } else console.log(`✓ ${l.slug}`);
  }
} else if (flags.has("--write")) {
  write(targets);
} else {
  // Three at a time: each call is a long writing turn, and agy's cap is per account.
  // A lesson already in out/ was reviewed or is awaiting review; --force redoes it.
  const queue = targets.filter(
    (l) => flags.has("--force") || !fs.existsSync(path.join(outDir, `${l.slug}.json`)),
  );
  const failed = [];
  let capped = false;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let l = queue.shift(); l; l = queue.shift()) {
        try {
          await rewrite(l);
        } catch (e) {
          failed.push(l.slug);
          if (e instanceof QuotaError) capped = true;
          console.error(`✗ ${l.slug}: ${e.message}`);
        }
      }
    }),
  );
  const done = targets.filter((l) => fs.existsSync(path.join(outDir, `${l.slug}.json`))).length;
  console.log(`\n${done}/${targets.length} rewritten into ${path.relative(root, outDir)}`);
  // 2 = the AI CLI's usage cap: a batch stops rather than burning retries.
  if (failed.length) process.exitCode = capped ? 2 : 1;
}
