// Lift each lesson's citations out of its dossier into the JSON the provenance
// modal renders.
//
// Same job as `scripts/courses/gen-sources.mjs` and the same trap: a model asked
// to "list the sources" paraphrases titles, and a paraphrased title is a
// fabricated reference. So the model's only real freedom here is `role` (why
// this source is in this lesson, in Uzbek) — every title and URL it returns is
// checked back against the dossier text, and anything that is not there is
// dropped rather than trusted.
//
// Usage:
//   node scripts/admission/gen-sources.mjs <package> [--only=a,b] [--force] [--dry-run]
//
// **Run one instance at a time — there is no --shard here on purpose.** Unlike
// dossiers and lesson bodies, every lesson's citations land in ONE file. Two
// concurrent runs each read the file at startup and each write back only their
// own slice, so the second to finish silently discards the first's work. The
// whole package takes about five minutes sequentially.
import fs from "node:fs";
import path from "node:path";
import { runCoursesCli, coursesCliName } from "../courses/cli.mjs";
import { loadPlan, briefDirFor, dossierFor, parseArgs, root } from "./plan.mjs";

const TIMEOUT_MS = Number(process.env.ADMISSION_SOURCES_TIMEOUT_MS) || 300_000;

const { packageSlug, only, force, dryRun } = parseArgs(process.argv.slice(2));
const plan = loadPlan(packageSlug);
const briefDir = briefDirFor(plan);
const outFile = path.join(root, "src/data/admission/sources", `${plan.package}.json`);

const existing = fs.existsSync(outFile)
  ? JSON.parse(fs.readFileSync(outFile, "utf8"))
  : { package: plan.package, lessons: {} };

function extractJson(raw) {
  let out = raw.trim();
  const fence = out.match(/```(?:json)?\s*\n([\s\S]*?)\n```/);
  if (fence) out = fence[1].trim();
  const start = out.indexOf("[");
  const end = out.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(out.slice(start, end + 1));
  } catch {
    return null;
  }
}

const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/** Longest run of words from `title` that appears verbatim in the dossier. */
function titleIsInDossier(title, haystack) {
  const t = norm(title);
  if (!t) return false;
  if (haystack.includes(t)) return true;
  // Titles get trimmed and re-punctuated in the round trip. Accept a title whose
  // first six words survive intact; that is specific enough not to match by
  // accident, and forgiving enough to keep a real citation.
  const words = t.split(" ");
  if (words.length < 4) return false;
  return haystack.includes(words.slice(0, 6).join(" "));
}

function urlIsInDossier(url, haystack) {
  if (!url) return true;
  const bare = String(url).replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
  // Match on host + first path segment: a dossier cites the landing page and the
  // model often returns the deep link it navigated to from there.
  const [host, ...segs] = bare.split("/");
  if (!haystack.includes(host)) return false;
  return segs.length === 0 || haystack.includes(`${host}/${segs[0]}`);
}

function promptFor(lesson, dossier) {
  return `Below is a research dossier. Its final section is a numbered source list.

Return those sources as a JSON array, one object per source, and NOTHING else — no fence, no
preamble, no commentary.

Each object:
{
  "authors": "the publishing organisation, or the researchers for a study, EXACTLY as the dossier writes it",
  "year": 2025 or null,
  "title": "the title of the page or publication, COPIED CHARACTER FOR CHARACTER from the dossier",
  "venue": "the register, portal, journal or series it sits in, or an empty string",
  "url": "the URL exactly as the dossier gives it, or an empty string",
  "role": "one short Uzbek phrase saying what this source gives THIS lesson"
}

RULES
- Copy "title" and "url" verbatim from the dossier. Do not tidy, translate, expand,
  abbreviate or reconstruct them. A title you rewrite is a fabricated reference and will be
  thrown away.
- If the dossier cites something with no title, leave "title" empty rather than inventing one.
- "role" is the ONLY field you write yourself. Uzbek, at most eight words, no full stop.
  Example: "reyting metodikasi va indikator og’irliklari".
- Include every source in the dossier's source list. Put PRIMARY sources first.
- Output the JSON array only.

THE LESSON: ${lesson.title}

THE DOSSIER:
${dossier}`;
}

const lessons = plan.lessons.filter((l) => !only || only.has(l.slug));
console.log(`Lifting sources for ${lessons.length} lesson(s) via ${coursesCliName()}…`);

let changed = 0;
for (const [i, lesson] of lessons.entries()) {
  const label = `[${i + 1}/${lessons.length}] ${lesson.slug}`;
  if (!force && existing.lessons[lesson.slug]?.length) {
    continue;
  }
  const dossier = dossierFor(briefDir, lesson.slug);
  if (!dossier) {
    console.error(`${label} — no dossier`);
    continue;
  }
  const haystack = norm(dossier);

  let list;
  try {
    list = extractJson(runCoursesCli(promptFor(lesson, dossier), { timeoutMs: TIMEOUT_MS }));
  } catch (err) {
    console.error(`${label} — FAILED: ${err.code || err.message}`);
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
    // A title absent from the dossier was invented in the round trip; the same
    // for a URL. Drop the field rather than the source — an organisation and a
    // year is still a checkable reference.
    const okTitle = !title || titleIsInDossier(title, haystack);
    const okUrl = urlIsInDossier(url, haystack);
    if (!okTitle && !okUrl && !authors) {
      dropped++;
      continue;
    }
    kept.push({
      authors,
      year: Number.isInteger(s?.year) ? s.year : null,
      title: okTitle ? title : "",
      venue: String(s?.venue || "").trim(),
      role: String(s?.role || "").trim(),
      ...(okUrl && url ? { url } : {}),
    });
    if (!okTitle || (url && !okUrl)) dropped++;
  }

  if (!kept.length) {
    console.error(`${label} — nothing survived verification`);
    continue;
  }
  existing.lessons[lesson.slug] = kept;
  changed++;
  console.log(`${label} — ${kept.length} sources${dropped ? ` (${dropped} field(s) dropped)` : ""}`);
}

if (!changed) {
  console.log("no changes");
} else if (dryRun) {
  console.log(`dry run — ${changed} lesson(s) would change`);
} else {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  // Written in plan order so the file diffs cleanly when one lesson is redone.
  const ordered = {};
  for (const l of plan.lessons) {
    if (existing.lessons[l.slug]) ordered[l.slug] = existing.lessons[l.slug];
  }
  fs.writeFileSync(
    outFile,
    `${JSON.stringify({ package: plan.package, lessons: ordered }, null, 2)}\n`,
  );
  console.log(`wrote ${path.relative(root, outFile)} — ${changed} lesson(s) updated`);
}
