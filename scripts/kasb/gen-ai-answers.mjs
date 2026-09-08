// Write the `aiRisk` answer for jobs whose other seven answers already shipped,
// from the exposure section `kasb:ai` appended to their dossier.
//
// This is the answer-side twin of `gen-ai.mjs`, and it exists for the same
// reason that script exists instead of `kasb:dossiers --force`: the obvious
// alternative — `kasb:answers --force` over the catalogue — regenerates work
// that is already correct.
//
//   **It rewrites seven shipped answers to add an eighth.** `gen-answers.mjs`
//   assigns the whole job entry (`out.jobs[id] = answers`), so a forced re-run
//   replaces `study`, `findWork` and the rest with a fresh reading of the same
//   dossier. Those answers have been through `kasb:validate`; the new ones
//   round a fee, drop a university, or pick the other of two programme names,
//   and a backfill of one question becomes a re-validation of eight.
//
//   **It costs roughly eight times as much.** The full prompt ships a thirty-
//   kilobyte dossier and asks for eight answers in two languages. This one
//   ships three sections and asks for one.
//
// So this reads sections (1), (2) and (14), hands the model the `day` answer
// the panel already prints directly above the one being written, and merges a
// single key back. Nothing else in the file is touched.
//
// Usage:
//   node scripts/kasb/gen-ai-answers.mjs <field> [--only=a,b] [--force]
//                                        [--dry-run] [--fallback] [--shard=i/n]
//
// `--force` rewrites an existing `aiRisk` rather than skipping it.
//
// Run one instance per field at a time: every job's answer lands in ONE file,
// so two concurrent runs each write back only their own slice.
import { cliName, createBreaker, runCliWithFallback } from "./cli.mjs";
import {
  applyShard,
  contentFile,
  dossierFor,
  dossierSections,
  extractJson,
  loadField,
  parseArgs,
  readJson,
  writeJson,
} from "./plan.mjs";

const TIMEOUT_MS = Number(process.env.KASB_AI_ANSWERS_TIMEOUT_MS) || 300_000;

/** The order `gen-answers.mjs` writes, so a merged file diffs by one key. */
const KEY_ORDER = [
  "day",
  "aiRisk",
  "need",
  "study",
  "fromUz",
  "findWork",
  "englishNote",
  "time",
];

const { field, only, force, dryRun, fallback, shard } = parseArgs(process.argv.slice(2));
if (!field) {
  console.error("usage: node scripts/kasb/gen-ai-answers.mjs <field> [--only=…] [--force]");
  process.exit(1);
}

/**
 * The sections this answer is allowed to be written from.
 *
 * (14) is the exposure research and the only source of a figure. (1) carries
 * the ISCO-08 code the indices are keyed to, and (2) the task list — both are
 * needed because the useful half of this answer is *which* tasks an index
 * treats as exposed, and a model handed only the score writes the verdict
 * without the split. Everything else in the dossier — tuition, visas, boards —
 * would only give the model somewhere else to wander.
 *
 * Returns null when (14) is missing, and the caller must skip the job rather
 * than ask anyway. This is not defensive tidiness: the first run of this script
 * dropped (14) silently, and a model asked "will AI replace this job?" with
 * only the title and the task list in front of it does not refuse — it writes
 * "no official assessment was found for this occupation", which is a sourced-
 * sounding sentence, passes every check but the word floor, and is false for
 * any job whose dossier had the figures all along.
 */
function groundingFrom(dossier) {
  const sections = dossierSections(dossier);
  if (!sections.has(14)) return null;
  return [1, 2, 14].map((n) => sections.get(n)).filter(Boolean).join("\n\n");
}

function promptFor(map, job, grounding, day) {
  return `Below are three sections of a research dossier about one job: what the job is called with its
ISCO-08 code, what the work consists of, and what the published indices say about its exposure to
AI and automation.

Write ONE answer a career-map panel prints about it — "Will AI replace this job?" — in Uzbek AND
English, and return it as JSON and nothing else.

THE READER is an Uzbek 16-to-19-year-old deciding where in the world to study and work. They are
studying for IELTS. They have no career vocabulary and no adult in the room who has done this
job. They are not stupid — they are uninformed, and they can tell when they are being sold to.
They are choosing a four-year degree, so they are betting on the 2030s labour market, and this is
the answer they came for.

THE JOB: ${job.name} (${map.field.title})

Return exactly this shape:

{ "aiRisk": { "uz": "...", "en": "..." } }
${
  day
    ? `
THE PANEL ALREADY PRINTS THIS, directly above the answer you are writing — it is the description
of the day whose halves you have to split. Do not repeat it; refer to the tasks in it.

${day}
`
    : ""
}
HOW TO WRITE IT

One or two paragraphs, entirely from section (14). Lead with the published figure and who
published it — "ILO 2025 exposure index: 0.53, gradient 3" — then say which of the day's tasks
that index treats as exposed and which it does not. That split is the whole value: a job is
rarely replaced whole, and the reader needs to know which half of their day changes.

Where the dossier says an index measures TASK exposure rather than JOB elimination, say so in
plain words; the two get reported as the same number everywhere else this reader looks.

If section (14) says no index covers this occupation, write that plainly — "bu kasb uchun rasmiy
baholash topilmadi" — and stop. Do not reason from the task list to a verdict, do not reassure,
do not warn. No adjective survives here that a statistic did not put there.

RULES
- Every fact comes from the dossier. If the dossier does not say it, you do not write it. An
  unsourced automation claim is the single most repeatable wrong thing this page can print.
- Numbers, index names, scales, years and publishing bodies must match the dossier exactly. Do
  not round, tidy, translate or reconstruct them, and do not do arithmetic on them.
- WRITE EVERY NUMBER IN DIGITS. "2025", not "twenty twenty-five"; "0.53", not "zero point five
  three". The checker finds numbers by looking for digits, so a figure spelled out in words is
  never compared against the dossier at all.
- DO NOT SUPPLY A FIGURE THE DOSSIER OMITS, however sure you are of it. An answer that omits a
  detail is incomplete; an answer that invents one is untrue, and only one of those can be fixed
  later.
- Do not name a URL or a domain the dossier does not.
- Uzbek: plain, direct, second person, no adult-to-child register, no motivational language, no
  exclamation marks. Latin script, straight apostrophes (o'qish, ma'lumot).
- WRITE THE UZBEK IN UZBEK. Describe every task in Uzbek words: "hujjatlarni rasmiylashtirish",
  not "dispatch documentation"; "yo'nalishni rejalashtirish", not "route sequencing". Only three
  things stay in English, because they are names rather than descriptions: the publishing body
  (ILO/NASK, OECD, WEF), the classification code with its official label (ISCO-08 9333 Freight
  Handlers), and the index's own band name, which you gloss once — Not Exposed (ta'sirga
  uchramaydi). A paragraph of English nouns joined by Uzbek verbs is not a bilingual answer; it
  is the English answer with the connective tissue translated, and the reader it was written for
  cannot read it.
- The index's own vocabulary is description, not name, so it is translated too. Use exactly:
  exposure score -> "ta'sir ko'rsatkichi"; task exposure -> "vazifalar ta'sirchanligi";
  occupation-level -> "kasb darajasidagi"; job elimination -> "ishning butunlay yo'qolishi";
  task variability -> "vazifalar orasidagi farq"; automation potential -> "avtomatlashtirish
  salohiyati". These are the terms that decide whether the sentence carrying the whole finding
  is readable, so leaving them in English defeats the answer at exactly its most important line.
- English: the same content written for an English reader, NOT a sentence-by-sentence translation
  of the Uzbek. Same facts, same order, same honesty, natural English, aimed at B1-B2.
- No headings, no bullet lists, no markdown. Paragraphs separated by a blank line (\\n\\n).
- Under 220 words per language.
- Do not sell Imora, do not mention this website, do not end with encouragement.

Output the JSON object only — no fence, no preamble, no commentary.

THE DOSSIER:
${grounding}`;
}

/** Same normalisation `gen-answers.mjs` applies: markers only, never words. */
function stripEmphasis(text) {
  return text
    .replace(/\*\*(.+?)\*\*/gs, "$1")
    .replace(/__(.+?)__/gs, "$1")
    .replace(/\*\*/g, "");
}

const map = loadField(field);
const file = contentFile(field);
const out = readJson(file, { field, jobs: {} });

const jobs = applyShard(
  map.jobs.filter((j) => !only || only.has(j.id)),
  shard,
);

console.log(`Writing exposure answers for ${jobs.length} job(s) in kasb/${field} via ${cliName()}…`);

let changed = 0;
let skipped = 0;
let blocked = 0;
let cappedOut = false;
const breaker = createBreaker();

for (const [i, job] of jobs.entries()) {
  const label = `[${i + 1}/${jobs.length}] ${job.id}`;
  const entry = out.jobs[job.id];

  // A pure backfill. Writing `aiRisk` alone into a job with no other answers
  // would put one section on a panel that has none of the seven around it, and
  // turn one "not researched yet" line in `kasb:validate` into seven "missing"
  // failures. That job wants `kasb:answers`, which writes all eight at once.
  if (!entry) {
    console.error(`${label} — no answers yet; run kasb:answers first`);
    blocked++;
    continue;
  }
  if (entry.aiRisk?.uz && entry.aiRisk?.en && !force) {
    skipped++;
    continue;
  }

  const dossier = dossierFor(field, job.id);
  if (!dossier) {
    console.error(`${label} — no dossier; run kasb:dossiers first`);
    blocked++;
    continue;
  }
  const grounding = groundingFrom(dossier);
  if (!grounding) {
    console.error(`${label} — dossier has no exposure section; run kasb:ai first`);
    blocked++;
    continue;
  }

  let parsed;
  const started = Date.now();
  try {
    const { text, cli } = runCliWithFallback(
      promptFor(map, job, grounding, entry.day?.en || ""),
      { timeoutMs: TIMEOUT_MS, fallback },
    );
    parsed = extractJson(text);
    if (!parsed || typeof parsed !== "object") {
      console.error(`${label} — output did not parse as an object`);
      continue;
    }
    // Told to return `{ "aiRisk": {…} }`, and a model that returns the inner
    // object instead has answered the question correctly in the wrong wrapper.
    const value = parsed.aiRisk ?? parsed;
    const uz = stripEmphasis(String(value?.uz || "").trim());
    const en = stripEmphasis(String(value?.en || "").trim());
    if (!uz || !en) {
      console.error(`${label} — came back missing ${!uz ? "uz" : "en"}`);
      continue;
    }

    // Written in `gen-answers.mjs` order so the file diffs by one key rather
    // than reshuffling every job it touches.
    const merged = { ...entry, aiRisk: { uz, en } };
    const ordered = {};
    for (const key of KEY_ORDER) if (merged[key]) ordered[key] = merged[key];
    for (const key of Object.keys(merged)) if (!(key in ordered)) ordered[key] = merged[key];
    out.jobs[job.id] = ordered;

    changed++;
    breaker.ok();
    const n = uz.split(/\s+/).length + en.split(/\s+/).length;
    const secs = Math.round((Date.now() - started) / 1000);
    console.log(`${label} — ${n} words in ${secs}s via ${cli}`);
  } catch (err) {
    console.error(`${label} — FAILED: ${err.message}`);
    if (breaker.fail(err)) {
      console.error(
        `\nstopping: ${breaker.reason}, not this job.\n` +
          `Everything already written is kept — re-run the same command to pick up\n` +
          `where it stopped.`,
      );
      cappedOut = true;
      break;
    }
  }
}

if (!changed) {
  console.log(
    `no changes · skipped (already answered): ${skipped}` +
      (blocked ? ` · not ready: ${blocked}` : ""),
  );
} else if (dryRun) {
  console.log(`dry run — ${changed} job(s) would change`);
} else {
  const ordered = {};
  for (const j of map.jobs) if (out.jobs[j.id]) ordered[j.id] = out.jobs[j.id];
  writeJson(file, { field, jobs: ordered });
  console.log(
    `wrote src/data/kasb/content/${field}.json — ${changed} answered` +
      ` · skipped: ${skipped}${blocked ? ` · not ready: ${blocked}` : ""}`,
  );
}

// After the write, never before: a cap must not cost the jobs that did
// succeed. Non-zero so a driver stops rather than citing half a field.
if (cappedOut) process.exit(2);
