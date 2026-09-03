// Turn each job's dossier into the seven answers the panel prints — in Uzbek
// and English — and write them to src/data/kasb/content/<field>.json.
//
// The split from `gen-dossiers.mjs` is the same one the courses and admission
// pipelines make, and it exists because researching and writing fail
// differently. A model asked to browse *and* write in one turn writes around
// whatever it happened to find; a model given a finished dossier and told to
// write only from it produces prose whose every claim is checkable against a
// file on disk. `check-numbers.mjs` then does exactly that check.
//
// Both languages come out of one call rather than a translation pass, because
// the failure mode of translating afterwards is that the English becomes a
// gloss of the Uzbek instead of a reading in its own right — and the English
// here is the version a student practising for IELTS will actually sit with.
//
// Usage:
//   node scripts/kasb/gen-answers.mjs <field> [--only=a,b] [--force] [--dry-run] [--fallback]
//
// Run one instance per field at a time: every job's answers land in ONE file,
// so two concurrent runs each write back only their own slice.
import { cliName, createBreaker, runCliWithFallback } from "./cli.mjs";
import {
  contentFile,
  dossierFor,
  extractJson,
  loadField,
  parseArgs,
  readJson,
  writeJson,
} from "./plan.mjs";

const TIMEOUT_MS = Number(process.env.KASB_ANSWERS_TIMEOUT_MS) || 420_000;

const { field, only, force, dryRun, fallback } = parseArgs(process.argv.slice(2));
if (!field) {
  console.error("usage: node scripts/kasb/gen-answers.mjs <field> [--only=…] [--force]");
  process.exit(1);
}

/** The keys the panel renders, with what each one is answering. */
const KEYS = {
  day: "What does the day look like?",
  aiRisk: "Will AI replace this job?",
  need: "What do you need to start?",
  study: "Where do you study, and for how long?",
  fromUz: "Where can you actually work?",
  findWork: "Where are the jobs posted?",
  englishNote: "How much English, honestly?",
  time: "Time to the first paycheck",
};

function promptFor(map, job, dossier) {
  // Section (14) is the exposure research, and it is absent from every dossier
  // written before it was added to the prompt. The key is asked for only when
  // the evidence is on the page: a model asked "will AI replace this job?" with
  // nothing to read will answer anyway, from the general mood about AI, and an
  // unsourced automation claim is the most repeatable wrong thing this product
  // can print. `kasb:ai` backfills the section; until it has run for a job, the
  // panel simply shows no such heading.
  const hasExposure = dossier.includes("### (14)");
  return `Below is a research dossier about one job. Write the ${hasExposure ? "eight" : "seven"} answers a career-map
panel prints about it, in Uzbek AND English, and return them as JSON and nothing else.

THE READER is an Uzbek 16-to-19-year-old deciding where in the world to study and work. They are
studying for IELTS. They have no career vocabulary and no adult in the room who has done this
job. They are not stupid — they are uninformed, and they can tell when they are being sold to.

THE JOB: ${job.name} (${map.field.title})

Return exactly this shape:
{
  "day":         { "uz": "...", "en": "..." },${hasExposure ? `
  "aiRisk":      { "uz": "...", "en": "..." },` : ""}
  "need":        { "uz": "...", "en": "..." },
  "study":       { "uz": "...", "en": "..." },
  "fromUz":      { "uz": "...", "en": "..." },
  "findWork":    { "uz": "...", "en": "..." },
  "englishNote": { "uz": "...", "en": "..." },
  "time":        { "uz": "...", "en": "..." }
}

WHAT EACH ONE ANSWERS

"day" — Kuningiz qanday o'tadi? / What does the day look like?
  One or two paragraphs. Concrete tasks, named tools, real hours. Say what share of the day is
  the glamorous part and what share is the rest. Shift work, on-call and night work go here.

${hasExposure ? `"aiRisk" — Buni sun'iy intellekt almashtiradimi? / Will AI replace this job?
  One or two paragraphs, entirely from section (14). Lead with the published figure and who
  published it — "ILO 2025 exposure index: 0.53, gradient 3" — then say which of the tasks in
  "day" that index treats as exposed and which it does not. That split is the whole value: a job
  is rarely replaced whole, and the reader needs to know which half of their day changes.
  Where the dossier says an index measures TASK exposure rather than JOB elimination, say so in
  plain words; the two get reported as the same number everywhere else this reader looks.
  If section (14) says no index covers this occupation, write that plainly — "bu kasb uchun
  rasmiy baholash topilmadi" — and stop. Do not reason from the task list to a verdict, do not
  reassure, do not warn. No adjective survives here that a statistic did not put there.

` : ""}"need" — Boshlash uchun nima kerak? / What do you need to start?
  One or two paragraphs. The qualification by its real name and level, or plainly that none is
  required. Separate what is legally required from what is merely typical. Name the certificate
  and its issuing body where a certificate genuinely substitutes for a degree.

"study" — Qayerda va qancha o'qiysiz? / Where do you study, and for how long?
  THE MOST IMPORTANT ONE, and the reason this pipeline exists. Two to four paragraphs.
  Name real institutions. Start with Uzbekistan: which universities or colleges teach this, the
  programme's actual name, its length, its kontrakt cost — or say plainly that nothing here
  teaches it. Then the destinations worth going for: named universities, the real programme
  title, length, language of instruction, annual international tuition. Then what recognition of
  an Uzbek diploma involves, if it is gated. If the dossier does not support a country, leave
  that country out — do not pad to a round number.

"fromUz" — Qayerda ishlash mumkin? / Where can you actually work?
  One or two paragraphs. Whether the job exists in Uzbekistan and who employs for it; whether
  the remote route is real for THIS occupation and what a foreign employer actually requires;
  which destinations are realistic to move to and which are effectively closed.

"findWork" — Ishni qayerdan topasiz? / Where are the jobs posted?
  One or two paragraphs. Named boards, registers, ministry portals, hospital groups' own careers
  pages, professional bodies' lists, freelance platforms — with the actual site names. Say which
  are open to someone applying from Uzbekistan and which need a local right to work first. Names
  only from the dossier; never invent a site.

"englishNote" — Ingliz tili qanchalik kerak? / How much English, honestly?
  One or two paragraphs, and be exact about the exam. Several destinations are not gated on
  IELTS at all — Austria on German, Japan on JLPT, China on HSK, the United States commonly on
  TOEFL — and this reader is on an IELTS platform and will assume otherwise unless told. Give
  the university's entry requirement and, separately, what the job itself needs day to day; the
  gap between them is the useful part.

"time" — Birinchi maosh / Time to the first paycheck
  A SHORT phrase, not a sentence, and at most 20 words. This is printed in a table cell.
  Examples: "~10 oy" / "~10 months", "4 yil o'qish + 1 yil rezidentura" / "4 years of study + 1
  year residency". ONE route only — the one this job is classed as. Do not list the timeline for
  three countries side by side; a cell that tries to hold every route holds none of them
  legibly, and the per-country detail belongs in "study".

HOW TO WRITE

- Every fact comes from the dossier. If the dossier does not say it, you do not write it. A
  claim you cannot point at a line of the dossier for is a fabrication, and a fabricated
  university programme or job board is worse here than an empty section.
- Numbers, institution names, programme titles, exam names, scores and URLs must match the
  dossier exactly. Do not round, tidy, translate or reconstruct them. Currency as "USD 4,200",
  "EUR 3,000", "UZS 8,000,000" — never a bare symbol.
- WRITE EVERY NUMBER IN DIGITS. "2025/26", not "twenty twenty five to twenty twenty six";
  "120 credits", not "one hundred twenty credits"; "Level 9", not "Level nine"; "3x", not
  "threefold". This is not a style preference. The checker finds numbers by looking for digits,
  so a figure spelled out in words is never compared against the dossier at all — it slips past
  the one test that catches a fee or a year quietly drifting. Spelling numbers out also costs
  roughly a fifth of the word budget for nothing.
- DO NOT SUPPLY A FIGURE THE DOSSIER OMITS, however sure you are of it. If the dossier names a
  programme but not its credit count, write the programme without the credit count. The same for
  a percentage, a population, a pass rate, a class size. These are the fabrications that survive
  review, because they are not wild — a 4-semester master's really is usually 120 credits, so the
  number reads as research to everyone except the reader who goes to check it and finds the
  university says something else. An answer that omits a detail is incomplete; an answer that
  invents one is untrue, and only one of those can be fixed later.
- DO NOT DO ARITHMETIC. Never add fees into a total, never convert a currency, never turn a
  monthly figure into a yearly one, never average a range. If the dossier lists "USD 130 account
  fee + USD 100 per credential", you write both of those, not "USD 230". A number you computed
  reads exactly like a number you sourced, and the reader cannot tell the difference — but it is
  not in any register, so when they go to check it, it is not there.
- Never write a correction into the prose. "60210404 emas 60210504" ("not 60210404 but
  60210504") states a code that does not exist in order to deny it, and the reader has no way to
  tell which half is real. Work out which value is right and write only that one. The same goes
  for "earlier sources said X, but actually Y" — the reader wants Y.
- Do not build a URL out of a brand name. If the dossier names Fiverr but never gives its
  address, write "Fiverr", not "fiverr.com". Constructed addresses are wrong often enough to
  matter (careers.example.com against example.com/careers), and a reader types what you print.
- Codes, like numbers, are copied whole and never joined. Two classification codes on adjacent
  lines are two codes; concatenating them makes a third that classifies nothing.
- Keep each figure with the route it belongs to. Fees, exams and timelines differ by country;
  a number lifted from the United States paragraph and printed against the United Kingdom is a
  fabrication even though both numbers appear in the dossier.
- Anything the dossier's section (12) marks UNVERIFIED is not usable. Do not write it in softer
  words either.
- Uzbek: plain, direct, second person, no adult-to-child register, no motivational language, no
  exclamation marks. Latin script. Use the straight apostrophe form the map already uses
  (o'qish, ma'lumot).
- English: the same content written for an English reader, NOT a translation of the Uzbek
  sentence by sentence. Same facts, same order, same honesty, natural English. Aim at a B1-B2
  reader — this is IELTS reading practice as well as a career page, so clear beats simple.
- No headings, no bullet lists, no markdown inside the values. Paragraphs separated by a blank
  line (\\n\\n). Keep each answer under 220 words per language, except "study" which may reach 320.
- Do not sell Imora, do not mention this website, do not end with encouragement.

Output the JSON object only — no fence, no preamble, no commentary.

THE DOSSIER:
${dossier}`;
}

const map = loadField(field);
const out = readJson(contentFile(field), { field, jobs: {} });
const jobs = map.jobs.filter((j) => !only || only.has(j.id));

console.log(`Writing answers for ${jobs.length} job(s) in kasb/${field} via ${cliName()}…`);

const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Strip emphasis the model added despite being told not to.
 *
 * Only `**bold**` and `__underline__`, and only the markers — every word and
 * every figure survives, so this is a lossless normalisation rather than a
 * rewrite. Some jobs draw it out of the model reliably (it likes to bold a
 * fee or a programme code) and regenerating does not shake it loose; the panel
 * renders plain text, so the markers would ship as literal asterisks.
 *
 * Headings and bullet lists are deliberately NOT touched. Flattening those
 * needs judgement about where a sentence begins, and a machine guessing at it
 * produces prose nobody wrote — so `validate.mjs` still fails on them and the
 * job gets written again properly.
 */
function stripEmphasis(text) {
  return text
    .replace(/\*\*(.+?)\*\*/gs, "$1")
    .replace(/__(.+?)__/gs, "$1")
    .replace(/\*\*/g, "");
}

let changed = 0;
let cappedOut = false;
const breaker = createBreaker();
for (const [i, job] of jobs.entries()) {
  const label = `[${i + 1}/${jobs.length}] ${job.id}`;
  if (!force && out.jobs[job.id]) continue;

  const dossier = dossierFor(field, job.id);
  if (!dossier) {
    console.error(`${label} — no dossier; run kasb:dossiers first`);
    continue;
  }

  let parsed;
  try {
    const { text } = runCliWithFallback(promptFor(map, job, dossier), {
      timeoutMs: TIMEOUT_MS,
      fallback,
    });
    parsed = extractJson(text);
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
    continue;
  }
  if (!parsed || typeof parsed !== "object") {
    console.error(`${label} — output did not parse as an object`);
    continue;
  }

  // The keys this job was actually asked for. `aiRisk` is requested only when
  // the dossier carries section (14), so counting it against a job whose
  // dossier predates that section reports a gap that is not one — and a run of
  // false "missing" lines is how a real one stops being noticed.
  const asked = Object.keys(KEYS).filter(
    (k) => k !== "aiRisk" || dossier.includes("### (14)"),
  );
  const answers = {};
  const missing = [];
  for (const key of asked) {
    const v = parsed[key];
    const uz = stripEmphasis(String(v?.uz || "").trim());
    const en = stripEmphasis(String(v?.en || "").trim());
    if (!uz || !en) {
      missing.push(key);
      continue;
    }
    answers[key] = { uz, en };
  }
  if (missing.length === asked.length) {
    console.error(`${label} — nothing usable came back`);
    continue;
  }

  out.jobs[job.id] = answers;
  changed++;
  breaker.ok();
  const words = Object.values(answers).reduce(
    (n, a) => n + a.uz.split(/\s+/).length + a.en.split(/\s+/).length,
    0,
  );
  console.log(
    `${label} — ${Object.keys(answers).length}/${asked.length} answers, ${words} words${
      missing.length ? ` (missing: ${missing.join(", ")})` : ""
    }`,
  );
}

if (!changed) {
  console.log("no changes");
} else if (dryRun) {
  console.log(`dry run — ${changed} job(s) would change`);
} else {
  // Written in map order so the file diffs cleanly when one job is redone.
  const ordered = {};
  for (const j of map.jobs) if (out.jobs[j.id]) ordered[j.id] = out.jobs[j.id];
  writeJson(contentFile(field), { field, jobs: ordered });
  console.log(`wrote src/data/kasb/content/${field}.json — ${changed} job(s) updated`);
}

// After the write, never before: a cap must not cost the jobs that did
// succeed. Non-zero so `run-field.mjs` stops rather than citing half a field.
if (cappedOut) process.exit(2);
