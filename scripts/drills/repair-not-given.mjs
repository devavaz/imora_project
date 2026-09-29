/**
 * Give True/False/Not Given and Yes/No/Not Given drills the NOT GIVEN
 * statements a real paper has, written the way a real paper writes them.
 *
 *   node scripts/drills/repair-not-given.mjs            # dry run (default)
 *   node scripts/drills/repair-not-given.mjs --write
 *   node scripts/drills/repair-not-given.mjs --write --skip=<drill-id>:Q3,<drill-id>:Q5
 *   node scripts/drills/repair-not-given.mjs --screen      # also judge-screen for easy ones
 *
 * Two defects, one fix:
 *
 *  - Too few. In the 137 TFNG/YNGN groups of the Cambridge books under
 *    src/data/cambridge/books, NOT GIVEN is 26–27% of answers and only 5
 *    groups lack one. The reading corpus had 17–21%, and 28 drills had none —
 *    the judgement the type exists to test was simply absent from them.
 *  - Too easy. Some that existed were unrelated to the passage ("AlphaFold3 was
 *    funded by pharmaceutical companies" over a passage that never mentions
 *    money), which a candidate rules NOT GIVEN without reading closely. A real
 *    one is a near miss: it talks about something the passage discusses and
 *    adds what the passage never says.
 *
 * Each drill is brought to round(27% of its statements), at least one. The
 * statements converted are taken from whichever of TRUE/FALSE (YES/NO) is most
 * represented, so the other two verdicts stay balanced. Unrelated NOT GIVENs
 * (under a quarter of their content words appear anywhere in the passage) are
 * rewritten as near misses.
 *
 * A new statement is written only if:
 *  - its "evidence" — the line it comes closest to, which review highlights —
 *    is a verbatim quote from the passage;
 *  - it shares vocabulary with that line (a near miss, not a new topic);
 *  - a blind judge, which sees the passage and the statement but no key,
 *    returns NOT GIVEN.
 *
 * `--screen` catches the easy ones word overlap cannot. "Auroras on Jupiter
 * are much larger than those on Earth" reuses the passage's words around a
 * subject it never names, so it clears the 25% bar and is still dismissed on
 * sight. A screen reads each passage with its NOT GIVEN statements and flags
 * any whose main subject or claim lies outside it; those are rewritten too.
 *
 * Each statement is also assigned a KIND, in rotation. Asked only for "a near
 * miss", the model wrote a comparison ("X matters more than Y" over a line
 * that lists X and Y) 82% of the time — itself a pattern a candidate learns.
 * In the Cambridge books 27% of NOT GIVEN statements compare or rank, so one
 * in four here is a comparison and the rest must not be: a statement that
 * compares when it was not asked to is rejected.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";
import { askJson, pool } from "../lib/agy-json.mjs";

const write = process.argv.includes("--write");
const screen = process.argv.includes("--screen");
const SHARE = 0.27;
// Statements a human reviewer rejected after reading the dry run.
const skip = new Set(
  (process.argv.find((a) => a.startsWith("--skip="))?.slice(7) ?? "").split(",").filter(Boolean),
);

const STOP = new Set(
  "that this with from have were which their there been they will would about into more than also such these those other when what some only most many much very because being does".split(
    " ",
  ),
);
const stems = (s) =>
  new Set(
    (String(s).toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 5)),
  );
const norm = (s) =>
  String(s ?? "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
const paragraphs = (doc) => doc.data?.passage?.paragraphs ?? [];
const passageText = (doc) => paragraphs(doc).map((p) => (p.label ? `${p.label}. ` : "") + (p.text ?? "")).join("\n\n");

const COMPARES = /\b(more|less|fewer|greater|than|most|least|main|mainly|primary|primarily|best|worst|biggest|largest|highest|lowest|important)\b/i;

const KINDS = [
  {
    key: "detail",
    ask: "an ADDED SPECIFIC DETAIL: a number, date, duration, place, person or group that the passage never gives for this thing",
  },
  {
    key: "cause",
    ask: "a CAUSE or PURPOSE: it says WHY something happens or what it is FOR, where the passage gives no reason",
  },
  {
    key: "consequence",
    ask: "a CONSEQUENCE or LATER DEVELOPMENT: something that followed from, or happened after, what the passage describes, which the passage never mentions",
  },
  {
    key: "comparison",
    ask: "a COMPARISON or RANKING between two things the passage mentions but never weighs against each other",
  },
];

const VERDICTS = {
  true_false_not_given: { yes: "TRUE", no: "FALSE", about: "the INFORMATION in the passage" },
  yes_no_not_given: { yes: "YES", no: "NO", about: "the VIEWS or CLAIMS of the writer" },
};

// ── plan the changes per drill ───────────────────────────────────────────────
const rows = (await neonReadingDrillDocs()).filter((r) => VERDICTS[r.group.type]);

// Optional screen: which existing NOT GIVENs can be dismissed without reading.
const easy = new Set();
if (screen) {
  const withNG = rows.filter((r) =>
    (r.group.items ?? []).some((it) => /NOT GIVEN/i.test(String(r.answers[String(it.number)]))),
  );
  const screened = await pool(
    withNG,
    6,
    (r) =>
      askJson(
        "not-given-screen",
        `These are the NOT GIVEN statements of an IELTS Reading question set, with their passage.

A good NOT GIVEN statement is a NEAR MISS: its subject is something the passage discusses, and it adds a detail, cause, consequence or comparison the passage never settles, so only careful reading shows it is NOT GIVEN.
A bad one is OFF-TOPIC: its main subject, place, person or claim is not in the passage at all (e.g. "Auroras on Jupiter are larger" over a passage that never mentions Jupiter; "It was named by a Roman explorer" over a passage with no naming history). A candidate dismisses it without reading closely.

PASSAGE:
${passageText(r.doc)}

STATEMENTS:
${(r.group.items ?? [])
  .filter((it) => /NOT GIVEN/i.test(String(r.answers[String(it.number)])))
  .map((it) => `${it.number}. ${it.prompt}`)
  .join("\n")}

List the numbers of the OFF-TOPIC statements only (an empty list if all are near misses).
Reply with JSON only: {"offTopic":[numbers]}`,
        { validate: (x) => (Array.isArray(x?.offTopic) ? null : "no offTopic list") },
      ),
    { label: "screened", partial: true },
  );
  withNG.forEach((r, i) => {
    for (const n of screened[i]?.offTopic ?? []) easy.add(`${r.id}:${Number(n)}`);
  });
  console.log(`screen: ${easy.size} off-topic NOT GIVEN(s) in ${withNG.length} drill(s)`);
}
const jobs = [];
for (const r of rows) {
  const V = VERDICTS[r.group.type];
  const items = r.group.items ?? [];
  const verdict = (it) => String(r.answers[String(it.number)] ?? "").toUpperCase();
  const body = stems(paragraphs(r.doc).map((p) => p.text).join(" "));

  const unrelated = items.filter((it) => {
    if (verdict(it) !== "NOT GIVEN") return false;
    if (easy.has(`${r.id}:${it.number}`)) return true;
    const w = stems(it.prompt ?? "");
    return w.size && [...w].filter((x) => body.has(x)).length / w.size <= 0.25;
  });
  const haveNG = items.filter((it) => verdict(it) === "NOT GIVEN").length;
  const want = Math.max(1, Math.round(items.length * SHARE));

  const convert = [];
  for (let k = haveNG; k < want; k++) {
    // Take from the larger of the two other verdicts, never leaving one empty.
    const pick = (v) => items.filter((it) => verdict(it) === v && !convert.includes(it));
    const [yes, no] = [pick(V.yes), pick(V.no)];
    const from = yes.length >= no.length ? yes : no;
    if (from.length <= 1) break;
    // The middle of the run, so the order of the remaining verdicts still varies.
    convert.push(from[Math.floor(from.length / 2)]);
  }
  for (const it of [...unrelated, ...convert]) {
    const kind = KINDS[jobs.length % KINDS.length];
    jobs.push({ r, item: it, why: unrelated.includes(it) ? "unrelated" : "convert", V, kind });
  }
}
console.log(
  `${jobs.filter((j) => j.why === "convert").length} statement(s) to convert to NOT GIVEN, ` +
    `${jobs.filter((j) => j.why === "unrelated").length} unrelated NOT GIVEN(s) to rewrite`,
);

// ── author, then judge blind ─────────────────────────────────────────────────
function authorPrompt(j) {
  const items = j.r.group.items;
  const idx = items.indexOf(j.item);
  const nb = (k) => items[k]?.prompt ?? "(none)";
  return `You are writing one statement for an IELTS Academic Reading question.
The candidate judges each statement against ${j.V.about}: ${j.V.yes}, ${j.V.no}, or NOT GIVEN.

Write a NOT GIVEN statement that is a NEAR MISS, the way real IELTS papers write them:
- it is about a specific thing the passage DOES discuss, using the passage's own topic words;
- it adds something the passage never settles. Make it ${j.kind.ask};
${j.kind.key === "comparison" ? "" : "- it must NOT compare or rank anything: no \"more\", \"less\", \"than\", \"most\", \"main\", \"primary\", \"best\" or \"important\";\n"}- a careless reader might think the passage says it, but a careful reader finds the passage neither confirms nor contradicts it;
- it must NOT be contradicted by the passage (that would make it ${j.V.no}) and NOT be implied by it (that would make it ${j.V.yes});
- it must not bring in a new subject the passage never mentions.

It replaces statement ${idx + 1} below, and questions follow the passage's order, so it must concern the part of the passage BETWEEN the statements before and after it.

Statement before: ${nb(idx - 1)}
Statement being replaced: ${j.item.prompt}
Statement after: ${nb(idx + 1)}

Also give "evidence": the ONE sentence from the passage the statement comes closest to, copied EXACTLY.

PASSAGE:
${passageText(j.r.doc)}

Reply with JSON only: {"statement":"…","evidence":"…"}`;
}

function judgePrompt(j, statement) {
  return `Judge this statement against ${j.V.about} in the passage, using IELTS rules:
${j.V.yes} = the passage says or clearly implies it.
${j.V.no} = the passage contradicts it.
NOT GIVEN = the passage neither confirms nor contradicts it.

PASSAGE:
${passageText(j.r.doc)}

STATEMENT: ${statement}

Reply with JSON only: {"verdict":"${j.V.yes}"|"${j.V.no}"|"NOT GIVEN"}`;
}

const results = await pool(
  jobs,
  6,
  async (j) => {
    const a = await askJson("not-given", authorPrompt(j), {
      validate: (x) => (x?.statement && x?.evidence ? null : "missing statement or evidence"),
    });
    if (j.kind.key !== "comparison" && COMPARES.test(a.statement)) {
      return { j, a, problem: `asked for a ${j.kind.key}, wrote a comparison` };
    }
    const body = norm(paragraphs(j.r.doc).map((p) => p.text).join(" "));
    if (!body.includes(norm(a.evidence))) return { j, a, problem: "evidence not verbatim in the passage" };
    const shared = [...stems(a.statement)].filter((w) => stems(a.evidence).has(w));
    if (shared.length < 2) return { j, a, problem: "not a near miss — shares under two words with its evidence" };
    const v = await askJson("not-given-judge", judgePrompt(j, a.statement), {
      validate: (x) => (typeof x?.verdict === "string" ? null : "no verdict"),
    });
    if (String(v.verdict).toUpperCase() !== "NOT GIVEN") {
      return { j, a, problem: `blind judge says ${v.verdict}` };
    }
    return { j, a };
  },
  { label: "written" },
);

const good = [];
for (const res of results) {
  if (res.error) {
    console.log(`  ✗ ${res.error}`);
    continue;
  }
  const { j, a, problem } = res;
  const tag = `${j.r.id} Q${j.item.number} (${j.why} → ${j.kind.key}, was ${j.r.answers[String(j.item.number)]})`;
  if (problem) {
    console.log(`  ✗ ${tag}: ${problem}\n      "${a.statement}"`);
    continue;
  }
  if (skip.has(`${j.r.id}:Q${j.item.number}`)) {
    console.log(`  – ${tag}: skipped by reviewer`);
    continue;
  }
  good.push(res);
  console.log(`  ✓ ${tag}\n      was: ${j.item.prompt}\n      now: ${a.statement}\n      near: ${a.evidence}`);
}
console.log(`\n${good.length} of ${jobs.length} pass every gate`);
const compared = good.filter(({ a }) => COMPARES.test(a.statement)).length;
console.log(`comparisons: ${compared}/${good.length} (Cambridge NOT GIVEN: 27%)`);

if (!write) {
  console.log("dry run — pass --write to apply");
  process.exit(0);
}

const byRow = new Map();
for (const { j, a } of good) {
  const e = byRow.get(j.r.rowId) ?? {
    r: j.r,
    group: structuredClone(j.r.group),
    answers: { ...j.r.answers },
  };
  const it = e.group.items.find((x) => x.number === j.item.number);
  // The passage's own spelling of the quote, so the highlight cannot miss on
  // a curly quote; norm() swaps characters one for one once whitespace is
  // collapsed, so an index into norm(flat) is an index into flat.
  const flat = paragraphs(j.r.doc).map((p) => p.text).join(" ").replace(/\s+/g, " ").trim();
  const at = norm(flat).indexOf(norm(a.evidence));
  it.prompt = a.statement;
  it.evidence = at >= 0 ? flat.slice(at, at + norm(a.evidence).length) : a.evidence;
  e.answers[String(j.item.number)] = "NOT GIVEN";
  byRow.set(j.r.rowId, e);
}
for (const { r, group, answers } of byRow.values()) await writeNeonDrill(r.rowId, group, answers);
console.log(`wrote ${byRow.size} drill(s)`);
