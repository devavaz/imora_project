// Flag numbers a lesson attaches to a study that its dossier does not support.
//
// The generator is told to invent nothing, and it mostly obeys — but a model
// writing about a study it half-remembers will quietly sharpen a number: De Neys's
// sample of 144 becomes 120, a correlation range of -0.33..-0.44 narrows to
// -0.38..-0.42. The prose reads identically either way, so nothing downstream
// notices, and the reader is taught a fabricated figure by a course whose whole
// promise is that its figures are real.
//
// Checking "is this number anywhere in the dossier" is useless — a 2,000-word
// dossier contains nearly every two-digit number by accident. So this checks
// numbers IN CONTEXT: for each researcher named in a lesson sentence, every
// number in that sentence must appear near that same researcher in the dossier.
//
// It is a REVIEW aid, not a gate: a lesson may legitimately carry a number the
// dossier states elsewhere. Read the list; fix the real ones.
//
// Usage:
//   node scripts/courses/check-numbers.mjs <skill> <courseSlug> [--only=a,b] [--window=1500]
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const curriculum = JSON.parse(
  fs.readFileSync(path.join(root, "src/data/courses/curriculum.json"), "utf8"),
);

const argv = process.argv.slice(2);
const positional = argv.filter((a) => !a.startsWith("--"));
const [skillKey, courseSlug] = positional;
const flag = (n, d) => {
  const hit = argv.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.slice(n.length + 3) : d;
};
const onlyFlag = flag("only", "");
const only = onlyFlag ? new Set(onlyFlag.split(",").map((s) => s.trim()).filter(Boolean)) : null;
// How far from the researcher's name in the dossier the number may sit. One
// dossier entry (design, sample, result) runs a few hundred characters.
const WINDOW = Number(flag("window", "1500"));

const skill = curriculum.skills.find((s) => s.key === skillKey);
const course = skill?.courses.find((c) => c.slug === courseSlug);
if (!course) {
  console.error(`Unknown course ${skillKey}/${courseSlug}.`);
  process.exit(1);
}

const briefDir = path.join(root, "scripts/courses/briefs", course.brief || "");
const lessonDir = path.join(root, "src/data/courses/lessons", skillKey, courseSlug);

// "3,428" and "3428" are one number; a trailing separator is punctuation.
function normalise(raw) {
  return raw.replace(/[.,]$/, "").replace(/,(?=\d{3}\b)/g, "").replace(/,/g, ".");
}
function numbersIn(text) {
  // Uzbek (and the dossiers' English) write large numbers with a space:
  // "30 000". Tokenised naively that is a bogus 30 and a bogus 000.
  const joined = text.replace(/(\d)\s(?=\d{3}\b)/g, "$1");
  return [...joined.matchAll(/\d[\d.,]*/g)].map((m) => normalise(m[0]));
}

// Surnames, in either alphabet's spelling: a capitalised word of 4+ letters that
// is not a sentence-initial ordinary word. Cheap, and good enough — it only has
// to agree with the dossier, which uses the same spellings.
const NAME = /\b([A-ZÀ-Þ][a-zà-ÿ']{3,})\b/g;

// Numbers that carry no factual claim about a study.
function isTrivial(n) {
  const v = Number(n);
  return !Number.isFinite(v) || v <= 10;
}

let flaggedLessons = 0;
let flaggedClaims = 0;
for (const lesson of course.lessons) {
  if (only && !only.has(lesson.slug)) continue;
  const lessonFile = path.join(lessonDir, `${lesson.slug}.mdx`);
  const dossierFile = path.join(briefDir, `${lesson.slug}.md`);
  if (!fs.existsSync(lessonFile) || !fs.existsSync(dossierFile)) continue;

  const body = fs.readFileSync(lessonFile, "utf8");
  const dossier = fs.readFileSync(dossierFile, "utf8");
  const hits = [];

  for (const sentence of body.split(/(?<=[.!?])\s+/)) {
    const nums = numbersIn(sentence).filter((n) => !isTrivial(n));
    if (!nums.length) continue;
    const names = [...new Set([...sentence.matchAll(NAME)].map((m) => m[1]))].filter((name) =>
      dossier.includes(name),
    );
    if (!names.length) continue;

    // A researcher named four times in one dossier dilutes the check to
    // nothing: join every window around every mention and some number,
    // somewhere, will match. So when the sentence cites a YEAR, anchor on that
    // instead — one study, one entry, one set of numbers.
    const years = numbersIn(sentence).filter((n) => /^(19|20)\d\d$/.test(n));
    const anchors = years.length ? years : names;
    const span = years.length ? Math.round(WINDOW / 2) : WINDOW;
    let context = "";
    for (const anchor of anchors) {
      let at = dossier.indexOf(anchor);
      while (at !== -1) {
        context += dossier.slice(Math.max(0, at - span), at + span);
        at = dossier.indexOf(anchor, at + 1);
      }
    }
    const supported = new Set(numbersIn(context));
    const bad = nums.filter((n) => !supported.has(n) && !/^(19|20)\d\d$/.test(n));
    if (bad.length) hits.push({ names, bad, sentence: sentence.trim() });
  }

  if (!hits.length) continue;
  flaggedLessons++;
  console.log(`\n${lesson.slug}`);
  for (const h of hits) {
    flaggedClaims++;
    console.log(`  [${h.names.join(", ")}] unsupported: ${h.bad.join(", ")}`);
    console.log(`    ${h.sentence.slice(0, 180)}`);
  }
}

console.log(
  flaggedLessons
    ? `\n${flaggedClaims} claim(s) across ${flaggedLessons} lesson(s) attach a number to a study its dossier does not support.`
    : "\nEvery study-attached number traces back to its dossier.",
);
