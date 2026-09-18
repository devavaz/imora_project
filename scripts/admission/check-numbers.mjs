// Flag numbers a lesson states that its own dossier does not support.
//
// The failure this catches is not invention — a generated lesson rarely makes up
// an institution — it is **sharpening**: a fee range of EUR 156-2,600 written as
// EUR 150-2,500, a 34.7% rate written as 35%, a 2023/24 figure relabelled
// 2025/26. The prose reads identically either way, and a reader who goes to the
// register finds a different number and stops trusting the lesson.
//
// Checking whether a number appears ANYWHERE in the dossier is worthless: a
// 3,000-word dossier full of fees and years contains nearly every two- and
// four-digit number by accident. So the check is contextual — for each sentence
// that names a source the dossier knows, every number in that sentence must
// appear near that source's mention in the dossier.
//
// Usage: node scripts/admission/check-numbers.mjs [package] [--only=a,b] [--verbose]
import fs from "node:fs";
import path from "node:path";
import { loadPlan, briefDirFor, dossierFor, lessonsDirFor, parseArgs } from "./plan.mjs";
import { blockStrings } from "./lesson-check.mjs";

const argv = process.argv.slice(2);
const { packageSlug, only } = parseArgs(argv);
const verbose = argv.includes("--verbose");
const plan = loadPlan(packageSlug);
const briefDir = briefDirFor(plan);
const dir = lessonsDirFor(plan);

// How much dossier text counts as "near" a source mention. Wide enough to span a
// bullet and its sub-lines, narrow enough that two unrelated figures in the same
// section do not vouch for each other.
const WINDOW = 700;

/** Numbers worth checking. Years and small counts are excluded — see below. */
function numbersIn(sentence) {
  const found = new Set();
  for (const m of sentence.matchAll(/\d[\d.,]*\s*(?:%|foiz)?/g)) {
    const raw = m[0].trim();
    const digits = raw.replace(/[^\d]/g, "");
    if (!digits) continue;
    // A bare year is checked separately (validate.mjs requires one) and would
    // otherwise match every "2024" in a 3,000-word dossier.
    if (/^(19|20)\d{2}$/.test(digits) && !/[%.,]/.test(raw)) continue;
    // One- and two-digit counts ("3 ta dastur", "6-8 universitet") are the
    // writer's own arithmetic, not a claim about a source.
    if (digits.length < 3 && !/%|foiz/.test(raw)) continue;
    found.add(raw.replace(/\s+/g, ""));
  }
  return [...found];
}

/** Loose numeric match: 47,500 == 47500 == 47.500, 34.7% == 34,7%. */
function dossierHas(number, window) {
  const digits = number.replace(/[^\d]/g, "");
  if (!digits) return false;
  const flat = window.replace(/[.,\s]/g, "");
  if (flat.includes(digits)) return true;
  // A figure the lesson rounds ("GBP 47,500" for a dossier's "47,480") is the
  // exact failure mode this script exists for, so no tolerance is allowed here.
  return false;
}

/**
 * Currency codes read as acronyms and sit next to every figure in the package.
 *
 * This list has to cover every destination the product ships, not just the ones
 * it shipped first. Adding eight countries without extending it turned the
 * tracer's output from 3 flags to 57 overnight — CAD, AUD, PLN, HUF, RMB and JPY
 * each became an "anchor" vouching for every figure in its own sentence, which
 * is exactly the noise the anchor heuristic was rewritten to remove. Add the
 * currency here whenever a package is added.
 */
const CURRENCY = new Set([
  "EUR", "USD", "GBP", "CHF", "TRY", "KRW", "UZS", "PPP",
  "CAD", "AUD", "PLN", "HUF", "CNY", "RMB", "JPY", "NZD", "SEK", "NOK", "DKK",
  "CZK", "AED", "MYR", "RM", "SGD", "SAR", "QAR",
]);

/**
 * All-caps words that are not organisations. Uzbek and English both capitalise
 * mid-sentence terms the writer is defining, and each one drags in every number
 * in its sentence.
 */
const NOT_AN_ORG = new Set([
  ...CURRENCY,
  "IELTS", "TOEFL", "GPA", "CV", "PDF", "URL", "EU", "UK", "USA", "AQSH",
  "OK", "NO", "YES", "AND", "THE", "FOR", "ALL",
]);

/**
 * Names the lesson can attach a number to: organisations, registers, portals and
 * researchers the dossier itself mentions. Taken from the dossier rather than a
 * fixed list, so a lesson about a country we have never covered still works.
 *
 * **Single capitalised words are deliberately excluded.** The first version
 * accepted them and produced mostly noise: "Oliy", "Davlat", "Continuation",
 * "Completion" and every currency code became anchors, and each one vouched for
 * — or falsely accused — every number in its sentence. An organisation name is
 * either multi-word ("Deutsches Studierendenwerk", "Institute for Fiscal
 * Studies") or an acronym that is not a currency or a common term.
 */
function anchorsFrom(dossier) {
  const anchors = new Set();
  for (const m of dossier.matchAll(
    /\b[A-ZÄÖÜÇĞİŞ][\w'’-]+(?:\s+(?:for|of|and|de|di|und|der)?\s*[A-ZÄÖÜÇĞİŞ][\w'’-]+){1,3}\b/g,
  )) {
    const name = m[0].trim();
    if (name.length >= 8) anchors.add(name);
  }
  for (const m of dossier.matchAll(/\b[A-ZÄÖÜÇĞİŞ]{3,8}\b/g)) {
    if (!NOT_AN_ORG.has(m[0])) anchors.add(m[0]);
  }
  return [...anchors];
}

const results = [];
for (const lesson of plan.lessons) {
  if (only && !only.has(lesson.slug)) continue;
  const file = path.join(dir, `${lesson.slug}.json`);
  const dossier = dossierFor(briefDir, lesson.slug);
  if (!fs.existsSync(file) || !dossier) continue;

  const blocks = JSON.parse(fs.readFileSync(file, "utf8"));
  const anchors = anchorsFrom(dossier);
  const flags = [];
  let checkedSentences = 0;

  for (const str of blocks.flatMap(blockStrings)) {
    // Sentence-ish: the unit in which a number and its attribution travel.
    for (const sentence of str.split(/(?<=[.!?])\s+/)) {
      // ALL anchors in the sentence, not the first one found. A source is
      // usually named twice — "Higher Education Statistics Agency (HESA)" — and
      // the dossier states its figures next to the short form. Taking whichever
      // anchor happened to sort first checked the wrong half of the dossier and
      // produced four confident false findings on the first run.
      const hits = anchors.filter((a) => sentence.includes(a));
      if (!hits.length) continue;
      const nums = numbersIn(sentence);
      if (!nums.length) continue;
      checkedSentences++;

      // Every window in the dossier where any of those names appears. A source
      // cited in three places gets all three checked before a number is doubted.
      const windows = [];
      for (const hit of hits) {
        let from = 0;
        for (;;) {
          const at = dossier.indexOf(hit, from);
          if (at === -1) break;
          windows.push(dossier.slice(Math.max(0, at - WINDOW / 2), at + WINDOW));
          from = at + hit.length;
        }
      }

      for (const n of nums) {
        if (!windows.some((w) => dossierHas(n, w))) {
          flags.push({ number: n, anchor: hits[0], sentence: sentence.trim() });
        }
      }
    }
  }
  results.push({ slug: lesson.slug, checkedSentences, flags });
}

let total = 0;
for (const r of results) {
  if (!r.flags.length) {
    if (verbose) console.log(`✓ ${r.slug} — ${r.checkedSentences} sourced sentence(s), all traced`);
    continue;
  }
  total += r.flags.length;
  console.log(`\n✗ ${r.slug} — ${r.flags.length} untraced figure(s)`);
  for (const f of r.flags) {
    console.log(`    ${f.number}  attached to "${f.anchor}"`);
    console.log(`      ${f.sentence.slice(0, 190)}${f.sentence.length > 190 ? "…" : ""}`);
  }
}

const checked = results.reduce((n, r) => n + r.checkedSentences, 0);
console.log(
  `\n${results.length} lesson(s) · ${checked} sourced sentence(s) · ${total} untraced figure(s)`,
);
// Advisory, not a build gate: the anchor heuristic is deliberately broad, so a
// figure the writer computed correctly from two dossier numbers will show up
// here. A human reads the list; it does not fail CI.
if (total) console.log("Review each one against the dossier before publishing.");
