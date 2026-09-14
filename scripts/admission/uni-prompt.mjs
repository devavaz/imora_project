// Print a paste-ready research prompt for the Gemini web app (gemini.google.com),
// for a BATCH of universities at one degree level.
//
//   node scripts/admission/uni-prompt.mjs [--level=bachelor|master] [--country=it,pl]
//                                         [--only=a,b] [--batch=5] [--batch-num=2]
//                                         [--all] [--force] [--list]
//   node scripts/admission/uni-prompt.mjs --open [--country=it,pl] [--count=20] [--low-band]
//
// Two modes, and the difference is who chooses the universities.
//
// The default names a batch from `uni-targets.json` — a roster somebody
// curated, with the official domain already pinned beside each name. Use it
// when the list is the part you trust.
//
// `--open` names none of them. It asks the model to FIND as many universities
// as it can that fit the product's own criteria, and to return the official
// domain with each record. That is discovery and research in one turn, which
// the CLI pipeline deliberately keeps apart — so the safeguards move to the
// importer: `uni-import.mjs` registers an unknown university as a new target
// only after checking its self-declared domain is not an aggregator, that
// every load-bearing citation sits on it, and that it is not a university the
// list already carries under another slug.
//
// Input   scripts/admission/uni-targets.json + whatever already validates on disk
// Output  the prompt text on stdout (or one file per batch under .tmp/uni-prompts/ with --all)
// Then    paste Gemini's answer into a file and run:  npm run uni:import -- <file>
//
// ## Why this exists beside uni-research.mjs
//
// The CLI path (`npm run uni:research`) is the same job driven by a web-searching
// agent. When that agent's account is capped — which it announces as a bare
// "Agent execution terminated due to error" — the research does not have to
// stop: a person with a browser can do the searching, and the only thing the
// pipeline actually needs back is a record that `uni-schema.mjs` accepts.
//
// So the prompt is generated from the same targets, carries the same rules and
// the same frozen ISCED menu, and asks for the same object. What changes is the
// wrapper: one message covers several universities (a chat turn is expensive to
// set up and cheap to extend), the answer is asked for as one fenced ```json
// block because that is what a chat UI gives you a copy button for, and
// `uni-import.mjs` is the half that unwraps and validates it. A record that
// arrives this way is indistinguishable from a CLI one — it passes the same
// validator or it is not written.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseArgs, readJson, today } from "../lib/opencode.mjs";
import { COUNTRY_CODES, LEVELS, SOURCE_FIELDS, iscedMenu, validateRecord } from "./uni-schema.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const TARGETS = path.join(HERE, "uni-targets.json");
const OUT_DIR = path.join(ROOT, "content/admission/universities");
const PROMPT_DIR = path.join(ROOT, ".tmp/uni-prompts");

/* The open prompt hands the model the countries it may search, and a bare
   two-letter code is not an instruction — "lv" is Latvia to this file and
   nothing at all to a reader. The codes themselves stay the source of truth;
   this is only how they are spoken. */
const COUNTRY_NAMES = {
  it: "Italy", ch: "Switzerland", de: "Germany", gb: "United Kingdom", kr: "South Korea",
  tr: "Türkiye", us: "United States", ca: "Canada", au: "Australia", at: "Austria",
  pl: "Poland", hu: "Hungary", cn: "China", jp: "Japan", nl: "Netherlands", fr: "France",
  es: "Spain", ie: "Ireland", cz: "Czechia", lv: "Latvia", lt: "Lithuania",
  ae: "United Arab Emirates", my: "Malaysia", fi: "Finland", se: "Sweden", hk: "Hong Kong",
  tw: "Taiwan", nz: "New Zealand", no: "Norway",
};

const args = parseArgs(process.argv.slice(2));
const flag = (name, fallback = "") =>
  (args.rest.find((a) => a.startsWith(`--${name}=`)) || "").slice(name.length + 3) || fallback;

const levelGiven = args.rest.some((a) => a.startsWith("--level="));
const level = flag("level", "bachelor");
if (!(level in LEVELS)) {
  console.error(`--level must be one of: ${Object.keys(LEVELS).join(", ")}`);
  process.exit(1);
}
const countries = flag("country")
  .split(",")
  .map((c) => c.trim().toLowerCase())
  .filter(Boolean);
const batchSize = Number(flag("batch", "5")) || 5;
const batchNum = Number(flag("batch-num", "1")) || 1;
const wantAll = args.rest.includes("--all");
const listOnly = args.rest.includes("--list");
const openMode = args.rest.includes("--open");
/* One message covering both degrees is the default for an open search: a
   university's bachelor's and master's pages are found by the same searching,
   and asking twice pays for that searching twice. `--level=` narrows it back
   to one. The roster mode stays single-level — there the batch IS the unit of
   work, and doubling it doubles what the model has to hold at once. */
const bothLevels = openMode && !levelGiven;
/* Both levels doubles the records per university, and a chat turn has a
   ceiling — past roughly twenty records the model stops opening pages and
   starts filling the tail in from memory, which is the one failure the schema
   cannot see. The default is per-university, so it halves when both levels are
   asked for. */
const wantCount = Number(flag("count", "")) || (openMode && !levelGiven ? 10 : 20);
const lowBandOnly = args.rest.includes("--low-band");

const { targets } = readJson(TARGETS, { targets: [] });
if (!Array.isArray(targets) || targets.length === 0) {
  console.error(`No targets in ${path.relative(ROOT, TARGETS)} — run: npm run uni:discover -- <country>`);
  process.exit(1);
}

const suffix = LEVELS[level].suffix;
const recordId = (target, lv = level) => `${target.id}-${LEVELS[lv].suffix}`;

/* Same "already researched" test the CLI runner uses, so the two paths cannot
   disagree about what is left to do: a file that validates against its own
   target's domain is done, anything else is pending. */
function done(target, lv = level) {
  const file = path.join(OUT_DIR, `${recordId(target, lv)}.json`);
  if (!fs.existsSync(file)) return false;
  try {
    validateRecord(readJson(file), { domain: target.domain });
    return true;
  } catch {
    return false;
  }
}

/**
 * The open prompt: no roster, only criteria.
 *
 * It still carries the whole schema, because the record is what the importer
 * validates either way. What it adds is `domain` — the university's official
 * host, which in the default mode comes from the curated target list and here
 * has to come from the model. Everything downstream keys off that one string:
 * it is the host every load-bearing citation must sit on, so a record that
 * declares a domain it did not cite from is rejected rather than trusted.
 *
 * The already-covered list is in the prompt for one reason: without it the
 * model returns the same twelve famous universities every run, and a duplicate
 * costs a whole record's worth of reading to discover.
 */
function openPrompt() {
  const degree = LEVELS[level].label;
  const DEGREE = degree.toUpperCase();
  const levelPhrase = bothLevels ? "that record's own degree level" : `${degree} level`;
  const audience = bothLevels
    ? "students in Uzbekistan choosing where to study abroad"
    : level === "master"
      ? "graduates in Uzbekistan choosing where to do a master's"
      : "18-year-olds in Uzbekistan finishing school";

  /* What is already researched, and at which level — because in both-level mode
     "we have this university" is only half an answer. A university with a
     bachelor's row and no master's row is still work, and saying so is what
     stops the model either re-researching it or skipping it entirely. */
  let scope = targets;
  if (countries.length) scope = scope.filter((t) => countries.includes(t.country));
  const covered = scope
    .map((t) => {
      const have = Object.keys(LEVELS).filter((lv) => done(t, lv));
      if (have.length === 0) return null;
      const levelNote = bothLevels
        ? have.length === 2
          ? "both levels done — skip entirely"
          : `${LEVELS[have[0]].label} done — return ONLY its ${have[0] === "bachelor" ? "master's" : "bachelor's"} record, if it teaches one in English`
        : null;
      return `${t.name} (${t.domain})${levelNote ? ` — ${levelNote}` : ""}`;
    })
    .filter(Boolean)
    .sort();

  const countryList = (countries.length ? countries : COUNTRY_CODES)
    .map((c) => `${c} — ${COUNTRY_NAMES[c] || c.toUpperCase()}`)
    .join("\n");

  return `You are a research assistant building a comparison table for ${audience}.
It is the table they use to decide where to apply abroad. Today is ${today()}.

YOUR TASK: find as many universities as you can that fit the criteria below, research each one,
and return the records described at the end. There is no fixed list — finding the universities is
half the job. Quality bar: a record is only worth returning if you actually opened and read the
university's own pages for it. Twelve researched universities beat forty guessed ones, and a
single invented figure is worse than a missing university.
${
  bothLevels
    ? `
RETURN TWO RECORDS PER UNIVERSITY — one for its BACHELOR'S degrees and one for its MASTER'S
degrees. They are two rows in the table, not one. A university's bachelor's and master's entry
band, tuition and deadline are DIFFERENT FIGURES ON DIFFERENT PAGES: read both pages. If it
teaches only one of the two levels in English, return only that one record — that is a complete
answer, not a gap.
`
    : `
Research each one at ${DEGREE} level and return one record per university.
`
}

WHICH UNIVERSITIES QUALIFY — all five must be true:
1. It teaches ${bothLevels ? "bachelor's or master's" : degree} degrees fully in ENGLISH to international students.
2. It publishes an IELTS (or equivalent English test) requirement for admission.
3. It publishes its tuition for international / non-EU students on its own website.
4. It accepts applications from Uzbekistan — no nationality restriction that would exclude one.
5. It is in one of these countries (use the two-letter code, lower case, exactly as written):

${countryList}
${
  lowBandOnly
    ? `
PRIORITISE LOW ENTRY BANDS. The readers of this table sit at IELTS 5.5–6.5, and the list is
already full of universities demanding 6.5–7.0 that they cannot apply to. A university whose
published minimum is 5.5 or 6.0 is worth more here than a famous one demanding 7.0. Do not lower a
band to fit — report what the page says — but spend your searching on the universities that
publish the lower minimums.
`
    : `
SPREAD THE LIST. Prefer universities a Band 5.5–6.5 candidate can actually apply to and afford
over the famous ones everybody already lists; a mix of countries beats ten from one country. Do
not adjust any figure to fit that preference — report what the page says.
`
}${
    covered.length
      ? `
ALREADY IN THE TABLE. ${
          bothLevels
            ? "Read the note after each one: a university marked \"both levels done\" is finished, and one\nmarked with a single level still needs its other record."
            : "Do NOT return these, they are researched. Find different universities."
        }
${covered.map((c) => `  - ${c}`).join("\n")}
`
      : ""
  }
HOW TO RESEARCH EACH ONE: use Google Search to find its official site, then OPEN AND READ its
admission-requirements page, its international tuition page and its application-deadline page.
Every figure must come from the university's own website or, where the university genuinely does
not publish it, from a government or national-statistics page. A study-abroad agency, a blog, a
ranking aggregator, a "study in X" portal, a "top 10 cheapest universities" listicle and an AI
summary are NOT acceptable sources for any figure — use them only to locate the official page,
then read and cite the official page. Never answer a figure from memory: a remembered fee is
indistinguishable from a researched one, which is exactly what makes it worse than no record.

${
  bothLevels
    ? `DEGREE LEVEL: every figure in a record must be the one that applies to THAT record's level.
Entry bands, fees and deadlines routinely differ between bachelor's and master's and are published
on different pages; a bachelor's fee filed as a master's fee is the worst failure a record can
have, because it looks correct. Do not copy a figure from one record into the other — if you only
found one level's fee, return only that level's record.`
    : `DEGREE LEVEL: ${degree}. Every figure must be the one that applies to ${degree} programmes,
never the other level's. Entry bands, fees and deadlines routinely differ between the two and are
published on different pages; a bachelor's fee filed as a master's fee is the worst failure a
record can have, because it looks correct.`
}

FOR EACH RECORD, for INTERNATIONAL students on ENGLISH-TAUGHT programmes at ${levelPhrase}, find:

${figureList(levelPhrase)}

OUTPUT FORMAT — this is checked by a validator, so read it before you write.

Write NO prose: no "Let me research…", no progress notes, no summary of the pages you read, no
commentary after the data. Your entire answer is ONE fenced \`\`\`json block containing an ARRAY
of record objects:

\`\`\`json
[
  {
    "id": "unibo-${suffix}",
    "domain": "unibo.it",
    "name": "University of Bologna",
    "city": "Bologna",
    "country": "it",
    "type": "public",
    "level": "${level}",
    "band": 6.0,
    "altProof": ["TOEFL iBT 80", "Duolingo 110"],
    "tuition": { "usd": 3200, "local": "€3,000" },
    "scholarship": { "name": "Unibo Action 2 Study Grant", "local": "€11,000 / year", "usd": 11800, "coveragePercent": 100 },
    "livingUsd": 800,
    "deadline": "${Number(today().slice(0, 4)) + 1}-03-25",
    "intake": "September",
    "language": "English",
    "acceptance": null,
    "programs": [
      { "name": "Computer Science", "isced": "0613" },
      { "name": "Economics", "isced": "0311" },
      { "name": "Civil Eng.", "isced": "0732" }
    ],
    "website": "https://www.unibo.it/en/study",
    "sources": [
      { "fields": ["band", "altProof"], "title": "Language requirements", "url": "https://www.unibo.it/en/study/language-requirements", "checked": "${today()}" },
      { "fields": ["tuition", "living"], "title": "Tuition fees and contributions", "url": "https://www.unibo.it/en/study/fees", "checked": "${today()}" },
      { "fields": ["deadline", "intake"], "title": "Application calendar", "url": "https://www.unibo.it/en/study/calendar", "checked": "${today()}" },
      { "fields": ["scholarship"], "title": "Study grants for international students", "url": "https://www.unibo.it/en/study/grants", "checked": "${today()}" }
    ],
    "updated": "${today()}"
  }${
    bothLevels
      ? `,
  {
    "id": "unibo-ma",
    "domain": "unibo.it",
    "name": "University of Bologna",
    "city": "Bologna",
    "country": "it",
    "type": "public",
    "level": "master",
    "band": 6.5,
    "altProof": ["TOEFL iBT 90"],
    "tuition": { "usd": 3200, "local": "€3,000" },
    "scholarship": null,
    "livingUsd": 800,
    "deadline": "${Number(today().slice(0, 4)) + 1}-01-31",
    "intake": "September",
    "language": "English",
    "acceptance": null,
    "programs": [
      { "name": "Artificial Intelligence", "isced": "0613" },
      { "name": "Quantitative Finance", "isced": "0412" },
      { "name": "Public Health", "isced": "1021" }
    ],
    "website": "https://www.unibo.it/en/study/second-cycle",
    "sources": [
      { "fields": ["band", "altProof"], "title": "Master's admission requirements", "url": "https://www.unibo.it/en/study/second-cycle/requirements", "checked": "${today()}" },
      { "fields": ["tuition", "living"], "title": "Tuition fees", "url": "https://www.unibo.it/en/study/fees", "checked": "${today()}" },
      { "fields": ["deadline", "intake"], "title": "Master's application calendar", "url": "https://www.unibo.it/en/study/second-cycle/calendar", "checked": "${today()}" }
    ],
    "updated": "${today()}"
  }`
      : ""
  }
]
\`\`\`

Rules the answer is checked against — a record breaking any of them is discarded, not corrected:
- "domain" is the university's OFFICIAL host, no protocol and no path: "unibo.it", "ku.ac.ae",
  "en.hit.edu.cn". This is the single most important field in the record, because every citation
  is checked against it. It must be the university's own domain — never an aggregator, a
  government portal, a Wikipedia page or an agency.
${
  bothLevels
    ? `- "id" is a short lowercase slug of the university plus "-ba" for its bachelor's record and
  "-ma" for its master's one: "unibo-ba" and "unibo-ma", "khalifa-ba" and "khalifa-ma". Letters,
  digits and hyphens only. Use the SAME slug for both of a university's records, and never return
  the same id twice.
- "level" is "bachelor" in a "-ba" record and "master" in a "-ma" record, and must agree with the
  id. "type" is "public" or "private". "country" is one of the two-letter codes listed above,
  lower case.`
    : `- "id" is a short lowercase slug of the university plus "-${suffix}": "unibo-${suffix}",
  "tudublin-${suffix}", "khalifa-${suffix}". Letters, digits and hyphens only. One record per
  university; do not return the same university twice.
- "level" is exactly "${level}". "type" is "public" or "private". "country" is one of the
  two-letter codes listed above, lower case.`
}
- "sources[].fields" may only contain these names: ${SOURCE_FIELDS.join(", ")}.
- "band", "tuition" and "deadline" must EACH appear in the "fields" of at least one source whose
  URL is on that university's own "domain". A record that cites an agency for the fee is discarded.
- If "scholarship" is not null, at least one source on that domain must list "scholarship".
- "checked" is ${today()} on every source, and every URL must be one you actually opened.
- "deadline" must be a date after ${today()}. If the next cycle's date is not published yet, take
  the most recent deadline the university itself published for that level and give the same
  day and month in the next cycle — a date rolled forward from its own page is an estimate the
  reader can check, and it is cited to the page that states it.
- "website" is the university's own English-language page for international applicants, on its
  own domain.
- Give 4–6 sources per university, each labelled with the fields it backs.
- NEVER invent a figure to fill a field. If band, tuition or deadline is genuinely not published
  for a level, simply LEAVE THAT RECORD OUT and research another university instead — in this mode
  there is no fixed list to account for, so a gap costs nothing.

Aim for about ${wantCount} universities${bothLevels ? ` (so up to ${wantCount * 2} records)` : ""}. Work through them one at a time — search, read, write the
record — rather than assembling a list of names first and filling in numbers afterwards, which is
how remembered figures get in. If you run short of room, return the records you have finished; a
short complete answer is usable and a long truncated one is not.

Codes you may use for "programs[].isced" (four digits, nothing outside this list):

${iscedMenu()}
`;
}

if (openMode) {
  if (wantAll) {
    fs.mkdirSync(PROMPT_DIR, { recursive: true });
    const file = path.join(
      PROMPT_DIR,
      `open-${bothLevels ? "all" : level}${countries.length ? `-${countries.join("-")}` : ""}.txt`,
    );
    fs.writeFileSync(file, openPrompt());
    console.log(path.relative(ROOT, file));
  } else {
    process.stdout.write(openPrompt());
    console.error(
      `\n[open ${bothLevels ? "bachelor's + master's" : LEVELS[level].label} search` +
        `${countries.length ? `, ${countries.join(", ")}` : `, ${COUNTRY_CODES.length} countries`}` +
        `, aiming for ~${wantCount}]` +
        `\n[import the answer with: npm run uni:import -- <file>]`,
    );
  }
  process.exit(0);
}

let pending = targets;
if (args.only) pending = pending.filter((t) => args.only.includes(t.id));
if (countries.length) pending = pending.filter((t) => countries.includes(t.country));
if (!args.force) pending = pending.filter((t) => !done(t));

if (pending.length === 0) {
  console.error(`Nothing pending for ${LEVELS[level].label}${countries.length ? ` in ${countries.join(", ")}` : ""}.`);
  process.exit(1);
}

const batches = [];
for (let i = 0; i < pending.length; i += batchSize) batches.push(pending.slice(i, i + batchSize));

if (listOnly) {
  console.log(`${pending.length} pending ${LEVELS[level].label} record(s), ${batches.length} batch(es) of ${batchSize}:`);
  batches.forEach((batch, i) => {
    console.log(`  ${String(i + 1).padStart(2)}  ${batch.map((t) => t.id).join(", ")}`);
  });
  process.exit(0);
}

/**
 * The nine figures, worded identically in both prompts.
 *
 * They are one function rather than two copies because the wording is the
 * contract: "the university's own estimate, otherwise the visa proof-of-funds
 * figure" is a rule the validator cannot check and the model follows only
 * because it is written down. Two copies would drift, and the drift would show
 * up as a corpus where half the living costs mean something different.
 */
function figureList(L) {
  return `1. band — the IELTS Academic overall minimum for admission at ${L}. A whole or half point
   between 4 and 9. If programmes differ, use the most common minimum for English-taught entry.
2. altProof — English tests accepted INSTEAD of IELTS, each with its threshold:
   "TOEFL iBT 88", "Duolingo 120", "PTE Academic 59".
3. tuition — annual tuition for an international (non-EU) student at ${L}, in the currency the
   university bills ("tuition.local", e.g. "€3,900", "¥24,000", "RM 29,000") AND the same figure
   in US dollars ("tuition.usd", a plain number). Include compulsory annual fees a student cannot
   avoid. If tuition is free and only a semester contribution is charged, say so in tuition.local
   ("€172 semester fee") and put the annual total in tuition.usd.
4. scholarship — the strongest university-funded scholarship or automatic tuition discount
   generally open to new international applicants at ${L}: official name, maximum annual award in
   the billing currency ("local"), the same amount in USD ("usd"), and the maximum whole
   percentage of one year's tuition it covers ("coveragePercent", 1–100; use 100 for a
   full-tuition award, otherwise calculate it from the official award and the tuition above and
   round to a whole percent). If the university publishes no generally available award, return
   null. Never substitute a government scheme, a loan, work-study, or an award restricted to one
   nationality or one department.
5. deadline — the NEXT application deadline for international entry at ${L}, as YYYY-MM-DD, and
   "intake", the month studies start.
6. language — language(s) of instruction on those programmes.
7. livingUsd — typical monthly student living cost in that city in USD; the university's own
   estimate if it publishes one, otherwise the monthly living amount a student must prove for the
   visa or residence permit (the proof-of-funds / subsistence figure, divided by 12 if annual).
   That is the state's own estimate and is acceptable here. This field is never a reason to skip
   a university; only band, tuition and deadline are.
8. acceptance — the acceptance rate as a percentage IF the university itself publishes one. Most
   do not: return null rather than a number from a ranking site.
9. programs — three to five English-taught subjects at ${L} it is known for, each
   { "name": "<short label as its own catalogue writes it>", "isced": "<four-digit code>" }.
   The name is a catalogue label ("Computer Eng.", "Data Science", "Business"), not a full degree
   title. The code is the ISCED-F 2013 detailed field the programme belongs to and MUST be one of
   the codes listed at the bottom of this message — that list is our field map, and a code outside
   it joins to nothing and is discarded. Classify from what the programme actually teaches, not
   from its name: a "Management and Technology" degree that is a business degree is 0413, not
   0613. If a programme fits none of the listed fields, OMIT "isced" and give only the name — an
   unclassified programme still lists correctly, a wrongly classified one puts a university in
   front of a student choosing a different subject.
`;
}

function promptFor(batch) {
  const degree = LEVELS[level].label;
  const DEGREE = degree.toUpperCase();
  const audience =
    level === "master"
      ? "graduates in Uzbekistan choosing where to do a master's"
      : "18-year-olds in Uzbekistan finishing school";

  const roster = batch
    .map(
      (t, i) =>
        `${i + 1}. id "${recordId(t)}" — ${t.name}, ${t.city}, ${t.country.toUpperCase()}` +
        `\n   official site: https://${t.domain}   (every cited figure must be on this domain)`,
    )
    .join("\n");

  return `You are a research assistant building factual records for a comparison table that ${audience}
will use to decide where to apply. Today is ${today()}.

Research these ${batch.length} universities, at ${DEGREE} level only:

${roster}

Use Google Search to find the right pages and then OPEN AND READ each one. Every figure must come
from the university's own website (the domain listed beside it) or, where the university genuinely
does not publish it, from a government or national-statistics page. A study-abroad agency, a blog,
a ranking aggregator, a "study in X" portal and an AI summary are NOT acceptable sources for any
figure — use them only to locate the official page, then read and cite the official page. Do not
answer any figure from memory: a remembered fee is indistinguishable from a researched one, which
is exactly what makes it worse than no record at all.

DEGREE LEVEL: ${degree}. Every figure must be the one that applies to ${degree} programmes, never
the other level's. Entry bands, fees and deadlines routinely differ between the two and are
published on different pages; a bachelor's fee filed as a master's fee is the worst failure a
record can have, because it looks correct.

For each university, find — for INTERNATIONAL students on ENGLISH-TAUGHT ${DEGREE} programmes:

${figureList(levelPhrase)}

OUTPUT FORMAT — this is checked by a validator, so read it before you write.

Write NO prose: no "Let me research…", no progress notes, no summary of the pages you read, no
commentary after the data. Your entire answer is ONE fenced \`\`\`json block containing an ARRAY
with one object per university, in the order they are listed above:

\`\`\`json
[
  {
    "id": "${recordId(batch[0])}",
    "name": "${batch[0].name}",
    "city": "${batch[0].city}",
    "country": "${batch[0].country}",
    "type": "public",
    "level": "${level}",
    "band": 6.5,
    "altProof": ["TOEFL iBT 88", "Duolingo 120"],
    "tuition": { "usd": 4200, "local": "€3,900" },
    "scholarship": { "name": "International Excellence Scholarship", "local": "€2,000 / year", "usd": 2100, "coveragePercent": 50 },
    "livingUsd": 560,
    "deadline": "2026-05-31",
    "intake": "September",
    "language": "English",
    "acceptance": null,
    "programs": [
      { "name": "Computer Eng.", "isced": "0613" },
      { "name": "Civil Eng.", "isced": "0732" }
    ],
    "website": "https://${batch[0].domain}/en/international-applicants",
    "sources": [
      {
        "fields": ["band", "altProof"],
        "title": "Admission requirements for international applicants",
        "url": "https://${batch[0].domain}/en/admission/language-requirements",
        "checked": "${today()}"
      }
    ],
    "updated": "${today()}"
  }
]
\`\`\`

Rules the answer is checked against:
- "id" is exactly the id listed above for that university, and "level" is exactly "${level}".
- "type" is "public" or "private". "country" is the two-letter code listed above, lower case.
- "sources[].fields" may only contain these names: ${SOURCE_FIELDS.join(", ")}.
- "band", "tuition" and "deadline" must EACH appear in the "fields" of at least one source whose
  URL is on that university's own domain. A record that cites an agency for the fee is discarded.
- If "scholarship" is not null, at least one source on that domain must list "scholarship".
- "checked" is ${today()} on every source, and every URL must be one you actually opened.
- "deadline" must be a date after ${today()}. If the next cycle's date is not published yet, take
  the most recent deadline the university itself published for that level and give the same
  day and month in the next cycle — a date rolled forward from its own page is an estimate the
  reader can check, and it is cited to the page that states it.
- "website" is the university's own English-language page for international applicants.
- Give 4–6 sources per university, each labelled with the fields it backs.
- NEVER invent a figure to fill a field. If, after reading the official pages, band, tuition or
  deadline is genuinely not published for this level, return for that university ONLY
  { "id": "<its id>", "unavailable": "tuition: read /fees and /admissions, no international rate published" }
  and carry on with the rest. An honest gap is a usable result; a plausible invention is not.

Codes you may use for "programs[].isced" (four digits, nothing outside this list):

${iscedMenu()}
`;
}

if (wantAll) {
  fs.mkdirSync(PROMPT_DIR, { recursive: true });
  batches.forEach((batch, i) => {
    const file = path.join(PROMPT_DIR, `${level}-${String(i + 1).padStart(2, "0")}.txt`);
    fs.writeFileSync(file, promptFor(batch));
    console.log(`${path.relative(ROOT, file)}  ${batch.map((t) => t.id).join(", ")}`);
  });
  console.error(`\n${batches.length} prompt(s) written. Paste one into gemini.google.com, save the answer, then:`);
  console.error(`  npm run uni:import -- <answer-file>`);
} else {
  const batch = batches[batchNum - 1];
  if (!batch) {
    console.error(`--batch-num=${batchNum} is out of range (${batches.length} batch(es))`);
    process.exit(1);
  }
  process.stdout.write(promptFor(batch));
  console.error(
    `\n[batch ${batchNum}/${batches.length}: ${batch.map((t) => t.id).join(", ")}]` +
      `\n[copy: node scripts/admission/uni-prompt.mjs ${process.argv.slice(2).join(" ")} 2>/dev/null | pbcopy]`,
  );
}
