// Lift each job's citations out of its dossier into the JSON the provenance
// modal renders, and the sourced-plate layer on the map reads.
//
// Same job as `scripts/admission/gen-sources.mjs` and the same trap: a model
// asked to "list the sources" paraphrases titles, and a paraphrased title is a
// fabricated reference. So the model's only real freedom here is `role` (why
// this source is in this job's page, in Uzbek) — every title and URL it returns
// is checked back against the dossier text, and anything not there is dropped
// rather than trusted.
//
// This is also what eventually flips `PAY_SOURCED` in `layout.ts`: a salary on
// this map stays labelled a sample until the figure behind it has a citation
// here.
//
// Usage:
//   node scripts/kasb/gen-sources.mjs <field> [--only=a,b] [--force] [--dry-run]
//
// One instance at a time per field — every job's citations land in ONE file.
import { cliName, createBreaker, runCliWithFallback } from "./cli.mjs";
import {
  dossierFor,
  extractJson,
  loadField,
  parseArgs,
  readJson,
  sourcesFile,
  writeJson,
} from "./plan.mjs";

const TIMEOUT_MS = Number(process.env.KASB_SOURCES_TIMEOUT_MS) || 300_000;

const { field, only, force, dryRun, fallback } = parseArgs(process.argv.slice(2));
if (!field) {
  console.error("usage: node scripts/kasb/gen-sources.mjs <field> [--only=…] [--force]");
  process.exit(1);
}

const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/** A title the dossier does not contain was invented in the round trip. */
function titleIsInDossier(title, haystack) {
  const t = norm(title);
  if (!t) return false;
  if (haystack.includes(t)) return true;
  // Titles get trimmed and re-punctuated on the way back. Accept one whose
  // first six words survive intact — specific enough not to match by accident,
  // forgiving enough to keep a real citation.
  const words = t.split(" ");
  if (words.length < 4) return false;
  return haystack.includes(words.slice(0, 6).join(" "));
}

function urlIsInDossier(url, haystack) {
  if (!url) return true;
  const bare = String(url).replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
  // Host plus first path segment: the dossier often cites a landing page while
  // the model returns the deep link it navigated to from there.
  const [host, ...segs] = bare.split("/");
  if (!haystack.includes(host)) return false;
  return segs.length === 0 || haystack.includes(`${host}/${segs[0]}`);
}

function promptFor(job, dossier) {
  return `Below is a research dossier about one job. Its final section is a numbered source list.

Return those sources as a JSON array, one object per source, and NOTHING else — no fence, no
preamble, no commentary.

Each object:
{
  "authors": "the publishing organisation, or the researchers for a study, EXACTLY as the dossier writes it",
  "year": 2025 or null,
  "title": "the title of the page or publication, COPIED CHARACTER FOR CHARACTER from the dossier",
  "venue": "the register, portal, journal or series it sits in, or an empty string",
  "url": "the URL exactly as the dossier gives it, or an empty string",
  "role": "one short Uzbek phrase saying what this source gives THIS job's page"
}

RULES
- Copy "title" and "url" verbatim from the dossier. Do not tidy, translate, expand, abbreviate or
  reconstruct them. A title you rewrite is a fabricated reference and will be thrown away.
- If the dossier cites something with no title, leave "title" empty rather than inventing one.
- "role" is the ONLY field you write yourself. Uzbek, at most eight words, no full stop.
  Examples: "maosh statistikasi", "dastur va kontrakt narxi", "litsenziya reyestri".
- Include every source in the dossier's source list. Put PRIMARY sources first.
- Output the JSON array only.

THE JOB: ${job.name}

THE DOSSIER:
${dossier}`;
}

const map = loadField(field);
const out = readJson(sourcesFile(field), { field, jobs: {} });
const jobs = map.jobs.filter((j) => !only || only.has(j.id));

console.log(`Lifting sources for ${jobs.length} job(s) in kasb/${field} via ${cliName()}…`);

let changed = 0;
let cappedOut = false;
const breaker = createBreaker();
for (const [i, job] of jobs.entries()) {
  const label = `[${i + 1}/${jobs.length}] ${job.id}`;
  if (!force && out.jobs[job.id]?.length) continue;

  const dossier = dossierFor(field, job.id);
  if (!dossier) {
    console.error(`${label} — no dossier`);
    continue;
  }
  const haystack = norm(dossier);

  let list;
  try {
    const { text } = runCliWithFallback(promptFor(job, dossier), {
      timeoutMs: TIMEOUT_MS,
      fallback,
    });
    list = extractJson(text, "[", "]");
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
  if (!Array.isArray(list)) {
    console.error(`${label} — output did not parse as an array`);
    continue;
  }

  const kept = [];
  let dropped = 0;
  for (const s of list) {
    const title = String(s?.title || "").trim();
    const url = String(s?.url || "").trim();
    const authors = String(s?.authors || "").trim();
    if (!authors) {
      dropped++;
      continue;
    }
    // A title or URL absent from the dossier was invented on the way back.
    // Drop the field rather than the source — an organisation and a year is
    // still a checkable reference.
    const okTitle = !title || titleIsInDossier(title, haystack);
    const okUrl = urlIsInDossier(url, haystack);
    kept.push({
      authors,
      year: Number.isInteger(s?.year) ? s.year : null,
      title: okTitle ? title : "",
      venue: String(s?.venue || "").trim(),
      role: String(s?.role || "").trim(),
      jobId: job.id,
      ...(okUrl && url ? { url } : {}),
    });
    if (!okTitle || (url && !okUrl)) dropped++;
  }

  if (!kept.length) {
    console.error(`${label} — nothing survived verification`);
    continue;
  }
  out.jobs[job.id] = kept;
  changed++;
  breaker.ok();
  console.log(`${label} — ${kept.length} sources${dropped ? ` (${dropped} field(s) dropped)` : ""}`);
}

if (!changed) {
  console.log("no changes");
} else if (dryRun) {
  console.log(`dry run — ${changed} job(s) would change`);
} else {
  const ordered = {};
  for (const j of map.jobs) if (out.jobs[j.id]) ordered[j.id] = out.jobs[j.id];
  writeJson(sourcesFile(field), { field, jobs: ordered });
  console.log(`wrote src/data/kasb/sources/${field}.json — ${changed} job(s) updated`);
}

// After the write, never before: a cap must not cost the jobs that did
// succeed. Non-zero so `run-field.mjs` stops rather than citing half a field.
if (cappedOut) process.exit(2);
