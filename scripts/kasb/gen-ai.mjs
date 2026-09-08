// Append the automation-exposure section to dossiers researched before it
// existed, via agy (or another CLI) with web search.
//
// This is a backfill, and it exists instead of the obvious alternative — adding
// section (14) to the dossier prompt and re-running `kasb:dossiers --force`
// over the catalogue. That would have been one fewer script and the wrong
// trade twice over:
//
//   **It regenerates figures that are already shipped.** A re-run rewrites all
//   fourteen sections, so tuition, salaries and language scores come back from
//   a fresh browse and land slightly different — a fee updated for the new
//   intake year, a register that moved. Every answer written from the old
//   numbers then fails `kasb:validate`, which compares an answer's digits
//   against its dossier, and a backfill of one new question turns into
//   re-writing several hundred answers that were correct.
//
//   **It costs about three times as much.** A full dossier is a dozen
//   registers and two minutes of CLI time; one focused question grounded in a
//   dossier that already names the occupation and its ISCO code is a fraction
//   of that.
//
// So this reads the dossier, lifts the ISCO code out of section (1), asks only
// the exposure question, and appends the answer. A dossier that already has a
// section (14) — because it was researched after the prompt changed — is
// skipped, which is what makes the two paths converge on the same file.
//
// Usage:
//   node scripts/kasb/gen-ai.mjs <field> [--only=a,b] [--force] [--shard=i/n] [--fallback]
//
// `--force` rewrites an existing section (14) rather than skipping it.
import fs from "node:fs";
import path from "node:path";

import { cliName, createBreaker, runCliWithFallback } from "./cli.mjs";
import { applyShard, briefDir, dossierSections, loadField, parseArgs } from "./plan.mjs";

// One question against a handful of indices, not a dozen registers.
const TIMEOUT_MS = Number(process.env.KASB_AI_TIMEOUT_MS) || 600_000;

// Short because it is one section, not a dossier. Still enough that a refusal
// or a truncated turn is caught rather than appended.
const MIN_CHARS = Number(process.env.KASB_MIN_AI_CHARS) || 400;

const HEADING = "### (14) AUTOMATION EXPOSURE";

const { field, only, force, shard, fallback } = parseArgs(process.argv.slice(2));
if (!field) {
  console.error("usage: node scripts/kasb/gen-ai.mjs <field> [--only=…] [--force]");
  process.exit(1);
}

const CHECKED = new Date().toLocaleString("en-GB", { month: "long", year: "numeric" });

/**
 * The part of a dossier worth sending back.
 *
 * The whole file is thirty kilobytes and most of it — tuition tables, visa
 * thresholds, job boards — has nothing to do with automation. Sections (1) and
 * (2) do: (1) carries the ISCO-08 code every exposure index is keyed to, and
 * (2) is the task list the answer has to be about. Sending those two rather
 * than the file keeps the turn cheap and, more usefully, stops the model
 * drifting into the salary section and answering a different question.
 */
function groundingFrom(dossier) {
  const sections = dossierSections(dossier);
  return [1, 2].map((n) => sections.get(n)).filter(Boolean).join("\n\n");
}

function promptFor(map, job, grounding) {
  return `Below are the first two sections of a research dossier about one job — what the job is
called (with its ISCO-08 classification code) and what the work actually consists of.

Research and write ONE further section for that dossier: how exposed this occupation is to AI and
automation. Browse the web. Output the section and nothing else, starting with the heading.

THE JOB: ${job.name} (${map.field.title})

${grounding}

Write exactly this, as a markdown heading followed by prose:

${HEADING}

The occupation-level exposure figures, from the published indices and NOT from your own judgement.
The major indices are keyed to the ISCO-08 unit group named above, so this is a lookup: the
ILO/NASK generative-AI occupational exposure index, the OECD's automation-risk estimates, the World
Economic Forum Future of Jobs employer survey, and the destination's own labour ministry or
statistics office where it publishes one. For each figure give the score or band, what scale it
sits on, its reference year, and the body that published it.

Then say which of the specific tasks listed above those indices treat as exposed and which they do
not. That is the part a reader can act on: a job is rarely replaced whole, and the useful sentence
is which half of the day changes. Where an index measures TASK exposure rather than JOB
elimination, say so explicitly — the two are routinely reported as the same number and they are
not.

RULES
- If no occupation-level figure exists for this ISCO group, write "no occupation-level exposure
  index found for ISCO <code>" and stop there, where <code> is the actual unit-group code from
  section (1) above — write the digits, never a placeholder, and if section (1) names two codes
  write both. Do NOT substitute a neighbouring occupation's score, and do NOT reason your way to
  a verdict from the task list. An unsourced automation claim is the single most repeatable wrong
  thing this page can print.
- Every number gets its source organisation and reference year inline: "(ILO, 2025)". Write
  "(checked ${CHECKED})" ONCE, on its own line at the end of the section — it dates the browse,
  not each sentence, and repeating it after every clause makes the section unreadable for the
  writer who has to work from it.
- Give the URL of each index or report you used, written literally and in full:
  https://example.org/page. Never spell its punctuation out in words, and never wrap it in markdown.
- No agencies, consultancies or vendor blogs. Statistical offices, the ILO, the OECD, the WEF,
  labour ministries and peer-reviewed work only. A vendor selling AI tools is not a source on
  whether AI replaces this job.
- Write in English. 200 to 400 words. No preamble, no sign-off, no code fences.`;
}

const map = loadField(field);
const dir = briefDir(field);
if (!fs.existsSync(dir)) {
  console.error(`no dossiers for kasb/${field} — run kasb:dossiers first`);
  process.exit(1);
}

const jobs = applyShard(
  map.jobs.filter((j) => !only || only.has(j.id)),
  shard,
);
console.log(`Backfilling exposure for ${jobs.length} job(s) in kasb/${field} via ${cliName()}…`);

let written = 0;
let skipped = 0;
let missing = 0;
let cappedOut = false;
const breaker = createBreaker();
for (const [i, job] of jobs.entries()) {
  const file = path.join(dir, `${job.id}.md`);
  const label = `[${i + 1}/${jobs.length}] ${job.id}`;
  if (!fs.existsSync(file)) {
    console.error(`${label} — no dossier; run kasb:dossiers first`);
    missing++;
    continue;
  }
  const dossier = fs.readFileSync(file, "utf8");
  if (dossier.includes(HEADING) && !force) {
    skipped++;
    continue;
  }
  const grounding = groundingFrom(dossier);
  if (!grounding) {
    // Section (1) is where the ISCO code lives, and without it the answer is
    // the guess this section exists to avoid. Better to leave the job alone.
    console.error(`${label} — dossier has no section (1)/(2) to ground on, skipped`);
    missing++;
    continue;
  }

  const started = Date.now();
  try {
    const { text, cli } = runCliWithFallback(promptFor(map, job, grounding), {
      timeoutMs: TIMEOUT_MS,
      fallback,
    });
    let body = String(text).trim().replace(/^```(?:markdown|md)?\s*\n/i, "").replace(/\n```\s*$/i, "");
    // "No index covers this occupation" is the honest answer for a job the
    // classifications never got a unit group of its own, and the prompt asks
    // for it in exactly those words — so it arrives at about a hundred
    // characters and the floor, which exists to catch a CLI returning an error
    // page, throws away the one answer it should keep. The floor is for
    // failures, not for short truths.
    const isNullResult = /no occupation-level exposure index found/i.test(body);
    if (body.length < MIN_CHARS && !isNullResult) {
      console.error(`${label} — too short (${body.length} chars, floor ${MIN_CHARS}), not written`);
      continue;
    }
    // The model is told to lead with the heading and usually does; adding a
    // second one when it did is worse than adding one when it did not.
    if (!body.startsWith("###")) body = `${HEADING}\n${body}`;

    const base = force
      ? dossier.split(HEADING)[0].trimEnd()
      : dossier.trimEnd();
    fs.writeFileSync(file, `${base}\n\n${body}\n`);
    written++;
    breaker.ok();
    const secs = Math.round((Date.now() - started) / 1000);
    console.log(`${label} — ${body.split(/\s+/).length} words in ${secs}s via ${cli}`);
  } catch (err) {
    console.error(`${label} — FAILED: ${err.message}`);
    if (breaker.fail(err)) {
      console.error(
        `\nstopping: ${breaker.reason}, not this job.\n` +
          `Everything already appended is kept — re-run the same command to pick up\n` +
          `where it stopped.`,
      );
      cappedOut = true;
      break;
    }
  }
}
console.log(
  `sections appended: ${written} · skipped (already present): ${skipped}` +
    (missing ? ` · no dossier: ${missing}` : ""),
);
if (cappedOut) process.exit(2);
