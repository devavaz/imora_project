// Author the knowledge-check quiz for every curriculum lesson via the courses
// CLI (agy by default), grounded in that lesson's own MDX body.
//
//   node scripts/courses/gen-quizzes.mjs                      # every lesson missing one
//   node scripts/courses/gen-quizzes.mjs start aniq-fikrlash  # one course
//   node scripts/courses/gen-quizzes.mjs start aniq-fikrlash --only=langar-effekti
//   node scripts/courses/gen-quizzes.mjs --force              # re-author existing ones
//   node scripts/courses/gen-quizzes.mjs --merge-only         # just fold JSON → curriculum
//
// Each quiz is written to its own file under src/data/courses/quizzes/, and
// curriculum.json is rebuilt from the whole directory at the end of every run.
// That split is what makes the job shardable: 342 lessons at ~1 CLI minute each
// is a working day sequentially, but N shards over disjoint `--only` lists
// cannot corrupt each other when the only thing each one writes is its own
// lesson file. (Writing curriculum.json per lesson would make the last shard to
// finish silently drop every quiz the others wrote.)
//
// The quiz must be answerable ONLY by someone who read the lesson. A question a
// competent IELTS candidate can answer cold is not a knowledge check — it is
// filler that trains nothing and lets a reader skip the body.
import fs from "node:fs";
import path from "node:path";
import { runCoursesCli, coursesCliName } from "./cli.mjs";
import { langDirective } from "./course-lang.mjs";
import { subjectFor } from "./subjects.mjs";

const root = process.cwd();
const CURRICULUM = path.join(root, "src/data/courses/curriculum.json");
const LESSONS_DIR = path.join(root, "src/data/courses/lessons");
const QUIZ_DIR = path.join(root, "src/data/courses/quizzes");

const TIMEOUT_MS = Number(process.env.COURSES_QUIZ_TIMEOUT_MS) || 240_000;
const QUESTIONS = Number(process.env.COURSES_QUIZ_QUESTIONS) || 4;

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const positional = argv.filter((a) => !a.startsWith("--"));
const onlySkill = positional[0]?.toLowerCase();
const onlyCourse = positional[1];
const onlyFlag = argv.find((a) => a.startsWith("--only="));
const onlyLessons = onlyFlag
  ? new Set(onlyFlag.slice("--only=".length).split(",").map((x) => x.trim()).filter(Boolean))
  : null;
const force = flag("force");
const dry = flag("dry-run") || flag("dry");
const mergeOnly = flag("merge-only");

const curriculum = JSON.parse(fs.readFileSync(CURRICULUM, "utf8"));

// ── validation ──────────────────────────────────────────────────────────────

// A question that says "according to the lesson" tests whether the reader
// remembers a document, not whether they understood the mechanism — and it
// reads as a comprehension check bolted onto teaching rather than part of it.
//
// Only phrases that can ONLY mean the lesson belong here. "The passage", "the
// text" and "the author" do not: in a Reading course they are the exam passage
// and its writer — the literal subject being taught — so banning them rejected
// four perfectly good `academic-reading-accelerator` quizzes in a row and sent
// the model into a retry it could not satisfy.
const META_REFS = [
  /\bthe lesson('s)?\b/i,
  /\bthis lesson\b/i,
  /\bas (described|explained|stated|mentioned) above\b/i,
  /\b(ushbu|shu) dars(da|ning|imizda)?\b/i,
  /\bdarsda (aytilishicha|keltirilganidek|ta'kidlanganidek)\b/i,
  /\byuqorida (aytilgan|keltirilgan)\b/i,
];

const BANNED = [
  "all of the above",
  "none of the above",
  "both a and b",
  "yuqoridagilarning barchasi",
  "barcha javoblar",
  "hech biri",
  "yuqoridagilarning hech biri",
];

// Enough Uzbek function words that a stray English question cannot score two.
// A model handed an English lesson body drifts back into English on the JSON
// even when the directive is three lines above it, and an English quiz under an
// Uzbek lesson is exactly the bug this run exists to fix.
const UZ_MARKERS = [
  "qaysi", "nima", "nima uchun", "qanday", "uchun", "bo'l", "kerak", "emas",
  "ushbu", "quyidagi", "berilgan", "javob", "to'g'ri", "noto'g'ri", "misol",
  "degan", "ya'ni", "ammo", "lekin", "chunki", "bilan", "haqida", "eng",
  "birinchi", "asosiy", "ma'no", "so'z", "matn", "talab", "holat", "sabab",
];

function looksUzbek(quiz) {
  const hay = JSON.stringify(quiz).toLowerCase();
  const hits = UZ_MARKERS.filter((w) => hay.includes(w)).length;
  return hits >= 4;
}

function validate(quiz, { lang }) {
  if (!Array.isArray(quiz)) throw new Error("not an array");
  if (quiz.length !== QUESTIONS) throw new Error(`want ${QUESTIONS} questions, got ${quiz.length}`);
  const seen = new Set();
  for (const [i, q] of quiz.entries()) {
    const at = `q${i + 1}`;
    if (typeof q.q !== "string" || q.q.trim().length < 15)
      throw new Error(`${at}: question missing or too short`);
    if (q.q.length > 260) throw new Error(`${at}: question too long (${q.q.length})`);
    const meta = META_REFS.find((re) => re.test(q.q));
    if (meta) throw new Error(`${at}: question refers to the lesson itself (${meta})`);
    if (!Array.isArray(q.choices) || q.choices.length !== 4)
      throw new Error(`${at}: need exactly 4 choices`);
    for (const c of q.choices) {
      if (typeof c !== "string" || !c.trim()) throw new Error(`${at}: empty choice`);
      if (c.length > 150) throw new Error(`${at}: choice too long (${c.length})`);
      if (/^\s*[A-D][).:]\s/.test(c)) throw new Error(`${at}: choice carries a letter prefix`);
      if (BANNED.some((b) => c.toLowerCase().includes(b)))
        throw new Error(`${at}: banned choice "${c.slice(0, 40)}"`);
    }
    if (new Set(q.choices.map((c) => c.trim().toLowerCase())).size !== 4)
      throw new Error(`${at}: duplicate choices`);
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3)
      throw new Error(`${at}: answer must be an integer 0-3`);
    if (typeof q.explanation !== "string" || q.explanation.trim().length < 20)
      throw new Error(`${at}: explanation missing or too short`);
    if (q.explanation.length > 320) throw new Error(`${at}: explanation too long`);
    const key = q.q.trim().toLowerCase();
    if (seen.has(key)) throw new Error(`${at}: duplicate question`);
    seen.add(key);
  }
  if (lang === "uz" && !looksUzbek(quiz))
    throw new Error("course is Uzbek but the quiz reads as English");
  return quiz.map((q) => ({
    q: q.q.trim(),
    choices: q.choices.map((c) => c.trim()),
    answer: q.answer,
    explanation: q.explanation.trim(),
  }));
}

// ── positional de-biasing ───────────────────────────────────────────────────

// Models park the correct answer in slot A far more often than chance, and a
// reader notices that long before they notice the teaching. Shuffle on a seed
// derived from the lesson coordinates so the same quiz always lands the same
// way — a re-merge must not silently reshuffle answers under a reader mid-course.
function seeded(str) {
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13; h >>>= 0;
    h ^= h >> 17;
    h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  };
}

function deshuffle(quiz, seed) {
  const rand = seeded(seed);
  return quiz.map((q, qi) => {
    const idx = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    void qi;
    return {
      ...q,
      choices: idx.map((i) => q.choices[i]),
      answer: idx.indexOf(q.answer),
    };
  });
}

// ── prompt ──────────────────────────────────────────────────────────────────

function buildPrompt({ skill, course, lesson, body, lang }) {
  const subject = subjectFor(course);
  return `${subject?.quiz?.author ?? "You are an IELTS teacher writing the knowledge check that closes ONE lesson in an IELTS prep app. The reader has just finished the lesson below and is about to be marked complete on it."}

LESSON
Skill: ${skill.title}
Course: ${course.title}
Lesson: ${lesson.title}
Focus: ${lesson.summary}

--- LESSON BODY (the only source you may test) ---
${body}
--- END LESSON BODY ---
${lang ? langDirective(lang) : ""}
WRITE ${QUESTIONS} MULTIPLE-CHOICE QUESTIONS.

WHAT MAKES A GOOD QUESTION HERE
- It is answerable ONLY by someone who read THIS lesson. ${subject?.quiz?.cold ?? "If a competent IELTS candidate who never opened the lesson could answer it from general knowledge, it is worthless — rewrite it."}
- It tests the lesson's actual teaching: the distinction it draws, the method it gives, the trap it names, the number or study it cites, the worked example it walks through.
- Prefer application over recall: put the reader in a small concrete situation from the lesson's own subject matter and ask what the lesson says to do.
- Spread the ${QUESTIONS} questions across DIFFERENT sections of the lesson. Do not test the same idea twice, and do not test only the opening.
- Distractors are the lesson's own named mistakes and near-misses — the confusion it warns about, stated confidently. Never a joke option, never an obviously absurd one, never one that is longer or more detailed than the rest (length gives the answer away).
- Exactly one option is defensibly correct on the lesson's own account.

HARD RULES
- Do not invent facts, numbers, studies or rules that are not in the lesson body. If the lesson does not say it, it cannot be tested.
- No "all of the above", no "none of the above", no "both A and B".
- Do not label the options with letters — the app numbers them.
- Do not refer to "the lesson", "the passage", "the text" or "the author" in the question. Ask about the subject itself.
- Question under 220 characters. Each option under 130 characters. Explanation under 280 characters, saying WHY the right answer is right (and, where it helps, why the tempting wrong one fails).
- Vary which position holds the correct answer.${lang ? "\n- Every question, every option and every explanation is written in the course language stated above, in the same register the lesson uses. Technical and exam terms keep their English spelling." : ""}

OUTPUT
Return ONLY a JSON array of ${QUESTIONS} objects, no prose before or after, no code fence:
[{"q": "...", "choices": ["...", "...", "...", "..."], "answer": 0, "explanation": "..."}]
"answer" is the 0-based index into "choices".`;
}

function extractJson(raw) {
  let s = raw.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  // Find each "[" and its OWN balanced "]", then parse that span — do not
  // anchor on indexOf("[") + lastIndexOf("]").
  //
  // The CLI wraps its answer in bracketed banners, and a real run lost a quiz to
  // each half of that assumption: a leading `[Generative…]` moves the start
  // inside the banner, and a trailing `[send feedback]` moves the end past the
  // array, so the naive span is `[{…}]\n\n[send feedback]` and never parses.
  // Retrying does not help — the banner is deterministic for a given lesson, so
  // that quiz stayed English through the run AND its retry.
  const matchingEnd = (from) => {
    let depth = 0;
    let inStr = false;
    for (let i = from; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        if (ch === "\\") i++;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === "[") depth++;
      else if (ch === "]" && --depth === 0) return i;
    }
    return -1;
  };

  let lastErr = null;
  for (let i = s.indexOf("["); i !== -1; i = s.indexOf("[", i + 1)) {
    const end = matchingEnd(i);
    if (end === -1) continue;
    try {
      const parsed = JSON.parse(s.slice(i, end + 1));
      // A banner like `[send feedback]` parses as neither — require the shape
      // we actually asked for, so we skip past it to the real array.
      if (Array.isArray(parsed) && parsed.length && typeof parsed[0] === "object" && parsed[0] !== null)
        return parsed;
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`no parseable JSON array in CLI response${lastErr ? ` (${lastErr.message.slice(0, 80)})` : ""}`);
}

// ── merge ───────────────────────────────────────────────────────────────────

function quizPath(skillKey, courseSlug, lessonSlug) {
  return path.join(QUIZ_DIR, skillKey, courseSlug, `${lessonSlug}.json`);
}

/** Rebuild curriculum.json from every quiz file on disk. Returns lessons filled. */
function merge() {
  let filled = 0;
  for (const s of curriculum.skills) {
    for (const c of s.courses) {
      for (const l of c.lessons) {
        const p = quizPath(s.key, c.slug, l.slug);
        if (!fs.existsSync(p)) continue;
        l.quiz = JSON.parse(fs.readFileSync(p, "utf8"));
        filled++;
      }
    }
  }
  if (!dry) fs.writeFileSync(CURRICULUM, JSON.stringify(curriculum, null, 2) + "\n");
  return filled;
}

if (mergeOnly) {
  const filled = merge();
  console.log(`${dry ? "[dry] " : ""}curriculum.json: ${filled} lesson quizzes merged`);
  process.exit(0);
}

// ── run ─────────────────────────────────────────────────────────────────────

const targets = [];
for (const s of curriculum.skills) {
  if (onlySkill && s.key !== onlySkill) continue;
  for (const c of s.courses) {
    if (onlyCourse && c.slug !== onlyCourse) continue;
    for (const l of c.lessons) {
      if (onlyLessons && !onlyLessons.has(l.slug)) continue;
      targets.push({ skill: s, course: c, lesson: l });
    }
  }
}

let made = 0, skipped = 0, failed = 0, done = 0;
const failures = [];

console.log(
  `Authoring knowledge checks via ${coursesCliName()} — ${targets.length} lesson(s), ${QUESTIONS} questions each` +
    `${force ? " (force: re-authoring existing)" : ""}`,
);

for (const { skill, course, lesson } of targets) {
  done++;
  const tag = `${skill.key}/${course.slug}/${lesson.slug}`;
  const out = quizPath(skill.key, course.slug, lesson.slug);
  if (!force && fs.existsSync(out)) {
    skipped++;
    console.log(`[${done}/${targets.length}] skip ${tag}`);
    continue;
  }
  const bodyPath = path.join(LESSONS_DIR, skill.key, course.slug, `${lesson.slug}.mdx`);
  if (!fs.existsSync(bodyPath)) {
    failed++;
    failures.push(`${tag}: no lesson body`);
    console.log(`[${done}/${targets.length}] FAIL ${tag}: no lesson body`);
    continue;
  }
  const body = fs.readFileSync(bodyPath, "utf8");
  const prompt = buildPrompt({ skill, course, lesson, body, lang: course.lang });

  let quiz = null, lastErr = null;
  // Two attempts: the second one is told what was wrong with the first. Most
  // failures are a single malformed field, and re-asking is cheaper than either
  // hand-repair or dropping the lesson out of the run.
  for (let attempt = 1; attempt <= 2 && !quiz; attempt++) {
    try {
      const ask =
        attempt === 1
          ? prompt
          : `${prompt}\n\nYour previous attempt was rejected: ${lastErr}. Return the corrected JSON array only.`;
      quiz = validate(extractJson(runCoursesCli(ask, { timeoutMs: TIMEOUT_MS })), {
        lang: course.lang,
      });
    } catch (e) {
      lastErr = String(e.message).slice(0, 160);
      if (attempt === 2) break;
      console.log(`[${done}/${targets.length}] retry ${tag}: ${lastErr}`);
    }
  }

  if (!quiz) {
    failed++;
    failures.push(`${tag}: ${lastErr}`);
    console.log(`[${done}/${targets.length}] FAIL ${tag}: ${lastErr}`);
    continue;
  }

  quiz = deshuffle(quiz, tag);
  if (!dry) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(quiz, null, 2) + "\n");
  }
  made++;
  console.log(`[${done}/${targets.length}] ok   ${tag} (${quiz.length}q)`);
}

const filled = merge();
console.log(
  `\nDONE made=${made} skipped=${skipped} failed=${failed} — curriculum.json now carries ${filled}/${curriculum.skills.reduce((a, s) => a + s.courses.reduce((b, c) => b + c.lessons.length, 0), 0)} quizzes`,
);
if (failures.length) {
  console.log("\nFailures:");
  for (const f of failures) console.log(`  ${f}`);
}
