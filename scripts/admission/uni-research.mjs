// Research ONE university record per target, with a citation behind every
// figure, using a web-searching CLI — agy (antigravity-cli) by default,
// opencode with UNI_CLI=opencode; see scripts/lib/opencode.mjs.
//
//   node scripts/admission/uni-research.mjs [--only=a,b] [--level=bachelor|master]
//                                           [--force] [--shard=i/n] [--limit=n] [--dry-run]
//
// Input   scripts/admission/uni-targets.json   (name, city, country, official domain)
// Output  content/admission/universities/<id>-ba.json and <id>-ma.json — one
//         record per university PER LEVEL, because a university's bachelor's
//         and master's band, fee and deadline are different figures on
//         different pages, and the list compares a column down its length.
//         `--only` names targets, `--level` narrows to one of the two.
// Then    npm run uni:index   folds the files into the index the app reads
//
// ## Why the pipeline is shaped like this
//
// The figures on this screen — entry band, tuition, next deadline — are the
// three most-lied-about numbers in the Uzbek study-abroad market. An agency
// quotes a fee that is missing the semester contribution, a blog reprints a
// deadline from two intakes ago, and a "no IELTS" listicle is selling a
// language-school placement. So the pipeline's product is **not** the number;
// it is the number *plus the university's own page that states it*, which is
// why `uni-schema.mjs` rejects a record whose band, tuition or deadline is
// cited only off-site. A record that cannot cite itself is worth less than no
// record at all — the list keeps the sample banner instead.
//
// Resumable by design: a file that already validates is skipped unless
// --force, so a shard that dies on university 30 of 44 costs one university.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  applyShard,
  assertResearchCli,
  researchModel,
  parseArgs,
  readJson,
  runResearchJson,
  today,
  writeJson,
} from "../lib/opencode.mjs";
import { LEVELS, SOURCE_FIELDS, validateRecord } from "./uni-schema.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const TARGETS = path.join(HERE, "uni-targets.json");
const OUT_DIR = path.join(ROOT, "content/admission/universities");

/* Research is slow on purpose: a good run searches, then reads the fees page,
   the entry-requirements page and the calendar, several of them on hosts that
   answer in their own time. */
const TIMEOUT_MS = Number(process.env.UNI_RESEARCH_TIMEOUT_MS) || 900_000;

const args = parseArgs(process.argv.slice(2));
const { targets } = readJson(TARGETS, { targets: [] });
if (!Array.isArray(targets) || targets.length === 0) {
  console.error(`No targets in ${path.relative(ROOT, TARGETS)} — run: npm run uni:discover -- <country>`);
  process.exit(1);
}

assertResearchCli();
fs.mkdirSync(OUT_DIR, { recursive: true });

const levelArg = (process.argv.slice(2).find((a) => a.startsWith("--level=")) || "").slice(8);
if (levelArg && !(levelArg in LEVELS)) {
  console.error(`--level must be one of: ${Object.keys(LEVELS).join(", ")}`);
  process.exit(1);
}
const levels = levelArg ? [levelArg] : Object.keys(LEVELS);

/* One job per university per level. Sharded after the pairing, so a shard is
   a mix of both levels rather than "all the bachelor's work in shard 1". */
let queue = targets.flatMap((target) => levels.map((level) => ({ target, level })));
if (args.only) queue = queue.filter((job) => args.only.includes(job.target.id));
queue = applyShard(queue, args.shard);
if (args.limit) queue = queue.slice(0, args.limit);

function promptFor(target, level) {
  const id = `${target.id}-${LEVELS[level].suffix}`;
  const degree = LEVELS[level].label;
  const audience =
    level === "master"
      ? "a graduate in Uzbekistan choosing where to do a master's"
      : "an 18-year-old in Uzbekistan finishing school";

  return `You are a research assistant building a factual record for ONE university at ONE degree
level, for a comparison table ${audience} will use to decide where to apply.

UNIVERSITY: ${target.name}
CITY / COUNTRY: ${target.city}, ${target.country.toUpperCase()}
OFFICIAL SITE: https://${target.domain}
DEGREE LEVEL: ${degree} — every figure below must be the one that applies to ${degree}
programmes, never the other level's. Entry bands, fees and deadlines routinely differ
between the two and are published on different pages; a bachelor's fee filed as a
master's fee is the worst failure this record can have, because it looks correct.

Use web search to FIND the right pages and then OPEN and READ each one. Every figure must come from
the university's own website (${target.domain}) or, where the university genuinely does not
publish it, from a government or national statistics source. A study-abroad agency, a blog, a
ranking aggregator, a "study in X" portal and an AI summary are NOT acceptable sources for any
figure — use them only to locate the official page, then read and cite the official page.

Find, specifically, for INTERNATIONAL students on ENGLISH-TAUGHT ${degree.toUpperCase()} programmes:

1. The IELTS Academic overall minimum for admission to ${degree} study. If several programmes
   differ, use the most common minimum for English-taught ${degree} entry and note nothing else.
2. Any English test accepted INSTEAD of IELTS (TOEFL iBT, Duolingo, PTE, Cambridge, the
   university's own test). Name the test and its score threshold, e.g. "TOEFL iBT 88".
3. Annual tuition for a non-EU / international ${level === "master" ? "master's" : "undergraduate"} student, in the currency the university
   bills (tuition.local, e.g. "€3,900", "¥24,000", "RM 29,000"), AND the same figure converted
   to US dollars (tuition.usd, a plain number). Include compulsory annual fees a student cannot
   avoid. If tuition is free and only a semester contribution is charged, say so in
   tuition.local ("€172 semester fee") and put the annual total in tuition.usd.
4. The NEXT application deadline for international ${degree} entry, as YYYY-MM-DD, and the
   month studies start (intake). Master's cycles frequently close months before or after the
   bachelor's one — read the deadline page for this level, not the university's headline date.
5. Language(s) of instruction on those programmes.
6. Typical monthly student living cost in that city in USD — the university's own estimate if
   it publishes one, otherwise a national statistics or government figure.
7. The acceptance rate as a percentage IF the university publishes one. Most do not: return
   null rather than a number you found on a ranking site.
8. Three to five English-taught ${degree} subjects it is known for, short labels
   ("Computer Eng.", "Data Science", "Business").${
     level === "master"
       ? `\n9. Nothing about admission to the bachelor's programmes — if this university teaches no
   master's degrees in English, that is the answer, see the "unavailable" rule below.`
       : ""
   }

Answer with ONLY this JSON object — no markdown fence, no commentary:

{
  "id": "${id}",
  "name": "${target.name}",
  "city": "${target.city}",
  "country": "${target.country}",
  "type": "public" | "private",
  "level": "${level}",
  "band": 6.5,
  "altProof": ["TOEFL iBT 88", "Duolingo 120"],
  "tuition": { "usd": 4200, "local": "€3,900" },
  "livingUsd": 560,
  "deadline": "2027-05-31",
  "intake": "September",
  "language": "English",
  "acceptance": null,
  "programs": ["Computer Eng.", "Civil Eng."],
  "website": "https://${target.domain}/en/…",
  "sources": [
    {
      "fields": ["band", "altProof"],   // only these names: ${SOURCE_FIELDS.join(", ")}
      "title": "Admission requirements for international applicants",
      "url": "https://${target.domain}/…",
      "checked": "${today()}"
    }
  ],
  "updated": "${today()}"
}

If a web search FAILS or is rate-limited, do NOT answer from memory and do NOT stop.
Navigate the site instead: open https://${target.domain}, then follow the site's own links
towards Studies → Application / Admission → Fees / Deadlines, fetching each page you need.
Every figure must come from a page you actually fetched in this session. A remembered fee is
the one thing this record must never contain — it is indistinguishable from a researched one
and that is exactly why it is worse than no record.

Do the searching, reading and extraction YOURSELF — do not delegate any of it to a sub-agent
task. A research prompt that spawns one pays for the whole conversation twice and routinely
runs out of time before the record is written, which is the most common way this run fails.
Read at most six pages: the language-requirements page, the fees page, the deadlines page, and
whatever those three link to for the missing figures. Then answer.

Rules the answer is checked against, so read them before you write:
- "band", "tuition" and "deadline" must EACH be listed in the "fields" of at least one source
  whose URL is on ${target.domain}. A record that cites an agency for the fee is discarded.
- "deadline" must be a future intake, not a past one. If the next cycle's date is not published
  yet, use the same date in the next year ONLY if the university states the deadline is fixed;
  otherwise pick the next published date.
- "band" is a whole or half point between 4 and 9.
- "id" is exactly "${id}" and "level" is exactly "${level}".
- "checked" is today's date, ${today()}, on every source.
- "website" is the university's own English-language page for international applicants.
- Never invent a figure to fill a field. If after reading the official pages a number is
  genuinely not published, answer with {"unavailable": "<field>: <what you looked at>"} instead
  of the record — an honest gap is a usable result, a plausible invention is not.`;
}

function recordId(target, level) {
  return `${target.id}-${LEVELS[level].suffix}`;
}

function outFile(id) {
  return path.join(OUT_DIR, `${id}.json`);
}

function alreadyGood(target, level) {
  const file = outFile(recordId(target, level));
  if (!fs.existsSync(file)) return false;
  try {
    validateRecord(readJson(file), { domain: target.domain });
    return true;
  } catch {
    return false;
  }
}

const stats = { written: 0, skipped: 0, failed: 0, unavailable: 0 };

console.log(
  `universities: ${queue.length} target(s), model ${researchModel()}${args.dryRun ? " (dry run)" : ""}`,
);

for (const [i, job] of queue.entries()) {
  const { target, level } = job;
  const id = recordId(target, level);
  const label = `${i + 1}/${queue.length} ${id}`;

  if (!args.force && alreadyGood(target, level)) {
    stats.skipped += 1;
    console.log(`· ${label} — already researched`);
    continue;
  }

  if (args.dryRun) {
    console.log(
      `· ${label} — would research ${LEVELS[level].label} at ${target.name} (${target.domain})`,
    );
    continue;
  }

  const started = Date.now();
  try {
    const record = runResearchJson(promptFor(target, level), {
      timeoutMs: TIMEOUT_MS,
      attempts: 3,
      validate: (value) => {
        if (value && typeof value === "object" && typeof value.unavailable === "string") {
          const gap = new Error(value.unavailable);
          gap.name = "Unavailable";
          throw gap;
        }
        /* "livingUsd" is the record key, "living" the source-field label;
           models copy the former into the latter often enough to be worth
           folding rather than spending a retry on. */
        if (value && Array.isArray(value.sources)) {
          for (const src of value.sources) {
            if (src && Array.isArray(src.fields)) {
              src.fields = src.fields.map((f) => (f === "livingUsd" ? "living" : f));
            }
          }
        }
        const parsed = validateRecord(value, { domain: target.domain });
        /* The model is told the id and the level twice and still sometimes
           answers with the other one; a mislevelled record would overwrite the
           file for the level it claims. */
        if (parsed.id !== id) throw new Error(`id must be "${id}", not "${parsed.id}"`);
        if (parsed.level !== level) throw new Error(`level must be "${level}"`);
        return parsed;
      },
    });
    if (target.packageSlug && !record.packageSlug) record.packageSlug = target.packageSlug;
    record.updated = record.updated || today();
    writeJson(outFile(id), record);
    stats.written += 1;
    console.log(
      `✓ ${label} — IELTS ${record.band}, ${record.tuition.local}, ${record.deadline}` +
        ` (${record.sources.length} sources, ${Math.round((Date.now() - started) / 1000)}s)`,
    );
  } catch (err) {
    const message = String(err.message || err);
    if (err.name === "Unavailable") {
      stats.unavailable += 1;
      console.warn(`· ${label} — not published: ${message}`);
    } else {
      stats.failed += 1;
      console.warn(`✗ ${label} — ${message}`);
    }
  }
}

console.log(
  `\ndone: ${stats.written} written, ${stats.skipped} skipped, ${stats.failed} failed,` +
    ` ${stats.unavailable} unpublished`,
);
if (stats.written > 0) console.log("next: npm run uni:index");
