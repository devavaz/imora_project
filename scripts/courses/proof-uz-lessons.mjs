// Uzbek orthography pass over finished lesson bodies. Spelling only.
//
// The localizer produces fluent Uzbek but occasionally misspells a word
// ("Hatoki" for "Hattoki", "bilmingizni" for "bilimingizni") or reaches for a
// typographic apostrophe where the house style is the straight one. No
// spellchecker ships with an Uzbek Latin dictionary here, so the check is a
// model pass — and a model handed a lesson and asked to "improve" it will
// happily rewrite the teaching, which is the one thing this must not do.
//
// So the contract is inverted: the prompt lists what may change (misspelled
// words, o'/g' apostrophes) and forbids everything else, and the result is
// gated on evidence rather than trust.
//
//   - Length may not move more than PROOF_MAX_DRIFT (default 2%). A rewrite
//     shows up as drift long before it shows up in a diff you would read.
//   - Every English span must survive byte-for-byte. The IELTS material is the
//     part a candidate actually sits the exam on, and it is also the easiest
//     thing for a "proofreader" to quietly paraphrase.
//   - Structure is invariant: the same count of headings, components, table
//     rows and list items, and identical <Figure src> values.
//
// A lesson that fails any gate is left exactly as it was. The pass is meant to
// be boring: most lessons should come back byte-identical.
//
//   node scripts/courses/proof-uz-lessons.mjs --dry-run
//   node scripts/courses/proof-uz-lessons.mjs listening
//   node scripts/courses/proof-uz-lessons.mjs --shard=1/4
//   node scripts/courses/proof-uz-lessons.mjs --diff-only    # print diffs, write nothing

import fs from "node:fs";
import path from "node:path";
import { runCoursesCli, coursesCliName } from "./cli.mjs";
import { cleanLessonBody } from "./lesson-clean.mjs";

const ROOT = process.cwd();
const LESSONS_DIR = path.join(ROOT, "src/data/courses/lessons");
const CURRICULUM = path.join(ROOT, "src/data/courses/curriculum.json");

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith("--")));
const positional = argv.filter((a) => !a.startsWith("--"));
const [onlySkill, onlyCourse] = positional;
const DRY = flags.has("--dry-run");
const DIFF_ONLY = flags.has("--diff-only");

const valueOf = (n) => {
  const hit = argv.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.slice(n.length + 3) : null;
};
const onlyLessons = valueOf("only")
  ? new Set(valueOf("only").split(",").map((s) => s.trim()).filter(Boolean))
  : null;

let shardIndex = 0;
let shardCount = 1;
if (valueOf("shard")) {
  const [i, n] = valueOf("shard").split("/").map(Number);
  if (!Number.isInteger(i) || !Number.isInteger(n) || n < 1 || i < 1 || i > n)
    throw new Error(`--shard must be i/n (got "${valueOf("shard")}")`);
  shardIndex = i - 1;
  shardCount = n;
}

const TIMEOUT_MS = Number(process.env.COURSES_TIMEOUT_MS || 420_000);
const MAX_DRIFT = Number(process.env.PROOF_MAX_DRIFT || 0.02);

// ── invariants ──────────────────────────────────────────────────────────────

// Uzbek Latin is written in the SAME ASCII letters as English, so "a run of
// ASCII words" is not an English span — measured on a real lesson that test
// matched 45 spans, nearly all of them Uzbek. A guard like that would reject
// every genuine spelling fix, since the misspelled word always sits inside one
// of its own "protected" spans. The language has to be decided, not assumed.
const UZ_WORDS = /\b(va|bu|uchun|bilan|kerak|emas|bo'l\w*|qanday|nima|qaysi|siz\w*|har|yoki|ammo|lekin|ya'ni|ushbu|quyidagi|degan|orqali|shuning|hamda|ham|esa|o'z\w*|qil\w*|kel\w*|ber\w*)\b/i;
const EN_WORDS = /\b(the|and|you|your|this|that|with|for|from|which|when|will|are|is|of|to|in|it|not|but|they|was|were|have|has|been|would|their|there|about|into)\b/gi;

/**
 * Runs of genuine English prose the proofreader must not touch: model
 * paragraphs, transcript lines, option lists, collocations.
 *
 * A candidate run is only English if it carries several English function words
 * and none of Uzbek's — and Uzbek's `o'`/`g'` digraphs settle most cases on
 * their own, since no English word contains them.
 */
function englishSpans(body) {
  return (body.match(/\b(?:[A-Za-z][A-Za-z.,;:'()-]*\s+){5,}[A-Za-z][A-Za-z.,;:'()-]*/g) || [])
    .map((s) => s.trim())
    .filter((s) => {
      if (s.split(/\s+/).length < 6) return false;
      if (/[oOgG]'/.test(s)) return false; // o' / g' — Uzbek only
      if (UZ_WORDS.test(s)) return false;
      return (s.match(EN_WORDS) || []).length >= 2;
    });
}

const structure = (body) => ({
  headings: (body.match(/^#{2,3}\s/gm) || []).length,
  components: (body.match(/<(Callout|Flow|Steps|Step|Compare|Do|Dont|BandScale|KeyTerm|Figure)\b/g) || []).length,
  tableRows: (body.match(/^\s*\|/gm) || []).length,
  bullets: (body.match(/^\s*[-*]\s/gm) || []).length,
  figures: [...body.matchAll(/<Figure\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]).join(","),
});

function gateFailures(before, after) {
  const bad = [];

  const drift = Math.abs(after.length - before.length) / before.length;
  if (drift > MAX_DRIFT)
    bad.push(`length moved ${(drift * 100).toFixed(1)}% (cap ${(MAX_DRIFT * 100).toFixed(0)}%)`);

  const a = structure(before);
  const b = structure(after);
  for (const k of Object.keys(a)) if (a[k] !== b[k]) bad.push(`${k}: ${a[k]} → ${b[k]}`);

  const lost = englishSpans(before).filter((s) => !after.includes(s));
  if (lost.length) bad.push(`${lost.length} English span(s) altered, e.g. "${lost[0].slice(0, 70)}…"`);

  if (/[Ѐ-ӿ]/.test(after)) bad.push("Cyrillic introduced");
  if (/(^|\n)```/.test(after)) bad.push("code fence introduced");

  return bad;
}

/**
 * Word-level edits, anchored on the words the two versions still share.
 *
 * A lockstep walk (i++/j++) is not good enough here: joining two words into one
 * — `musobaqa oldi` → `musobaqaoldi`, a correction this pass is *supposed* to
 * make — deletes a token and shifts everything after it, so the log fills with
 * invented pairs like "va → McDaniel" and the audit trail becomes unreadable
 * exactly when someone needs to trust it. Anchoring on common words keeps the
 * report honest: that lesson has one edit, not six.
 */
function wordEdits(before, after, limit = 6) {
  const A = before.split(/\s+/).filter(Boolean);
  const B = after.split(/\s+/).filter(Boolean);
  const inB = new Set(B);
  const inA = new Set(A);
  const edits = [];
  let i = 0;
  let j = 0;
  while (i < A.length && j < B.length && edits.length < limit) {
    if (A[i] === B[j]) {
      i++;
      j++;
      continue;
    }
    // Collect the diverging run up to the next word both sides still agree on.
    const from = [];
    const to = [];
    while (i < A.length && !inB.has(A[i])) from.push(A[i++]);
    while (j < B.length && !inA.has(B[j])) to.push(B[j++]);
    if (from.length || to.length) edits.push(`${from.join(" ") || "∅"} → ${to.join(" ") || "∅"}`);
    else {
      i++;
      j++;
    }
  }
  return edits;
}

// ── prompt ──────────────────────────────────────────────────────────────────

function buildPrompt(body) {
  return `Siz o'zbek tili muharririsiz. Quyidagi matnda FAQAT IMLO xatolarini to'g'rilang.

Bu tahrir emas, KORREKTURA. Matnning mazmuni, tuzilishi va uslubi butunlay o'zgarishsiz qoladi.

FAQAT QUYIDAGILARNI TO'G'RILASH MUMKIN:
- Noto'g'ri yozilgan o'zbekcha so'zlar (masalan: "Hatoki" → "Hattoki", "bilmingizni" → "bilimingizni", "kordim" → "ko'rdim").
- o' va g' harflarida noto'g'ri apostrof belgisi — faqat to'g'ri (straight) apostrof ishlatilsin: o', g'.
- Tasodifan kirill alifbosida yozilib qolgan harf yoki so'zlar (lotinga o'giring).
- Qo'shib yoki ajratib yozishdagi aniq imlo xatolari.

QAT'IY TAQIQLANADI:
- Biror so'zni sinonimi bilan almashtirish, jumlani qayta yozish, uslubni "yaxshilash".
- Biror gapni, bo'limni, jadval qatorini, ro'yxat bandini yoki komponentni qo'shish yoki o'chirish.
- INGLIZ TILIDAGI matnga tegish. Namunaviy paragraflar, transkriptlar, savol variantlari, so'z birikmalari va IELTS atamalari BIR HARF ham o'zgarmaydi — ular ataylab inglizcha.
- Sarlavhalarni, <Callout>, <Flow>, <Steps>, <Compare>, <KeyTerm>, <Figure> teglarini yoki ularning atributlarini o'zgartirish.
- Markdown formatini (##, |, -, *, **) o'zgartirish.

Agar matnda imlo xatosi bo'lmasa, matnni AYNAN o'zgarishsiz qaytaring.

Javob sifatida FAQAT to'g'rilangan matnni chiqaring — izoh, sarlavha, code fence yoki "mana natija" kabi so'zlarsiz.

MATN:
${body}`;
}

// ── run ─────────────────────────────────────────────────────────────────────

const curriculum = JSON.parse(fs.readFileSync(CURRICULUM, "utf8"));
const work = [];
for (const skill of curriculum.skills) {
  if (onlySkill && skill.key !== onlySkill) continue;
  for (const course of skill.courses) {
    if (onlyCourse && course.slug !== onlyCourse) continue;
    for (const lesson of course.lessons) {
      if (onlyLessons && !onlyLessons.has(lesson.slug)) continue;
      const file = path.join(LESSONS_DIR, skill.key, course.slug, `${lesson.slug}.mdx`);
      if (fs.existsSync(file)) work.push({ skill, course, lesson, file });
    }
  }
}
const todo = work.filter((_, i) => i % shardCount === shardIndex);

console.log(
  `Proofreading (orthography only) via ${coursesCliName()} — ${todo.length} lesson(s)` +
    `${shardCount > 1 ? `, shard ${shardIndex + 1}/${shardCount}` : ""}, drift cap ${(MAX_DRIFT * 100).toFixed(0)}%\n`,
);
if (DRY) {
  for (const w of todo) console.log(`  would proof ${w.skill.key}/${w.course.slug}/${w.lesson.slug}`);
  process.exit(0);
}

let changed = 0,
  clean = 0,
  rejected = 0;
const rejects = [];

for (const [n, w] of todo.entries()) {
  const tag = `[${n + 1}/${todo.length}] ${w.skill.key}/${w.course.slug}/${w.lesson.slug}`;
  const before = fs.readFileSync(w.file, "utf8");
  try {
    const after = cleanLessonBody(runCoursesCli(buildPrompt(before), { timeoutMs: TIMEOUT_MS })).replace(/\s+$/, "") + "\n";

    if (after.trim() === before.trim()) {
      clean++;
      console.log(`${tag}: clean`);
      continue;
    }

    const bad = gateFailures(before, after);
    if (bad.length) {
      rejected++;
      rejects.push(`${w.skill.key}/${w.course.slug}/${w.lesson.slug}: ${bad.join("; ")}`);
      console.log(`${tag}: REJECTED (kept original) — ${bad.join("; ")}`);
      continue;
    }

    const edits = wordEdits(before, after);
    changed++;
    console.log(`${tag}: fixed — ${edits.length ? edits.join(", ") : "whitespace/apostrophes"}`);
    if (!DIFF_ONLY) fs.writeFileSync(w.file, after);
  } catch (err) {
    rejected++;
    rejects.push(`${w.skill.key}/${w.course.slug}/${w.lesson.slug}: ${err.message}`);
    console.log(`${tag}: REJECTED (kept original) — ${err.message}`);
  }
}

console.log(`\nDONE fixed=${changed} clean=${clean} rejected=${rejected} of ${todo.length}${DIFF_ONLY ? " (diff-only, nothing written)" : ""}`);
if (rejects.length) {
  console.log("\nRejected (left untouched):");
  for (const r of rejects) console.log(`  ${r}`);
}
