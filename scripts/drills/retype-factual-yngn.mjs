/**
 * Turn Yes/No/Not Given drills written over factual passages into the
 * True/False/Not Given drills they actually are.
 *
 *   node scripts/drills/retype-factual-yngn.mjs            # dry run (default)
 *   node scripts/drills/retype-factual-yngn.mjs --write
 *   node scripts/drills/retype-factual-yngn.mjs --reword [--write]   # the view-framed ones too
 *
 * YNGN asks whether a statement agrees with the WRITER'S VIEWS. Over a passage
 * that only reports facts — most of Wikipedia, by policy — the question has no
 * writer to ask about, and every statement is really a TFNG judgement dressed
 * in the wrong instructions. docs/drills.md records why the generator struggles
 * to find argument in Wikipedia; this is the other half: the drills that went
 * out anyway.
 *
 * agy reads each passage and says whether its writer argues a position. Only a
 * clear "no" is retyped: the group's type and instructions change, YES→TRUE and
 * NO→FALSE, and `question_type` follows so the drill lists under TFNG. The id
 * keeps its `rd-yngn-` prefix — ids are what learners' progress points at.
 * A drill whose statements are themselves framed as views ("The writer
 * believes…", "Governments should…") is left alone even on a "no": relabelled
 * TRUE/FALSE those read as nonsense, and they need rewriting, not retyping.
 * `--reword` does that rewriting: each view-framed statement is restated as the
 * plain claim it tests ("The writer believes X" → "X"), keeping its verdict
 * (YES→TRUE, NO→FALSE). A blind judge — the passage and the new statement, no
 * key — must return that verdict under TFNG rules, for every rewritten
 * statement, or the drill is left as it was.
 * Run `npm run drills:rebuild-counts` afterwards.
 */

import { neonReadingDrillDocs, patchNeonDrill } from "../lib/drill-corpus.mjs";
import { askJson, pool } from "../lib/agy-json.mjs";

const write = process.argv.includes("--write");
const reword = process.argv.includes("--reword");

const TFNG_INSTRUCTIONS =
  "Do the following statements agree with the information given in the reading passage? Write TRUE if the statement agrees with the information, FALSE if the statement contradicts the information, NOT GIVEN if there is no information on this.";

const passageText = (doc) => (doc.data?.passage?.paragraphs ?? []).map((p) => p.text ?? "").join("\n\n");

const prompt = (r) => `An IELTS "Yes / No / Not Given" question asks whether statements agree with the WRITER'S OWN VIEWS or CLAIMS.
That only works if the writer argues a position: evaluates, recommends, criticises, concludes, or takes a side.
A passage that only reports facts, or neutrally reports what other people think, has no writer's view to test.

Does the writer of this passage argue a position of their own?

PASSAGE:
${passageText(r.doc)}

STATEMENTS the drill asks about:
${(r.group.items ?? []).map((it) => `- ${it.prompt}`).join("\n")}

Reply with JSON only: {"argues":true|false,"reason":"one sentence"}`;

const rows = (await neonReadingDrillDocs()).filter((r) => r.group.type === "yes_no_not_given");

const verdicts = await pool(
  rows,
  6,
  (r) =>
    askJson("yngn-argues", prompt(r), {
      validate: (x) => (typeof x?.argues === "boolean" ? null : "no argues flag"),
    }),
  { label: "read" },
);

const VIEW_FRAMED = /\b(the writer|the author|writer's|author's|should|ought to|is the best)\b/i;

const retype = [];
const viewFramed = [];
rows.forEach((r, i) => {
  const v = verdicts[i];
  if (v.error) return console.log(`  ✗ ${r.id}: ${v.error}`);
  if (!v.argues && (r.group.items ?? []).some((it) => VIEW_FRAMED.test(it.prompt ?? ""))) {
    viewFramed.push(r);
    return console.log(`  REWORD ${r.id} — factual passage, but its statements ask about views`);
  }
  console.log(`  ${v.argues ? "keep  " : "RETYPE"} ${r.id} — ${v.reason}`);
  if (!v.argues) retype.push(r);
});
console.log(`\n${retype.length} of ${rows.length} YNGN drills have no writer's view to test`);
if (viewFramed.length) console.log(`${viewFramed.length} more need their statements reworded first — left as YNGN`);

const MAP = { YES: "TRUE", NO: "FALSE", "NOT GIVEN": "NOT GIVEN" };

// ── --reword: restate view-framed statements as claims, then judge blind ──────
const reworded = [];
if (reword && viewFramed.length) {
  const res = await pool(
    viewFramed,
    4,
    async (r) => {
      const framed = (r.group.items ?? []).filter((it) => VIEW_FRAMED.test(it.prompt ?? ""));
      const a = await askJson(
        "yngn-reword",
        `This IELTS Reading question set is being changed from Yes/No/Not Given (the writer's views) to True/False/Not Given (the information in the passage), because the passage only reports facts.

Rewrite each statement below as the plain factual claim it tests, so it can be judged TRUE / FALSE / NOT GIVEN against the passage's INFORMATION.
- Drop the view framing ("The writer believes", "The author suggests", "should"): state the claim itself.
- Keep its meaning, so its answer becomes the one given (YES→TRUE, NO→FALSE, NOT GIVEN stays NOT GIVEN).
- Keep it a paraphrase — do not copy the passage's sentence word for word.

PASSAGE:
${passageText(r.doc)}

STATEMENTS:
${framed.map((it) => `${it.number}. ${it.prompt}   → must be ${MAP[String(r.answers[String(it.number)]).toUpperCase()]}`).join("\n")}

Reply with JSON only: {"statements":{"<number>":"rewritten statement"}}`,
        { validate: (x) => (x?.statements && typeof x.statements === "object" ? null : "no statements") },
      );
      const out = [];
      for (const it of framed) {
        const want = MAP[String(r.answers[String(it.number)]).toUpperCase()];
        const text = a.statements[String(it.number)] ?? a.statements[`Q${it.number}`];
        if (!text) return { r, problem: `Q${it.number}: no rewrite` };
        if (VIEW_FRAMED.test(text)) return { r, problem: `Q${it.number}: still view-framed — "${text}"` };
        const v = await askJson(
          "yngn-reword-judge",
          `Judge this statement against the INFORMATION in the passage, using IELTS rules:
TRUE = the passage says or clearly implies it. FALSE = the passage contradicts it. NOT GIVEN = neither.

PASSAGE:
${passageText(r.doc)}

STATEMENT: ${text}

Reply with JSON only: {"verdict":"TRUE"|"FALSE"|"NOT GIVEN"}`,
          { validate: (x) => (typeof x?.verdict === "string" ? null : "no verdict") },
        );
        if (String(v.verdict).toUpperCase() !== want)
          return { r, problem: `Q${it.number}: judge says ${v.verdict}, key ${want} — "${text}"` };
        out.push({ n: it.number, was: it.prompt, now: text, want });
      }
      return { r, out };
    },
    { label: "reworded", partial: true },
  );
  for (const x of res) {
    if (x.error) { console.log(`  ✗ ${x.error}`); continue; }
    if (x.problem) { console.log(`  ✗ ${x.r.id} ${x.problem}`); continue; }
    console.log(`  ✓ ${x.r.id}`);
    for (const o of x.out) console.log(`      Q${o.n} [${o.want}] was: ${o.was}\n             now: ${o.now}`);
    reworded.push(x);
  }
  console.log(`\n${reworded.length} of ${viewFramed.length} view-framed drill(s) pass every gate`);
}

if (!write) {
  console.log("dry run — pass --write to apply");
  process.exit(0);
}

for (const { r, out } of reworded) {
  const group = structuredClone(r.group);
  for (const o of out) group.items.find((it) => it.number === o.n).prompt = o.now;
  retype.push({ ...r, group });
}
for (const r of retype) {
  const group = { ...r.group, type: "true_false_not_given", instructions: TFNG_INSTRUCTIONS };
  const answers = Object.fromEntries(
    Object.entries(r.answers).map(([n, a]) => [n, MAP[String(a).trim().toUpperCase()] ?? a]),
  );
  await patchNeonDrill(r.rowId, [
    ["{data,group}", group],
    ["{data,answers}", answers],
    ["{question_type}", "true_false_not_given"],
  ]);
}
console.log(`retyped ${retype.length} drill(s) — now run npm run drills:rebuild-counts`);
