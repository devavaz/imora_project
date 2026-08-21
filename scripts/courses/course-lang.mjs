// Per-course language + research-brief support for the course pipeline.
//
// Courses in curriculum.json may carry two optional fields:
//   "lang":  "uz"                          — write the course in that language
//   "brief": "til-organish-metodikasi.md"  — a research file under briefs/
//
// Both are read by add-course.mjs, gen-lessons.mjs and verify-lessons.mjs, so a
// non-English course regenerates in its own language without extra flags.
//
// A brief may be a FILE or a DIRECTORY:
//   file       — one evidence base shared by every lesson of the course.
//   directory  — "_contract.md" is the shared part, and "<lesson-slug>.md" is
//                that ONE lesson's own dossier. A book-per-lesson course would
//                otherwise have to push all twenty dossiers through every single
//                prompt: the model reads 200KB to write 1,200 words, blows the
//                CLI timeout, and blurs the books together because they all sit
//                in the same context. Splitting keeps each prompt about one book.
import fs from "node:fs";
import path from "node:path";

export const BRIEFS_DIR = path.join(process.cwd(), "scripts/courses/briefs");

/** Language directives injected into every generation/verification prompt. */
const LANGS = {
  uz: `LANGUAGE: Write EVERYTHING (headings, body, component text, examples, captions) in UZBEK (Latin script — o'zbek tili, lotin yozuvi).
- Use the straight apostrophe in o' and g' (o'qish, g'oya) consistently. Never use Cyrillic.
- Natural, modern, spoken-but-literate Uzbek. Do NOT write translated-English Uzbek: no calque constructions, no word-for-word English syntax.
- Keep genuinely technical or exam terms in English and gloss them once in Uzbek on first use, e.g. "spaced repetition (oraliqli takrorlash)", "retrieval practice (eslab chiqarish mashqi)", "Task 2", "Band 7", "collocation (so'z birikmasi)".
- Researcher names, book titles, journal names, test names and IELTS terminology stay in their original spelling (Ebbinghaus, Paul Nation, Anki, IELTS Listening).
- Numbers, units and dates in the Uzbek convention. No Russian loan-spellings where a standard Uzbek word exists.
- Address the learner as "siz" throughout — warm, direct, a teacher who respects the reader's time.`,
};

export function langDirective(lang) {
  if (!lang) return "";
  const block = LANGS[String(lang).toLowerCase()];
  if (!block) throw new Error(`Unknown course lang "${lang}" (known: ${Object.keys(LANGS).join(", ")})`);
  return `\n${block}\n`;
}

function briefPath(brief) {
  return path.isAbsolute(brief) ? brief : path.join(BRIEFS_DIR, brief);
}

/** True when a course's brief is a directory of per-lesson dossiers. */
export function isBriefDir(brief) {
  if (!brief) return false;
  const p = briefPath(brief);
  return fs.existsSync(p) && fs.statSync(p).isDirectory();
}

/** Read a course's shared brief, or "" when it has none. */
export function briefText(brief) {
  if (!brief) return "";
  const p = briefPath(brief);
  if (!fs.existsSync(p)) throw new Error(`Brief not found: ${p}`);
  if (!fs.statSync(p).isDirectory()) return fs.readFileSync(p, "utf8");
  const contract = path.join(p, "_contract.md");
  if (!fs.existsSync(contract))
    throw new Error(`Brief directory ${p} has no _contract.md`);
  return fs.readFileSync(contract, "utf8");
}

/** Read ONE lesson's own dossier from a brief directory, or "" when there is none. */
export function lessonBriefText(brief, lessonSlug) {
  if (!isBriefDir(brief) || !lessonSlug) return "";
  const file = path.join(briefPath(brief), `${lessonSlug}.md`);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}

/**
 * Grounding block for a brief. The brief is *evidence*, not copy: the model must
 * teach from it, keep the names/dates straight, and drop anything it flags as
 * contested rather than restating it as settled fact.
 */
export function briefBlock(brief) {
  const text = briefText(brief);
  if (!text) return "";
  return `
RESEARCH BRIEF (ground truth for this course — it was compiled from the literature for exactly this purpose)
Teach FROM this evidence. Rules:
- Name the researcher and the year when you state a finding; do not attribute a finding to the wrong person.
- Use ONLY the studies, numbers and effect sizes that appear below or that you can verify from an official/peer-reviewed source. Invent nothing.
- Anything the brief marks CONTESTED must be presented as contested ("tadqiqotchilar bahslashadi"), never as settled.
- Do not quote effect sizes as precise promises of score gain; they describe research groups, not one learner.
- Prefer the practical "what to DO" line of each item — this is a training course, not a literature review.

${text}
`;
}

/**
 * Grounding block for ONE lesson's dossier. Sits below the course-wide brief and
 * is deliberately louder: this is the material the lesson is *made of*, not
 * background. The dossier is research notes, so the rules push against the two
 * failure modes — summarising the dossier instead of teaching, and quietly
 * upgrading its UNVERIFIED / contested lines into settled fact.
 */
export function lessonBriefBlock(brief, lessonSlug) {
  const text = lessonBriefText(brief, lessonSlug);
  if (!text) return "";
  return `
DOSSIER FOR THIS LESSON (the specific evidence base for this one lesson — use it heavily)
This dossier was compiled and web-verified for exactly this lesson. Rules:
- Teach from it in DEPTH. Use its real names, dates, framework terminology, numbers, studies and stories. A lesson that could have been written without this dossier has failed.
- Reproduce the framework accurately: if it names four strands, name all four; if it names four laws, name all four. Do not paraphrase a named framework into vagueness.
- Anything the dossier marks UNVERIFIED must NOT be stated as a fact — either omit it or attribute it as a claim. Anything marked contested is taught as contested.
- Include at least one of the dossier's concrete stories, studies or case examples, retold in your own words with its real names and numbers.
- Include the honest limitation from the dossier. Never sell the book harder than the evidence allows.
- The dossier is notes, not prose to copy: never quote it verbatim, never mention "the dossier", never add a sources list.

${text}
`;
}
