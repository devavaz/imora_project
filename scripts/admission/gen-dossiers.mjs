// Research ONE evidence dossier per admission-package lesson, via the courses
// CLI (agy by default) with web search.
//
// Same idea as `scripts/courses/gen-dossiers.mjs`, different subject and so a
// different output contract. A course dossier is built around a landmark
// experiment and its replication record; an admission dossier is built around
// **where the number lives**: the official register, the statistical release,
// the portal page, and the field name on it. Every figure in this package rots
// within a year, so a dossier that carries a fee without the page it came from
// is worth less than no dossier at all — see briefs/foundation/_contract.md.
//
// Usage:
//   node scripts/admission/gen-dossiers.mjs <package> [--only=a,b] [--force] [--shard=i/n]
//
// Resumable: a dossier that already exists (>1KB) is skipped unless --force.
import fs from "node:fs";
import path from "node:path";
import { runCoursesCli, coursesCliName } from "../courses/cli.mjs";
import { stripMath, stripArrows } from "../courses/lesson-clean.mjs";
import { loadPlan, briefDirFor, parseArgs, applyShard, premiseOf, hookOf } from "./plan.mjs";

// Research is far slower than writing: the CLI browses a dozen official portals
// before it drafts, and several of them are slow government sites.
const TIMEOUT_MS = Number(process.env.ADMISSION_DOSSIER_TIMEOUT_MS) || 900_000;

const { packageSlug, only, force, shard } = parseArgs(process.argv.slice(2));
const plan = loadPlan(packageSlug);
const briefDir = briefDirFor(plan);
const contract = fs.readFileSync(path.join(briefDir, "_contract.md"), "utf8");

const CHECKED = new Date().toLocaleString("en-GB", { month: "long", year: "numeric" });

// The CLI answers in markdown and likes to wrap the whole file in a fence. LaTeX
// in a brief becomes LaTeX in a lesson, and currency spans like "$12,000" trip
// the same maths detector, so flatten single-letter maths only.
function cleanDossier(raw) {
  let out = raw.trim();
  out = out.replace(/^```(?:markdown|md)?\s*\n/i, "").replace(/\n```\s*$/i, "");
  out = out.replace(/^```.*$/gm, "");
  out = out.replace(/\$([A-Za-z])\$/g, "$1");
  return `${stripArrows(stripMath(out)).trim()}\n`;
}

function promptFor(lesson, index) {
  return `You are a research assistant compiling an evidence dossier for a lesson that will help an
Uzbek 18-year-old ${premiseOf(plan)}. Browse the web and verify
everything against PRIMARY sources: the university's or ministry's own page, the national
statistics agency, the immigration authority, the ranking body's own published methodology,
the peer-reviewed paper itself. A blog, a study-abroad agency, a listicle and an AI summary
are all worthless here — use them only to find the primary source, then cite the primary one.

The dossier is NOT a lesson and NOT prose for a reader. It is research notes a writer will
teach from afterwards. Completeness, checkability and honest gaps beat style.

Here is the contract for the package these notes serve, so you know the standard:

${contract}

WRITE THE DOSSIER FOR LESSON ${index + 1}:
- slug: ${lesson.slug}
- title (Uzbek): ${lesson.title}
- what it must cover: ${lesson.summary}
- assigned structural shape for the finished lesson: ${lesson.shape}
- subject area: ${lesson.domain}
- required content: ${lesson.must}${
    hookOf(lesson)
      ? `
- THE ANGLE THE LESSON WILL OPEN ON, which you must settle one way or the other:
  ${hookOf(lesson)}
  Treat this as a claim to be checked, not a brief to be supported. Find the primary source
  that confirms it and put the exact figure, wording and reference year in section 4 and
  section 9 so the writer can open on it. If it is false, out of date, or true only in some
  regions or some institutions, say exactly that in section 10 — a corrected angle is a more
  valuable finding than a confirmed one, and the writer is instructed to drop anything you
  cannot support.`
      : ""
  }

The destination countries this product covers, in case the lesson is comparative:
Italy, Switzerland, Germany, the United Kingdom, South Korea, Türkiye, the United States,
Canada, Australia, Austria, Poland, Hungary, China, Japan, the Netherlands, France, Spain,
Ireland, Czechia, Latvia, Lithuania, the United Arab Emirates, Malaysia.

Use exactly these sections, in this order, as markdown headings:

### (1) WHAT THIS CRITERION ACTUALLY IS
Define it precisely, in the words the official sources use. Give the exact English term(s) a
reader would type into a search box. Say what it is commonly confused with.

### (2) WHERE THE NUMBER LIVES
The single most valuable section. For each authoritative source: its exact name, the
organisation behind it, the URL, what it publishes, how often it is updated, and — concretely
— what the reader clicks or searches for and what the relevant field is CALLED on that page.
Prefer official registers, ministries, immigration authorities and national statistics
offices. If a country publishes nothing usable for this criterion, say so explicitly.

### (3) THE EVIDENCE
The real findings, studies or statistical releases behind this criterion. Researchers or
agency, year, what was measured, sample or population, and the actual numbers. Where this is
research rather than administrative data, label the design honestly (controlled experiment,
quasi-experiment, longitudinal survey, administrative census, self-selected survey) and say
how strong it is. Where a finding is disputed, name the dispute and who is on each side.

### (4) THE NUMBERS AS THEY STAND NOW
Current figures with their intake year or reference period attached to every one — fees,
thresholds, rates, counts, deadlines. Where a figure is a range across institutions, give the
range and say what drives the spread. Flag anything under active change.

### (5) THE TRAP
The specific, concrete way people who mean well get this criterion wrong. Not a vague warning
— the actual mechanism of the mistake, and what it costs them. If there is a well-documented
pattern of applicants being rejected, defrauded or losing money on this, describe it with a
source.

### (6) WHAT THE READER SHOULD DO
A procedure specific enough to start with no help: which page to open, what to record, what a
good answer looks like, what a warning sign looks like. Between 5 and 15 minutes of real work.

### (7) UZBEKISTAN CONTEXT
The section the writer leans on hardest, so make it the longest one you can support. Everything
specific to an applicant applying FROM Uzbekistan: how an Uzbek attestat, litsey or kollej
diploma and university transcript are evaluated, and by which body; apostille and legalisation
of Uzbek documents, naming the Uzbek authority that issues them and whether the destination
accepts apostille at all; which diplomatic mission, visa application centre or examination
centre serves applicants resident in Uzbekistan, where it is, and whether the country has one
at all or routes applicants through a third country; bilateral agreements, quotas or country
allocations naming Uzbekistan, with their published numbers; how many Uzbek students are
enrolled or were issued visas, with the year; documents an Uzbek family typically cannot
produce in the form requested (a bank history in a parent\u2019s name, a tax return, a school
transcript with GPA) and what the destination accepts instead; and whether a qualification
earned there is recognised on return to Uzbekistan, and by which Uzbek body.

Where a claim cannot be confirmed, write "no verifiable Uzbekistan-specific data found" for
that item rather than generalising from another country's procedure — a named gap is usable
and a borrowed rule is not.

### (8) THE MYTH IT KILLS
The belief an intelligent, under-informed applicant almost certainly holds about this, stated
without contempt, and the evidence that corrects it.

### (9) NUMBERS AT A GLANCE
A bullet for EVERY number used anywhere above: the number, exactly what it measures, its
reference year, its source organisation, and "(checked ${CHECKED})".

### (10) UNVERIFIED — DO NOT CLAIM
Everything you could not confirm from a source you trust, marked UNVERIFIED, plus any widely
repeated claim about this topic that turns out to be folklore, out of date, or agent
marketing. This section is as valuable as the rest: it stops the writer repeating a myth.

### (11) SOURCES
A numbered list. For each: organisation, title of the page or publication, year, and URL.
Mark each one PRIMARY or SECONDARY. Aim for at least eight, and at least six PRIMARY.

HARD RULES
- Every number, percentage, fee, rate and count appearing ANYWHERE in the dossier must also
  appear in section 9 with its source and reference year. A number you cannot source is
  deleted from the dossier entirely — never smuggled into a prose section, where the writer
  will read it as fact.
- Never invent a number, a fee, a date, a deadline, a URL, an institution or a quotation. If
  you cannot verify it, it belongs in section 10 marked UNVERIFIED. An honest gap is worth
  more than a plausible figure.
- Immigration and visa rules: only what the official immigration authority itself states, with
  the page cited. Say when a rule is under review or recently changed.
- Do not name or recommend any agency, consultancy or private service. Registers and official
  portals only.
- No LaTeX and no dollar-sign maths anywhere. No code fences and no ASCII diagrams. Currency
  written as "USD 12,000", "EUR 3,000", "GBP 9,535" — never with a bare symbol.
- Write in English (the writer translates later). Keep institution and register names in their
  own spelling.
- 1100 to 1800 words. Output the dossier only — no preamble, no sign-off, no commentary.`;
}

const lessons = applyShard(
  plan.lessons.filter((l) => !only || only.has(l.slug)),
  shard,
);
console.log(
  `Researching ${lessons.length} dossier(s) for admission/${packageSlug} via ${coursesCliName()}…`,
);

let written = 0;
let skipped = 0;
for (const [i, lesson] of lessons.entries()) {
  const index = plan.lessons.findIndex((l) => l.slug === lesson.slug);
  const file = path.join(briefDir, `${lesson.slug}.md`);
  if (!force && fs.existsSync(file) && fs.statSync(file).size > 1000) {
    skipped++;
    continue;
  }
  const label = `[${i + 1}/${lessons.length}] ${lesson.slug}`;
  const started = Date.now();
  try {
    const raw = runCoursesCli(promptFor(lesson, index), { timeoutMs: TIMEOUT_MS });
    const body = cleanDossier(raw);
    if (body.length < 2000) {
      console.error(`${label} — too short (${body.length} chars), not written`);
      continue;
    }
    fs.writeFileSync(file, body);
    written++;
    const secs = Math.round((Date.now() - started) / 1000);
    console.log(`${label} — ${body.split(/\s+/).length} words in ${secs}s`);
  } catch (err) {
    console.error(`${label} — FAILED: ${err.code || err.message}`);
  }
}
console.log(`dossiers written: ${written} · skipped (already present): ${skipped}`);
