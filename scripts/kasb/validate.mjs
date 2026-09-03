// Gate on a field's researched answers before they ship.
//
// The failures this catches are not invention — a model handed a dossier
// rarely makes up an institution — they are the quieter ones:
//
//   **Sharpening.** A tuition range of EUR 726-2,600 written as EUR 700-2,500,
//   a 34.7% rate written as 35%, a 2023/24 figure relabelled 2025/26. The
//   prose reads identically either way, and a reader who opens the register
//   finds a different number and stops believing the page. So every number in
//   an answer must appear in that job's own dossier, digit for digit.
//
//   **Invented addresses.** A job board or a university programme that sounds
//   right and does not exist is the single most costly thing this product can
//   print, because a seventeen-year-old will act on it. Every domain named in
//   an answer must appear in the dossier.
//
//   **Translation, not writing.** The English is meant to be a second reading,
//   not a gloss — the reader is practising for IELTS. An English answer that
//   matches the Uzbek word count to within a hair, or that is byte-identical,
//   is the tell.
//
// Usage: node scripts/kasb/validate.mjs <field> [--verbose]
import { contentFile, dossierFor, loadField, parseArgs, readJson, sourcesFile } from "./plan.mjs";

const { field, verbose } = parseArgs(process.argv.slice(2));
if (!field) {
  console.error("usage: node scripts/kasb/validate.mjs <field> [--verbose]");
  process.exit(1);
}

const KEYS = ["day", "aiRisk", "need", "study", "fromUz", "findWork", "englishNote", "time"];
/**
 * Words per language. `study` names institutions and needs the room.
 *
 * Both caps here were raised once, and both times for the same reason rather
 * than to make a red check go green: the honest answer needed the room, which
 * was verified by reading it before the line moved.
 *
 * `time` is a table cell, so it is capped hard — but at 20, not the 12 this
 * started at. Twelve was calibrated on IT, where "~10 oy" is the whole answer.
 * In a licensed or academic field the honest answer is a chain: "4 years
 * Bachelor + 2 years Master + 3 years PhD". Forcing that under twelve words
 * does not tighten it, it makes it drop a stage — and a reader who plans
 * around a career-map cell that quietly omitted the PhD has been misled by the
 * budget rather than by the research.
 *
 * `study` sits at 360 for the same reason. A senior role can have four Uzbek
 * feeder programmes with day/evening/distance contract rates and five
 * destinations with tuition, plus the recognition procedure — the agency-head
 * answer that forced this carries twelve currency figures in 340 words, one
 * fact per clause. At 320 it has to drop a university or a fee, and the
 * shorter answer is the less useful one. If an answer is over 360 it is
 * genuinely padded; check the figure density before touching this again.
 */
const MAX_WORDS = { study: 360, time: 20, default: 220 };

/**
 * Numbers written as words, which is a hole in the check below rather than a
 * style complaint.
 *
 * `numbersIn` finds figures by looking for digits, and it only cares about
 * numbers of three digits or more (plus anything with a percent sign). So an
 * answer that says "one hundred twenty credits" or "thirty nine thousand two
 * hundred pounds" contains, as far as every other test here is concerned, no
 * numbers at all — the fee is never compared against the dossier, and the one
 * test that catches a figure quietly drifting is switched off for that
 * sentence. A field passed clean this way: sixteen jobs, zero number problems
 * reported, and one answer spending a fifth of its word budget spelling digits.
 *
 * Two shapes are flagged and no others. **A compound** — two number words in a
 * row — because that is how a large number or a year gets said aloud ("twenty
 * twenty five", "one hundred twenty"), and no ordinary sentence needs one. And
 * **a number word on a percentage**, because percentages are checked at any
 * size.
 *
 * A single number word is deliberately allowed. "one year" and "bir yil" are
 * how people write, they hide nothing — a one-digit number is below the check's
 * own floor — and flagging them would bury the two shapes that matter under
 * dozens that do not, which is how a check stops being read.
 */
const NUM_WORD =
  "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|" +
  "sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|" +
  "hundred|thousand|million|bir|ikki|uch|to'rt|besh|olti|yetti|sakkiz|to'qqiz|o'n|yigirma|" +
  "o'ttiz|qirq|ellik|oltmish|yetmish|sakson|to'qson|yuz|ming|million";
const SPELLED_COMPOUND = new RegExp(`\\b(${NUM_WORD})[- ]?(and[- ])?(${NUM_WORD})\\b`, "i");
const SPELLED_PERCENT = new RegExp(`\\b(${NUM_WORD})[- ](per ?cent|foiz)\\b`, "i");

/** The first spelled-out number in a text, or null. */
function spelledNumber(text) {
  return (text.match(SPELLED_COMPOUND) || text.match(SPELLED_PERCENT) || [null])[0];
}
const MIN_WORDS = { time: 1, default: 25 };

/**
 * The one answer allowed to be a single sentence.
 *
 * Some occupations have no exposure index at all — a job the classifications
 * never gave its own unit group, so the ILO and OECD tables simply do not cover
 * it. The dossier says so, and the honest answer is one line saying so too. A
 * 25-word floor on that is a rule that asks the writer to pad the only answer
 * on the page whose whole value is that it does not speculate, and padding it
 * is how "no index exists" turns into a paragraph that sounds like a finding.
 */
const NULL_EXPOSURE = /topilmadi|no occupation-level exposure index found/i;

const map = loadField(field);
const content = readJson(contentFile(field), { jobs: {} });
const sources = readJson(sourcesFile(field), { jobs: {} });
const ids = new Set(map.jobs.map((j) => j.id));

const problems = [];
const fail = (job, msg) => problems.push(`${job}: ${msg}`);

const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Numbers worth checking. Bare years and one/two-digit counts are excluded:
 * a 2,000-word dossier contains nearly every small number by accident, and
 * "3 yil" is the writer's arithmetic, not a claim about a source.
 */
function numbersIn(text) {
  const found = new Set();
  for (const m of text.matchAll(/\d[\d.,]*\s*%?/g)) {
    const raw = m[0].trim();
    const digits = raw.replace(/\D/g, "");
    if (!digits) continue;
    if (/^(19|20)\d{2}$/.test(digits) && !/[%.,]/.test(raw)) continue;
    if (digits.length < 3 && !raw.includes("%")) continue;
    found.add(digits);
  }
  return [...found];
}

/**
 * Spelled-out numbers in a *dossier*, turned into digits for matching.
 *
 * The answer is required to write "120 credits". Some dossiers say "one
 * hundred twenty credits", because the CLI that researched them spells numbers
 * out. Matching digits against words then reports the correctly-quoted answer
 * as an invention — the exact false accusation the Uzbek-suffix handling below
 * exists to prevent, and a worse one, because "states a number its dossier does
 * not" is the most serious thing this file can say.
 *
 * So the haystack is widened, never the answer's claim: every run of number
 * words in the dossier is also indexed as its digits. Nothing is weakened by
 * this — a number genuinely absent from the dossier in either form is still
 * caught.
 */
const NUM_VALUE = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const NUM_SCALE = { hundred: 100, thousand: 1000, million: 1000000, billion: 1000000000 };

/** Every number a run of number words could mean, as digit strings. */
function spelledNumbersAsDigits(text) {
  const out = new Set();
  const words = String(text).toLowerCase().split(/[^a-z]+/);
  let run = [];
  const flush = () => {
    if (!run.length) return;
    // Only the arithmetic reading is added. Concatenating the digits instead
    // ("twenty twenty five" as 20205) was tried and dropped: it produced values
    // no one wrote, and a junk number in the haystack can only ever hide a real
    // fabrication. Years said aloud are the case it would have covered, and
    // `numbersIn` skips bare years anyway.
    let total = 0;
    let current = 0;
    for (const w of run) {
      if (w in NUM_VALUE) {
        current += NUM_VALUE[w];
      } else if (w in NUM_SCALE) {
        const scale = NUM_SCALE[w];
        if (scale === 100) current = (current || 1) * 100;
        else {
          total += (current || 1) * scale;
          current = 0;
        }
      }
    }
    const value = total + current;
    if (value) out.add(String(value));
    run = [];
  };
  for (const w of words) {
    if (w in NUM_VALUE || w in NUM_SCALE) run.push(w);
    else flush();
  }
  flush();
  return [...out];
}

const TLD = "com|org|net|uz|edu|gov|io|co|de|nl|eu|int|ac|ie|fr|it|jp|kr|cn|info|jobs|careers";

/**
 * Uzbek case and possessive endings, which attach straight onto a domain.
 *
 * "hh.uzda" is not a website, it is `hh.uz` in the locative — Uzbek
 * agglutinates onto foreign nouns without a hyphen or apostrophe. Without this
 * list every Uzbek sentence that says "on hh.uz" or "from Upwork.com" was
 * reported as naming a site its dossier does not contain, which is a false
 * accusation of the exact thing this check exists to catch. Ordered longest
 * first so "ning" is stripped before "ni".
 */
const UZ_SUFFIX = /(larida|lardan|dagilar|sidagi|nikidan|gacha|dagi|ning|lari|dan|day|deb|ida|iga|ini|sida|siga|lar|da|ga|ka|ni|si|i)$/;

/**
 * Domains an answer names. A site is an address the reader will type, so an
 * invented one is the most costly thing here — but the check has to survive
 * Uzbek morphology, or it cries wolf on every correct sentence.
 */
function domainsIn(text) {
  const found = new Set();
  for (const m of text.matchAll(new RegExp(`\\b([a-z0-9-]+(?:\\.[a-z0-9-]+)+)\\b`, "gi"))) {
    let d = m[1].toLowerCase();
    // Skip decimals ("6.5") and sentence-end artefacts.
    if (/^\d+(\.\d+)*$/.test(d)) continue;
    if (!new RegExp(`\\.(${TLD})`).test(d)) continue;
    // Trim one Uzbek ending sitting past the TLD: hh.uzda -> hh.uz.
    const past = d.match(new RegExp(`^(.*\\.(?:${TLD}))([a-z]{1,6})$`));
    if (past && UZ_SUFFIX.test(past[2])) d = past[1];
    found.add(d);
  }
  return [...found];
}

for (const jobId of Object.keys(content.jobs ?? {})) {
  if (!ids.has(jobId)) {
    fail(jobId, "content names a job that is not on the map");
    continue;
  }
  const answers = content.jobs[jobId];
  const dossier = dossierFor(field, jobId);
  const haystack = dossier
    ? norm(dossier).replace(/[.,\s]/g, "") + spelledNumbersAsDigits(dossier).join(" ")
    : "";
  const haystackRaw = dossier ? norm(dossier) : "";
  if (!dossier) fail(jobId, "answers exist with no dossier behind them");

  for (const key of KEYS) {
    const a = answers[key];
    if (!a) {
      fail(jobId, `missing "${key}"`);
      continue;
    }
    for (const lang of ["uz", "en"]) {
      const text = String(a[lang] || "").trim();
      if (!text) {
        fail(jobId, `"${key}" has no ${lang}`);
        continue;
      }
      const n = words(text);
      const max = MAX_WORDS[key] ?? MAX_WORDS.default;
      const min = MIN_WORDS[key] ?? MIN_WORDS.default;
      if (n > max) fail(jobId, `"${key}".${lang} is ${n} words (max ${max})`);
      if (n < min && !(key === "aiRisk" && NULL_EXPOSURE.test(text)))
        fail(jobId, `"${key}".${lang} is ${n} words (min ${min})`);
      if (/^#|^\s*[-*]\s|\*\*/m.test(text)) fail(jobId, `"${key}".${lang} contains markdown`);
      if (/[$€£¥₩](?=\s*\d)/.test(text))
        fail(jobId, `"${key}".${lang} uses a bare currency symbol — write "USD 4,200"`);
      const spelled = spelledNumber(text);
      if (spelled)
        fail(
          jobId,
          `"${key}".${lang} spells a number out ("${spelled}") — write it in digits, ` +
            `or the number check below never sees it`,
        );

      if (!dossier) continue;
      for (const num of numbersIn(text)) {
        if (!haystack.includes(num))
          fail(jobId, `"${key}".${lang} states ${num}, which its dossier does not`);
      }
      for (const dom of domainsIn(text)) {
        if (!haystackRaw.includes(dom))
          fail(jobId, `"${key}".${lang} names ${dom}, which its dossier does not`);
      }
    }
    if (a.uz && a.en && a.uz.trim() === a.en.trim())
      fail(jobId, `"${key}" is the same string in both languages`);
  }

  const cites = sources.jobs?.[jobId] ?? [];
  if (!cites.length) fail(jobId, "no sources — run kasb:sources");
  for (const c of cites) {
    if (c.jobId && c.jobId !== jobId) fail(jobId, `a source is tagged jobId=${c.jobId}`);
    if (!c.authors) fail(jobId, "a source has no organisation");
  }
}

/**
 * A job on the map with no answers is a problem, not a silence.
 *
 * This check used to score only what had been written, so a field where every
 * single job failed to generate reported "0/16 researched, 0 problems" and
 * exited 0 — a green light for an empty field. That is worse than a missing
 * check, because a runner (and a person) reads the exit code and moves on. It
 * happened for real: five fields were reported finished when the research CLI
 * had run out of quota and written nothing at all.
 *
 * So coverage is part of the verdict. Incomplete is not clean.
 */
for (const job of map.jobs) {
  if (!content.jobs?.[job.id]) fail(job.id, "not researched yet — run kasb:answers");
}

const done = Object.keys(content.jobs ?? {}).length;
console.log(
  `kasb/${field}: ${done}/${map.jobs.length} job(s) researched, ${problems.length} problem(s)`,
);
if (problems.length) {
  const show = verbose ? problems : problems.slice(0, 40);
  for (const p of show) console.error(`  ${p}`);
  if (show.length < problems.length)
    console.error(`  … and ${problems.length - show.length} more (--verbose)`);
  process.exit(1);
}
