// Research ONE evidence dossier per job on a career map, via agy (or
// cursor-agent) with web search.
//
// The sibling of `scripts/admission/gen-dossiers.mjs`, and the difference in
// subject changes the whole output contract. An admission dossier is built
// around *where the number lives* — the register, the portal, the field name on
// the page. A career dossier is built around **the route**: what the job is
// called in the language that hires for it, which qualification opens it, where
// that qualification is taught, what the destination asks of an applicant's
// language, and where the vacancies are actually posted.
//
// That is the shape because of who reads the result. Not a careers counsellor
// — an Uzbek seventeen-year-old with an IELTS book open, deciding which country
// to spend four years and their family's savings in. Every one of the twenty-
// three destinations here is one Imora already sells an admission package for,
// so a claim about a country in this dossier lands next to a page that will be
// checked against it.
//
// Usage:
//   node scripts/kasb/gen-dossiers.mjs <field> [--only=a,b] [--force] [--shard=i/n] [--fallback]
//
// Resumable: a dossier that already exists (>2KB) is skipped unless --force.
import fs from "node:fs";
import path from "node:path";

import { cliName, createBreaker, runCliWithFallback } from "./cli.mjs";
import { DESTINATIONS, applyShard, briefDir, loadField, parseArgs } from "./plan.mjs";

// Research is slow: a dozen university pages, a ministry register and two job
// boards before it drafts, and several are slow government sites.
const TIMEOUT_MS = Number(process.env.KASB_DOSSIER_TIMEOUT_MS) || 900_000;

// The floor a dossier must clear to be written. It exists because a CLI that
// errors, refuses or is cut off returns a page of nothing that reads as a
// dossier to every later step, and 2500 is comfortably under the 8KB a real
// research turn produces.
//
// It is overridable because some plates are not jobs. A career map has a few
// study stages on it — Magistr talabasi, PhD talabasi, postdoc — and for those
// half this template has no answer: there is no employer-advertised title, no
// ISCO code, no salary survey and no job board, because the thing is an
// admission and a stipend rather than a vacancy. The model correctly writes the
// parts that apply and stops at ~1500 chars, and the floor then throws away a
// good short answer. Lower it for those runs rather than padding the prompt:
//
//   KASB_MIN_DOSSIER_CHARS=1200 npm run kasb:dossiers -- tadqiqot --only=tadqiqot-phd
const MIN_CHARS = Number(process.env.KASB_MIN_DOSSIER_CHARS) || 2500;

const { field, only, force, shard, fallback } = parseArgs(process.argv.slice(2));
if (!field) {
  console.error("usage: node scripts/kasb/gen-dossiers.mjs <field> [--only=…] [--force]");
  process.exit(1);
}

const CHECKED = new Date().toLocaleString("en-GB", { month: "long", year: "numeric" });

function clean(raw) {
  let out = String(raw).trim();
  out = out.replace(/^```(?:markdown|md)?\s*\n/i, "").replace(/\n```\s*$/i, "");
  out = out.replace(/^```.*$/gm, "");
  return `${out.trim()}\n`;
}

function promptFor(map, job) {
  return `You are a research assistant compiling an evidence dossier about ONE job, for a career map
read by Uzbek 16-to-19-year-olds who are choosing where in the world to study and work.

Browse the web and verify everything against PRIMARY sources: the employer's or university's own
page, the national statistics office, the professional register or licensing body, the ministry,
the official salary survey, the job board itself. A blog, a study-abroad agency, a listicle, a
"top 10 careers" page and an AI summary are all worthless here — use them only to find the primary
source, then cite the primary one.

This is NOT a lesson and NOT prose for a reader. It is research notes a writer will work from
afterwards. Completeness, checkability and honest gaps beat style.

THE JOB
- name, as the map calls it (Uzbek): ${job.name}
- id: ${job.id}
- field: ${map.field.title}
- where it sits: ${job.band === 605 ? "entry level, 0-1 years" : job.band === 435 ? "2-4 years in" : job.band === 265 ? "5+ years in" : "8+ years, senior"}
- the map says a degree is ${job.degree ? "usually required" : "usually NOT required"}
- the map classes it as: ${job.kind === "remote" ? "remote — can be done from Uzbekistan for a foreign employer" : job.kind === "local" ? "done in the destination country itself" : "requires moving to another country"}
- employers the map already names: ${job.firms.join(", ")}

WHAT THE MAP CURRENTLY CLAIMS, IN UZBEK — treat every line as a claim to CHECK, not a brief to
support. If one is wrong, out of date, or true only in some countries, say so explicitly in
section (10); a corrected claim is more valuable than a confirmed one.
- the day: ${job.authored.day}
- what you need: ${job.authored.need}
- where you can work: ${job.authored.fromUz}
- English: ${job.authored.englishNote}
- time to first paycheck: ${job.authored.time}

THE DESTINATIONS THIS PRODUCT COVERS. Every one has an Imora admission package, so anything you
say about one of them will be read next to that country's own page:
${DESTINATIONS}

Use exactly these sections, in this order, as markdown headings:

### (1) WHAT THIS JOB IS CALLED
The exact English job title(s) an employer advertises it under, and the title in the main
destination languages where it differs materially. The occupation's code in a standard
classification (ISCO-08, O*NET/SOC, or the destination's own skilled-occupation list) where one
exists — these codes are what visa and salary rules are actually written against. Say what the
job is commonly confused with.

### (2) WHAT THE DAY ACTUALLY CONTAINS
Concrete tasks, tools and hours, from job descriptions and occupational profiles rather than
from imagination. Name the software, instruments or systems by name. Say what share of the day
is the thing a teenager imagines the job is, and what share is the rest. Shift work, on-call and
night work belong here.

### (3) THE QUALIFICATION THAT OPENS IT
What you must hold, precisely: the degree by its real name and level, the diploma, the
apprenticeship, the certificate, or nothing at all. Where a certificate genuinely substitutes for
a degree, name the certificate and the body that issues it and say who accepts it. Distinguish
what is legally required from what is merely typical.

### (4) WHERE IT IS TAUGHT — UZBEKISTAN
Named institutions in Uzbekistan that teach this, with the programme's actual name, its length,
and its cost (kontrakt) with the academic year attached. If nothing in Uzbekistan teaches it, say
that plainly — it is a finding, not a gap. Include Uzbek branches of foreign universities where
relevant.

### (5) WHERE IT IS TAUGHT — THE DESTINATIONS
For the destinations where this route is realistic, name specific universities or colleges and
the actual programme title, its length, its language of instruction, and its annual tuition for a
non-EU/international student, with the intake year. Do NOT cover all twenty-three; cover the four
to eight where this job is genuinely worth going for, and say briefly why the others are not.

### (6) THE LANGUAGE GATE
What each realistic destination asks for, exam by exam and with the score. Be exact about which
exam: several of these countries are not gated on IELTS at all (Austria on German, Japan on JLPT,
China on HSK, the United States commonly on TOEFL), and a reader on an IELTS platform assuming
otherwise loses a year. Give both the university's entry requirement AND, separately, what the
job itself needs day to day — they are frequently different, and the gap is the useful part.

### (7) LICENCE, REGISTRATION AND RECOGNITION
Whether the job is legally gated on a licence or a register entry, naming the body. Whether an
Uzbek degree in this subject is recognised in each destination, by which authority, and what the
recognition procedure costs and takes. Where a foreign qualification must be re-examined
locally, say so — this is the single most expensive surprise in licensed professions.

### (8) THE MONEY
Salary for this job, by destination, from official or survey sources — the statistics office,
the sector's own pay survey, the published pay scale, the visa salary threshold. Give the figure,
what it measures (gross/net, monthly/annual, median/mean/entry), the reference year and the
source. Include Uzbekistan's own local salary for the same job where any source exists. If a
destination has no usable source, say so rather than estimating.

### (9) WHERE THE VACANCIES ARE
The actual named places these jobs are posted, per route: the job board, the register, the
ministry portal, the hospital group's own careers site, the professional body's list, the
freelance platform. URLs. Say which are open to an applicant applying from Uzbekistan and which
require a local right to work first.

### (10) UZBEKISTAN CONTEXT
Everything specific to doing this FROM Uzbekistan: whether the job exists in the local market and
who employs for it, what it pays here, whether the remote route is real for this occupation and
what a foreign employer actually requires, apostille and document recognition through the Uzbek
authority that issues it, any bilateral agreement or labour quota naming Uzbekistan, and how many
Uzbeks are known to work in this occupation abroad, with the year. Where a claim cannot be
confirmed, write "no verifiable Uzbekistan-specific data found" rather than generalising from
another country's procedure.

### (11) NUMBERS AT A GLANCE
A bullet for EVERY number used anywhere above: the number, exactly what it measures, its
reference year, its source organisation, and "(checked ${CHECKED})".

### (12) UNVERIFIED — DO NOT CLAIM
Everything you could not confirm, marked UNVERIFIED, plus any widely repeated claim about this
job that turns out to be folklore, out of date, or recruitment marketing. Include here any of
the map's current Uzbek claims (quoted above) that you found to be wrong, with the correction.

### (13) SOURCES
A numbered list. For each: organisation, title of the page or publication, year, URL. Mark each
PRIMARY or SECONDARY. Aim for at least ten, and at least seven PRIMARY.

### (14) AUTOMATION EXPOSURE
How exposed this occupation is to AI and automation, from the published occupation-level
indices and NOT from your own judgement. Use the ISCO-08 unit group you established in section
(1) — the major indices are keyed to exactly that code, so this is a lookup, not an opinion:
the ILO/NASK generative-AI occupational exposure index, the OECD's automation-risk estimates,
the World Economic Forum Future of Jobs employer survey, and the destination's own labour
ministry or statistics office where it publishes one. Give the score or band, what scale it is
on, the reference year and the publishing body.

Then say which of the specific tasks you listed in section (2) those indices treat as exposed
and which they do not, because that is the part a reader can act on: a job is rarely replaced
whole, and the useful sentence is which half of the day changes. Where an index measures
*task* exposure rather than *job* elimination, say so explicitly — they are routinely reported
as if they were the same number and they are not.

If no occupation-level figure exists for this ISCO group, write "no occupation-level exposure
index found for ISCO ####" and stop. Do NOT substitute a figure for a neighbouring occupation,
and do NOT reason your way to a verdict from the task list — an unsourced automation claim is
the one thing on this page a reader will repeat to their parents as fact.

HARD RULES
- Every number, salary, fee, score and count appearing ANYWHERE must also appear in section 11
  with its source and reference year. That includes the exposure score in section 14: it is the
  number on this page most likely to be quoted back with no source attached. A number you cannot source is deleted entirely — never
  smuggled into a prose section, where the writer will read it as fact.
- Never invent a number, an institution, a programme name, a URL, a licence body or a job board.
  If you cannot verify it, it goes in section 12. An honest gap is worth more than a plausible
  figure.
- Do not name or recommend any agency, consultancy, bootcamp reseller or private placement
  service. Universities, registers, official portals and the employers themselves only.
- No LaTeX, no dollar-sign maths, no code fences, no ASCII diagrams. Currency as "USD 4,200",
  "EUR 3,000", "UZS 8,000,000" — never a bare symbol.
- Write every number in digits: "120 credits", not "one hundred twenty credits"; "65%", not
  "sixty five percent"; "2025/26", not "twenty twenty five to twenty twenty six". The writing
  step copies figures out of this file and the checker then matches them back against it
  character by character, so a figure spelled out here is a figure the check cannot find — and
  the answer that quoted it correctly gets reported as an invention.
- Write every URL literally and in full: https://example.gov/page. Never spell its punctuation
  out in words ("https colon slash slash example.gov slash page"), never wrap it in markdown or
  angle brackets, and never abbreviate it to a domain when you have the deep link. The citation
  step matches these URLs back against this file character by character, and a spelled-out one
  matches nothing — the source is then dropped as invented.
- Write in English. Keep institution, programme and register names in their own spelling.
- 1300 to 2200 words. Output the dossier only — no preamble, no sign-off, no commentary.`;
}

const map = loadField(field);
const dir = briefDir(field);
fs.mkdirSync(dir, { recursive: true });

const jobs = applyShard(
  map.jobs.filter((j) => !only || only.has(j.id)),
  shard,
);
console.log(
  `Researching ${jobs.length} dossier(s) for kasb/${field} via ${cliName()}${fallback ? " (+fallback)" : ""}…`,
);

let written = 0;
let skipped = 0;
let cappedOut = false;
const breaker = createBreaker();
for (const [i, job] of jobs.entries()) {
  const file = path.join(dir, `${job.id}.md`);
  if (!force && fs.existsSync(file) && fs.statSync(file).size > 2000) {
    skipped++;
    continue;
  }
  const label = `[${i + 1}/${jobs.length}] ${job.id}`;
  const started = Date.now();
  try {
    const { text, cli } = runCliWithFallback(promptFor(map, job), {
      timeoutMs: TIMEOUT_MS,
      fallback,
    });
    const body = clean(text);
    if (body.length < MIN_CHARS) {
      console.error(
        `${label} — too short (${body.length} chars, floor ${MIN_CHARS}), not written`,
      );
      continue;
    }
    fs.writeFileSync(file, body);
    written++;
    breaker.ok();
    const secs = Math.round((Date.now() - started) / 1000);
    console.log(`${label} — ${body.split(/\s+/).length} words in ${secs}s via ${cli}`);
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
console.log(`dossiers written: ${written} · skipped (already present): ${skipped}`);
// Non-zero so `run-field.mjs` stops here: writing answers from a field whose
// research was cut off half-way is the one thing the four-step order exists to
// prevent.
if (cappedOut) process.exit(2);
