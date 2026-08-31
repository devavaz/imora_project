// Localize finished English lesson bodies into Uzbek — translate-and-upgrade,
// not regenerate.
//
// Why not just re-run `courses:gen`? Because it skips any .mdx over 300 bytes,
// so pointing it at an English course does nothing; and deleting the bodies
// first throws away content that has already been through `courses:verify`.
// Measured on the five `writing` courses that were regenerated that way, the
// Uzbek bodies came back at 68–101% of the English character count (mean ~86%),
// with the worst case losing a third of the teaching. Regeneration re-rolls the
// lesson; it does not translate it.
//
// So this script hands the model the finished English lesson as the source and
// asks for the same lesson in Uzbek, with three deliberate differences:
//
//   1. The English STAYS English. Model paragraphs, sample answers, audio
//      transcripts, option texts, collocations and band-descriptor wording are
//      the material the candidate must actually read on exam day. Translating a
//      model Task 2 paragraph into Uzbek destroys the only thing it was for.
//      Uzbek carries the teaching *around* the English, exactly as the finished
//      `writing` lessons do.
//   2. It may not shrink. A floor on character count, re-asked once when missed
//      — that is the failure mode regeneration actually exhibited here.
//   3. It teaches at least one Uzbek-L1 contrast where the topic admits one
//      (see uz-transfer.mjs). This is the part a competitor importing an English
//      syllabus cannot copy.
//
// Resumable and shardable: already-Uzbek bodies are skipped, and `--shard=i/n`
// splits the work across concurrently running processes. Each lesson is one
// file, so shards never contend.
//
//   node scripts/courses/localize-lessons.mjs listening
//   node scripts/courses/localize-lessons.mjs reading academic-reading-accelerator
//   node scripts/courses/localize-lessons.mjs --only=multiple-choice-single --force
//   node scripts/courses/localize-lessons.mjs listening --shard=1/3
//   node scripts/courses/localize-lessons.mjs --dry-run

import fs from "node:fs";
import path from "node:path";
import { runCoursesCli, coursesCliName } from "./cli.mjs";
import { IELTS_FACTS, ACCURACY_RULES } from "./ielts-facts.mjs";
import { VOICE } from "./lesson-style.mjs";
import { langDirective, briefBlock, lessonBriefBlock } from "./course-lang.mjs";
import { cleanLessonBody } from "./lesson-clean.mjs";
import { uzTransferBlock } from "./uz-transfer.mjs";

const ROOT = process.cwd();
const LESSONS_DIR = path.join(ROOT, "src/data/courses/lessons");
const CURRICULUM = path.join(ROOT, "src/data/courses/curriculum.json");

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith("--")));
const positional = argv.filter((a) => !a.startsWith("--"));
const [onlySkill, onlyCourse] = positional;

const DRY = flags.has("--dry-run");
const FORCE = flags.has("--force");
const valueOf = (name) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
};
const onlyLessons = valueOf("only")
  ? new Set(valueOf("only").split(",").map((s) => s.trim()).filter(Boolean))
  : null;

// --shard=i/n — 1-based. Lessons are assigned round-robin over the flat work
// list, so every shard gets a mix of courses and they finish at similar times.
let shardIndex = 0;
let shardCount = 1;
if (valueOf("shard")) {
  const [i, n] = valueOf("shard").split("/").map(Number);
  if (!Number.isInteger(i) || !Number.isInteger(n) || n < 1 || i < 1 || i > n)
    throw new Error(`--shard must be i/n with 1 <= i <= n (got "${valueOf("shard")}")`);
  shardIndex = i - 1;
  shardCount = n;
}

const TIMEOUT_MS = Number(process.env.COURSES_TIMEOUT_MS || 420_000);
// The floor that regeneration missed. 0.92 of the source's character count:
// Uzbek is agglutinative and genuinely says some things in fewer characters, so
// demanding parity would spawn padding, but a body at 0.7 has dropped a section.
const LENGTH_FLOOR = Number(process.env.COURSES_LENGTH_FLOOR || 0.92);

/**
 * Is this body already Uzbek?
 *
 * Scored, not keyword-matched: an English IELTS lesson legitimately contains
 * "va" inside "evaluation" and an Uzbek one is full of English exam terms, so a
 * single marker decides nothing. Function words are the signal — they are the
 * words a translation cannot avoid and a quotation rarely supplies.
 */
const UZ_MARKERS = /\b(bo'lim|bo'ladi|uchun|kerak|bilan|qanday|nima|qaysi|shuning|ammo|lekin|ya'ni|siz|sizning|har|bir|emas|yoki|ushbu|quyidagi|degan|orqali|hamda|balki)\b/gi;
const EN_MARKERS = /\b(the|and|you|your|this|that|with|for|from|which|when|will|are|is|of|to|in|it|not|but|they)\b/gi;

function detectLang(body) {
  const uz = (body.match(UZ_MARKERS) || []).length;
  const en = (body.match(EN_MARKERS) || []).length;
  // Measured over the 342-lesson corpus, the two populations do not overlap at
  // all: every one of the 195 English bodies scores EXACTLY 0 Uzbek markers,
  // and the 147 Uzbek bodies bottom out at 25. So the absolute count is the
  // reliable signal and the ratio is not — a ratio test misfiled 7 real Uzbek
  // lessons as English purely because they carry long English model paragraphs,
  // which is precisely the shape this script is trying to produce.
  //
  // The ratio survives only as a second gate on GENERATED output, where the
  // interesting failure is a body that is half-translated rather than one that
  // is untouched. Both must hold.
  return uz >= 10 && uz > en * 0.2 ? "uz" : "en";
}

const hasCyrillic = (s) => /[Ѐ-ӿ]/.test(s);
const hasCodeFence = (s) => /(^|\n)```/.test(s);

/** Every <Figure src="…"> in the source must survive the translation verbatim. */
function figureSrcs(body) {
  return [...body.matchAll(/<Figure\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
}

/**
 * <Flow> steps and <Step> bodies are instructions TO the reader, so they belong
 * in Uzbek — every finished Uzbek lesson writes them that way. The model leaves
 * them in English surprisingly often, because they sit inside a tag whose
 * attributes are English and it over-applies the "keep exam material English"
 * rule to them.
 */
function untranslatedDirectives(body) {
  const spans = [
    ...[...body.matchAll(/<Flow\b[^>]*\bsteps="([^"]+)"/g)].map((m) => ["Flow steps", m[1]]),
    ...[...body.matchAll(/<Step>([\s\S]*?)<\/Step>/g)].map((m) => ["Step", m[1]]),
  ];
  // Parenthesised English glosses are correct style here — "Dastlabki langar
  // (The Anchor)" is Uzbek that keeps the exam term visible, and counting the
  // "The" inside the bracket flagged three good lessons into a needless retry.
  // Strip the glosses before judging what language the step is written in.
  const ungloss = (t) => t.replace(/\([^)]*\)/g, " ");
  // .match(), never .test(): both markers carry the /g flag, and RegExp.test on
  // a global regex advances lastIndex, so consecutive calls alternate.
  return spans
    .filter(([, raw]) => {
      const text = ungloss(raw);
      return (
        text.length > 40 &&
        (text.match(UZ_MARKERS) || []).length === 0 &&
        (text.match(EN_MARKERS) || []).length >= 3
      );
    })
    .map(([kind, text]) => `${kind}: "${text.slice(0, 60)}…"`);
}

/**
 * The localizer must not renumber the exam. IELTS Listening has four *Parts*
 * (IELTS_FACTS), and the first pilot quietly rewrote the source's "Part 2 or
 * Part 3" into "Section 2 yoki Section 3" — a factual regression invented by the
 * translation, not present in the source. Counting is enough to catch it: the
 * output may not introduce "Section N" where the source never used it.
 */
function inventedSectionLabels(source, out) {
  const count = (s) => (s.match(/\bSection\s+\d/gi) || []).length;
  const before = count(source);
  const after = count(out);
  return after > before ? `"Section N" ${before} → ${after} marta — manbadagi "Part N" atamasini tiklang` : null;
}

function buildPrompt({ skill, course, lesson, index, source, brief }) {
  const courseBrief = brief ? briefBlock(brief) : "";
  const oneBrief = brief ? lessonBriefBlock(brief, lesson.slug) : "";
  return `Siz IELTS bo'yicha tajribali o'qituvchisiz. Quyidagi INGLIZ TILIDAGI tayyor darsni O'ZBEK TILIGA o'giring va shu bilan birga uni o'zbek o'quvchisi uchun kuchaytiring.

Bu tarjima emas, MOSLASHTIRISH: dars mantig'i, tuzilishi va misollari saqlanadi, lekin izoh o'zbek tilida va o'zbek o'quvchisining ehtiyojiga qarab yoziladi.

${IELTS_FACTS}

${ACCURACY_RULES}

${VOICE}
${courseBrief}${oneBrief}${langDirective("uz")}
${uzTransferBlock(skill.key)}

KURS KONTEKSTI
Ko'nikma: ${skill.title}
Kurs: ${course.title}
Dars ${index + 1} / ${course.lessons.length}: ${lesson.title}
Fokus: ${lesson.summary}

ENG MUHIM QOIDA — INGLIZCHA MATERIAL INGLIZCHA QOLADI
O'quvchi imtihonda inglizcha o'qiydi va inglizcha yozadi. Shuning uchun QUYIDAGILAR ASLIDAGIDEK, INGLIZ TILIDA qoladi va tarjima QILINMAYDI:
- namunaviy paragraflar, model javoblar va insho parchalari;
- audio transkriptlar, suhbat parchalari va spiker gaplari (> bilan boshlanadigan iqtiboslar);
- savol matnlari, variantlar (A/B/C), savol o'zaklari (question stems);
- so'z birikmalari (collocations), iboralar, lug'at ro'yxatlari, to'g'ri/xato jumla juftliklari;
- <Compare> ichidagi <Do> va <Dont> — agar ular inglizcha yozuv namunasi bo'lsa;
- rasmiy IELTS atamalari va band descriptor iboralari.
Bularning ATROFIDAGI tahlil, izoh, sarlavha va xulosa esa TO'LIQ o'zbekcha bo'ladi. Jadvallarda: inglizcha ustun inglizcha, tahlil ustuni o'zbekcha.

AKSINCHA, QUYIDAGILAR HAR DOIM O'ZBEKCHA BO'LADI — bular o'quvchiga berilayotgan ko'rsatma, imtihon materiali emas:
- <Flow steps="…" /> ichidagi bosqichlar va <Steps><Step>…</Step></Steps> ichidagi harakatlar;
- <Callout> matnlari va barcha ## / ### sarlavhalar;
- jadvalning tahlil/izoh ustunlari va ularning sarlavhalari.
Faqat <Do>/<Dont> ichidagi tayyor inglizcha jumla namunasi bundan mustasno.

IMTIHON TUZILISHINI QAYTA NOMLAMANG
Manba darsda IELTS bo'limlari qanday nomlangan bo'lsa, shundayligicha qoldiring. IELTS Listening rasmiy ravishda 4 ta PART dan iborat (Part 1, Part 2, Part 3, Part 4) — manbada "Part 3" deb yozilgan joyni "Section 3" ga O'ZGARTIRMANG. Speaking ham Part 1/2/3. Reading da passage 1/2/3. Bu atamalarni tarjima ham qilmang, raqamini ham o'zgartirmang.

HAJM
Manba dars ${source.length} belgidan iborat. Sizning o'zbekcha versiyangiz kamida shuncha bo'lishi kerak — hech bo'lmaganda ${Math.round(source.length * LENGTH_FLOOR)} belgi. Hech bir bo'lim, jadval, misol yoki bosqich tushib qolmasin. Qisqartirish — xato. Agar biror joyni o'zbek o'quvchisi uchun aniqroq qilish kerak bo'lsa, kengaytiring.

NIMANI YAXSHILASH MUMKIN
- Tushuntirish o'zbek o'quvchisiga tushunarsiz bo'lsa, uni aniqroq va amaliyroq qiling.
- Mavzuga tabiiy bog'lansa, yuqoridagi o'zbek tili ta'siri kontrastlaridan bittasini dars mantiqiga qo'shing.
- Manbadagi fakt xato bo'lsa (vaqt, savol soni, ball tizimi), IELTS FACTS ga qarab to'g'rilang.
- Yangi statistika, yangi tadqiqot yoki yangi "imtihon oluvchilar doim..." qoidasini O'YLAB TOPMANG.

FORMAT
- Faqat markdown tanani chiqaring. H1 sarlavha yo'q, frontmatter yo'q, izoh yo'q, "Manbalar" ro'yxati yo'q.
- Faqat quyidagi komponentlardan foydalaning va har birini albatta yoping: <Callout type="tip|note|warning|example">, <Flow steps="A|B|C" />, <Steps><Step>…</Step></Steps>, <Compare><Do>…</Do><Dont>…</Dont></Compare>, <BandScale band="7" />, <KeyTerm>…</KeyTerm>, <Figure src="…" alt="…" caption="…" />.
- Komponent nomlari va atributlari INGLIZCHA qoladi (type="tip", steps="…", band="7"). Faqat ular ichidagi matn o'zbekcha bo'ladi.
- <Figure> teglarini manbadan AYNAN ko'chiring — src qiymatini o'zgartirmang.
- <Step>, <Do>, <Dont>, <Callout> ichida bitta bir qatorli abzats: ro'yxat yo'q, sarlavha yo'q, bo'sh qator yo'q.
- HECH QANDAY code fence (\`\`\`) ishlatmang — sxema kerak bo'lsa markdown jadval yoki <Flow steps="…" /> ishlating.
- Komponentlardan tashqarida < va > belgilarini ishlatmang. Jingalak qavs { } ishlatmang. LaTeX yo'q.
- Kirill alifbosi umuman ishlatilmaydi. o' va g' da faqat to'g'ri apostrof.

TARJIMA QILINADIGAN MANBA DARS:
---
${source}
---`;
}

// ---------------------------------------------------------------------------

const curriculum = JSON.parse(fs.readFileSync(CURRICULUM, "utf8"));

/** Flat work list, before sharding. */
const work = [];
for (const skill of curriculum.skills) {
  if (onlySkill && skill.key !== onlySkill) continue;
  for (const course of skill.courses) {
    if (onlyCourse && course.slug !== onlyCourse) continue;
    for (const [index, lesson] of course.lessons.entries()) {
      if (onlyLessons && !onlyLessons.has(lesson.slug)) continue;
      const file = path.join(LESSONS_DIR, skill.key, course.slug, `${lesson.slug}.mdx`);
      if (!fs.existsSync(file)) continue;
      work.push({ skill, course, lesson, index, file });
    }
  }
}

const todo = work.filter((w, i) => {
  if (i % shardCount !== shardIndex) return false;
  if (FORCE) return true;
  return detectLang(fs.readFileSync(w.file, "utf8")) === "en";
});

const label = `${onlySkill || "all"}${onlyCourse ? `/${onlyCourse}` : ""}`;
console.log(
  `Localizing → uz via ${coursesCliName()} (scope: ${label}` +
    `${shardCount > 1 ? `, shard ${shardIndex + 1}/${shardCount}` : ""})`,
);
console.log(`${work.length} lesson(s) in scope, ${todo.length} to localize.\n`);

if (DRY) {
  for (const w of todo) console.log(`  would localize ${w.skill.key}/${w.course.slug}/${w.lesson.slug}`);
  process.exit(0);
}

let ok = 0,
  failed = 0;
const failures = [];

for (const [n, w] of todo.entries()) {
  const tag = `[${n + 1}/${todo.length}] ${w.skill.key}/${w.course.slug}/${w.lesson.slug}`;
  const source = fs.readFileSync(w.file, "utf8");

  // The source is whatever is on disk, so --force over an already-localized
  // lesson feeds Uzbek back in and asks for a translation of a translation. It
  // grows and drifts a little each pass. Re-localizing properly means restoring
  // the English body first (`git checkout -- <file>`), so say so rather than
  // silently producing a fourth-generation paraphrase.
  if (FORCE && detectLang(source) === "uz") {
    console.log(`${tag}: SKIPPED — already Uzbek; restore the English body first, then re-run`);
    continue;
  }

  const wantFigures = figureSrcs(source);
  const started = Date.now();

  try {
    const prompt = buildPrompt({ ...w, source, brief: w.course.brief });
    let out = cleanLessonBody(runCoursesCli(prompt, { timeoutMs: TIMEOUT_MS }));

    // One corrective re-ask, naming every rule the first attempt broke. Asking
    // again is cheaper than hand-repairing 195 lessons, and the failures are
    // consistent enough (fence, shrinkage, drifting back into English) that a
    // named complaint fixes them.
    const problems = [];
    if (hasCodeFence(out)) problems.push("code fence (```) ishlatilgan — jadval yoki <Flow /> bilan almashtiring");
    if (hasCyrillic(out)) problems.push("kirill alifbosi ishlatilgan — faqat lotin yozuvi");
    if (out.length < source.length * LENGTH_FLOOR)
      problems.push(
        `juda qisqa: ${out.length} belgi, kamida ${Math.round(source.length * LENGTH_FLOOR)} bo'lishi kerak — tushib qolgan bo'lim va misollarni qaytaring`,
      );
    if (detectLang(out) !== "uz") problems.push("matn hali ham inglizcha — izohlarni to'liq o'zbekchaga o'giring");
    const missing = wantFigures.filter((src) => !out.includes(src));
    if (missing.length) problems.push(`<Figure> teglari yo'qolgan: ${missing.join(", ")}`);
    const englishDirectives = untranslatedDirectives(out);
    if (englishDirectives.length)
      problems.push(
        `<Flow>/<Step> ichidagi ko'rsatmalar inglizcha qolib ketgan — ular o'zbekcha bo'lishi shart (${englishDirectives.join("; ")})`,
      );
    const renamed = inventedSectionLabels(source, out);
    if (renamed) problems.push(renamed);

    if (problems.length) {
      console.log(`${tag}: retry — ${problems.join("; ")}`);
      out = cleanLessonBody(
        runCoursesCli(
          `${prompt}\n\nOLDINGI URINISHINGIZ QUYIDAGI QOIDALARNI BUZDI:\n- ${problems.join("\n- ")}\n\nDarsni QAYTADAN to'liq yozing va bu qoidalarga qat'iy amal qiling.`,
          { timeoutMs: TIMEOUT_MS },
        ),
      );
    }

    // Hard gates: never write a body that would break the renderer or ship a
    // half-translated lesson. A failure here leaves the English in place, which
    // is a working lesson — a broken Uzbek one is a 500.
    if (out.length < 400) throw new Error(`output too short (${out.length} chars)`);
    if (hasCodeFence(out)) throw new Error("code fence survived the retry");
    if (hasCyrillic(out)) throw new Error("Cyrillic survived the retry");
    if (detectLang(out) !== "uz") throw new Error("still reads as English after the retry");

    fs.writeFileSync(w.file, out.endsWith("\n") ? out : `${out}\n`);
    ok++;
    const pct = Math.round((out.length / source.length) * 100);
    console.log(`${tag}: ok — ${source.length} → ${out.length} chars (${pct}%), ${((Date.now() - started) / 1000).toFixed(0)}s`);
  } catch (err) {
    failed++;
    failures.push(`${w.skill.key}/${w.course.slug}/${w.lesson.slug}: ${err.message}`);
    console.log(`${tag}: FAILED — ${err.message}`);
  }
}

console.log(`\nDONE localized=${ok} failed=${failed} of ${todo.length}`);
if (failures.length) {
  console.log("\nFailures (left in English, safe to re-run):");
  for (const f of failures) console.log(`  ${f}`);
}
process.exit(failed && !ok ? 1 : 0);
