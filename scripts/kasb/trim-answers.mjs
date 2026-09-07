// Bring over-long answers back inside their word bands, without touching a
// number, a domain or a claim.
//
//   npm run kasb:trim -- tarjimon            every over-long answer in the field
//   npm run kasb:trim -- tarjimon --only=tarj-gid
//   npm run kasb:trim -- tarjimon --dry-run  list what is over, change nothing
//
// Why this is its own step rather than a fix inside `kasb:answers`.
//
// The obvious repair is `kasb:answers --force` on the offending job, and it is
// the wrong one twice. It rewrites all eight answers from the dossier, so seven
// correct answers are re-rolled to shorten one — and a re-roll lands different
// numbers off the same dossier often enough that the job then needs its sources
// re-lifted too. It also does not converge: the generator has no length gate,
// which is why these are over in the first place, so forcing it is a coin flip
// on the one property being fixed.
//
// So this asks a different, much smaller question — "say this again, shorter" —
// against the answer itself rather than the dossier, and it asks it only of the
// halves that are actually over. The dossier still decides what is true; this
// step is not allowed to add anything to it.
//
// The bands are `validate.mjs`'s, imported rather than copied, because a second
// copy of "study may reach 360" is exactly the drift this repo keeps testing
// against — a trim pass targeting 320 against a validator allowing 360 would
// quietly rewrite answers that were already fine.
import { cliName, createBreaker, isQuotaError, otherCli, runCli } from "./cli.mjs";
import { MAX_WORDS, countWords } from "./bands.mjs";
import { contentFile, extractJson, parseArgs, readJson, writeJson } from "./plan.mjs";

const { field, only, dryRun, fallback } = parseArgs(process.argv.slice(2));
if (!field) {
  console.error("usage: npm run kasb:trim -- <field> [--only=…] [--dry-run] [--fallback]");
  process.exit(1);
}

const LANGS = { uz: "Uzbek", en: "English" };

/**
 * The trim prompt.
 *
 * Deliberately narrow. It is shown one answer, told its target, and forbidden
 * everything else — because the failure mode of "shorten this" against a
 * researched paragraph is not that it stays long, it is that the model tidies
 * a figure on the way past. `EUR 726` becomes `about EUR 700`, `2023/24`
 * becomes `recent`, and the answer still validates against `MAX_WORDS` while
 * failing the check that actually matters: every number in an answer appears in
 * the dossier digit for digit.
 *
 * Cutting whole clauses is therefore named as the method, and rewording as the
 * thing to avoid: a sentence that is dropped takes its numbers with it and
 * stays honest, where a sentence that is compressed is where a figure gets
 * rounded.
 */
function prompt(job, key, lang, text, max) {
  const n = countWords(text);
  return `Shorten one answer on a career-guidance page. It is ${n} words and must be at most ${max}.

The job is "${job}". The answer is the "${key}" answer, in ${LANGS[lang]}.

Rules, in order of importance:
- Every number, currency figure, year, percentage, score and date that survives must be written
  EXACTLY as it is now — same digits, same currency code, same 2023/24-style year. Do not round
  USD 4,250 to USD 4,000, do not turn 34.7% into "about a third", do not relabel a year.
- Every domain name and institution name that survives must be spelled exactly as it is now.
- Cut whole clauses and whole sentences. Do not compress a sentence by rewording it — that is
  where a figure gets rounded. Prefer dropping the least load-bearing example, the repeated
  point, and the sentence that restates the one before it.
- Add nothing. No new fact, no new number, no new institution, no summary sentence, no
  encouragement. If it is not in the text below it does not go in.
- Keep the ${LANGS[lang]}, the register, the paragraph breaks (a blank line between paragraphs),
  and the order of what remains. No markdown, no headings, no bullets.
- Keep the first sentence's job: this answer still has to answer the same question.

Return JSON only, exactly: {"text": "..."}

THE ANSWER:
${text}`;
}

const content = readJson(contentFile(field), { field, jobs: {} });
const over = [];
for (const [jobId, answers] of Object.entries(content.jobs || {})) {
  if (only && !only.has(jobId)) continue;
  for (const [key, value] of Object.entries(answers || {})) {
    const max = MAX_WORDS[key] ?? MAX_WORDS.default;
    for (const lang of ["uz", "en"]) {
      const text = value?.[lang];
      if (typeof text !== "string") continue;
      const n = countWords(text);
      if (n > max) over.push({ jobId, key, lang, text, n, max });
    }
  }
}

if (!over.length) {
  console.log(`kasb/${field}: nothing over its band.`);
  process.exit(0);
}

console.log(
  `kasb/${field}: ${over.length} answer(s) over band${dryRun ? " (dry run)" : ` via ${cliName()}`}…`,
);
if (dryRun) {
  for (const o of over) console.log(`  ${o.jobId}: "${o.key}".${o.lang} ${o.n} → ${o.max}`);
  process.exit(0);
}

const breaker = createBreaker();
let fixed = 0;
let stopped = false;

for (const [i, o] of over.entries()) {
  const label = `[${i + 1}/${over.length}] ${o.jobId} "${o.key}".${o.lang} ${o.n}→${o.max}`;
  const ask = prompt(o.jobId, o.key, o.lang, o.text, o.max);
  let text = null;
  let err = null;

  // The primary CLI gets three goes before the ring, which is the opposite of
  // what the generators do and right for a different reason. A dossier that
  // failed failed at browsing, and asking the same CLI again mostly buys the
  // same failure — so `--fallback` there means "try a different account". A
  // trim is a single sampled paragraph judged against a hard threshold, and
  // "357 words when 360 was asked for" is a coin landing the wrong way, not a
  // sick CLI: the same CLI, asked again, is the cheapest fix there is.
  //
  // Falling to the ring first also actively hurt. On the run that prompted
  // this, every first attempt was agy overshooting by a few words and every
  // reported failure was `cursor: Named models unavailable` — a dead CLI's
  // error buried the real reason and tripped the breaker three answers in,
  // with agy healthy the whole time.
  const attempts = [
    ...Array(3).fill(cliName()),
    // `otherCli` returns null once every other CLI in the ring has been struck
    // off, and `runCli(…, {cli: null})` would silently run the default again.
    ...(fallback ? [otherCli(cliName())].filter(Boolean) : []),
  ];
  for (const cli of attempts) {
    try {
      const parsed = extractJson(runCli(ask, { timeoutMs: 300_000, cli }));
      const candidate = String(parsed?.text || "").trim();
      // A trim that came back longer, empty, or that changed a number is not a
      // trim. Rejecting here rather than writing and letting `kasb:validate`
      // catch it keeps the bad version out of the file entirely — the whole
      // point of this step is that the file only ever moves toward valid.
      if (!candidate) throw new Error("no text");
      const got = countWords(candidate);
      if (got > o.max) throw new Error(`still ${got} words`);
      const lost = numbersChanged(o.text, candidate);
      if (lost) throw new Error(`rewrote a figure: ${lost}`);
      text = candidate;
      break;
    } catch (e) {
      err = e;
      // A cap fails every remaining attempt in milliseconds; there is nothing
      // to be gained by spending the other two on it.
      if (isQuotaError(String(e.message))) break;
    }
  }
  if (!text) {
    console.log(`${label} — FAILED: ${err?.message ?? "no output"}`);
    if (breaker.fail(err)) {
      console.error(`\nstopping: ${breaker.reason}`);
      stopped = true;
      break;
    }
    continue;
  }
  breaker.ok();
  content.jobs[o.jobId][o.key][o.lang] = text;
  fixed += 1;
  console.log(`${label} — now ${countWords(text)}`);
}

/**
 * A figure the trim changed rather than dropped, or null.
 *
 * Dropping a sentence is allowed and takes its numbers with it, so a number
 * that simply disappeared is fine. What is not fine is a number that came back
 * *different* — that is the rounding this prompt spends most of its words
 * forbidding, and it is invisible afterwards because the prose still reads
 * well. So the test is one-directional: every number in the new text must have
 * been in the old one.
 */
function numbersChanged(before, after) {
  const nums = (s) => String(s).match(/\d[\d.,/]*/g) ?? [];
  const had = new Set(nums(before));
  for (const n of nums(after)) if (!had.has(n)) return n;
  return null;
}

if (fixed) writeJson(contentFile(field), content);
console.log(
  `${fixed}/${over.length} trimmed — ${fixed ? `wrote ${contentFile(field)}` : "no changes"}`,
);
process.exit(stopped ? 2 : 0);
