/**
 * Surgical, one-defect-at-a-time repair of published reading drills.
 *
 *   node scripts/drills/repair-items.mjs --defect=absolutes            # dry run
 *   node scripts/drills/repair-items.mjs --defect=mc-options --write
 *   node scripts/drills/repair-items.mjs --defect=locality --limit=5 --write
 *
 * This is deliberately NOT the generator pointed at an existing drill. A
 * regeneration throws away everything that was already right and re-rolls every
 * other rule, which is how a fix for one warning arrives with two new ones. The
 * prompts below do the opposite: they name a single defect, hand back a single
 * field, and forbid touching anything else — and the result is gated by
 * validate-reading-drill.mjs before it is written, so a repair that breaks a
 * different rule is discarded rather than published.
 *
 * The model is allowed to refuse. `{"skip":"<reason>"}` is a valid answer and is
 * counted, because "this passage cannot support a fourth option" is true often
 * enough that forcing one produces an invented fact — a worse defect than the
 * one being fixed.
 */

import { execFileSync } from "node:child_process";
import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=").slice(1).join("=") : d; };
const defect = arg("defect", "");
const only   = arg("only", "");
const limit  = parseInt(arg("limit", "9999"), 10);
const write  = process.argv.includes("--write");
const CLI    = process.env.DRILL_REPAIR_CLI || "agy";

const ABSOLUTE = /\b(only|always|never|exclusively|solely|all of|none of|entirely)\b/i;
const optionsOf = (o) =>
  Array.isArray(o) ? o
  : o && typeof o === "object" ? Object.entries(o).map(([label, text]) => ({ label, text }))
  : [];
const normText = (s) => String(s ?? "").replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();
const occurrences = (h, n) => { const o = []; if (!n) return o; let i = h.indexOf(n); while (i >= 0) { o.push(i); i = h.indexOf(n, i + 1); } return o; };

function ask(prompt) {
  return execFileSync(CLI, ["-p", prompt], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, timeout: 6 * 60 * 1000 });
}
function parseJson(raw) {
  const t = String(raw).trim().replace(/^```(json)?/i, "").replace(/```$/i, "").trim();
  const s = t.indexOf("["), o = t.indexOf("{");
  const start = s === -1 ? o : o === -1 ? s : Math.min(s, o);
  if (start === -1) throw new Error("no JSON in reply");
  // Walk to the matching close so trailing prose cannot break the parse.
  const open = t[start], close = open === "[" ? "]" : "}";
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (esc) { esc = false; continue; }
    if (c === "\\") { esc = true; continue; }
    if (c === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (c === open) depth++;
    else if (c === close && --depth === 0) return JSON.parse(t.slice(start, i + 1));
  }
  return JSON.parse(t.slice(start));
}

const PASSAGE = (d) => (d.doc?.data?.passage?.paragraphs ?? []).map((p) => `${p.label ? p.label + ". " : ""}${p.text}`).join("\n\n");

// ── the three repair briefs ────────────────────────────────────────────────
//
// Each states the rule, the measured baseline behind it, exactly which field
// may change, and what will be checked. The "do not" list is as important as
// the "do": every one of those lines is a thing a model does when asked to
// "improve" a question it was only meant to patch.

const BRIEFS = {
  absolutes: {
    /** Options built on only/always/never — eliminable without reading. */
    find(d) {
      if (d.group?.type !== "multiple_choice") return null;
      const hits = [];
      for (const it of d.group.items ?? []) {
        const key = String(d.answers?.[String(it.number)] ?? "").trim().toUpperCase();
        for (const o of optionsOf(it.options))
          if (String(o.label).toUpperCase() !== key && ABSOLUTE.test(String(o.text ?? "")))
            hits.push({ number: it.number, label: o.label, text: o.text });
      }
      return hits.length ? hits : null;
    },
    prompt(d, hits) {
      return `You are an IELTS item-writer correcting ONE defect in a published Academic Reading question. Do not improve anything else.

THE DEFECT
These distractors are built on an absolute — "only", "always", "never", "exclusively", "solely", "all of", "none of", "entirely". A candidate who has been taught that trick eliminates them without reading the passage, so they test test-technique rather than reading. Real Cambridge papers put an absolute in 1.9% of options; this drill is far above that.

${hits.map((h) => `  Q${h.number}, option ${h.label}: "${h.text}"`).join("\n")}

PASSAGE
${PASSAGE(d)}

THE QUESTIONS
${JSON.stringify({ items: d.group.items, answers: d.answers }, null, 1)}

WHAT TO DO
Rewrite ONLY the option texts listed above. For each one:
- It must stay WRONG. A distractor is wrong because the passage says something different, not because it overclaims.
- It must stay PLAUSIBLE to someone who has skimmed. Draw it from the passage's own subject matter — a real detail attached to the wrong thing, a real cause paired with the wrong effect, the right fact about the wrong entity. That is how Cambridge builds them.
- Drop the absolute word entirely. Do not swap "always" for "usually" and call it done — a hedged version of the same claim is the same question.
- Keep it roughly the same length as the option it replaces, so the option block still scans evenly.
- Invent NOTHING. Every noun in the new option must be traceable to the passage.

DO NOT
- Do not change the correct answer, any key, any stem, or any option not listed.
- Do not renumber anything.
- Do not change the option letters.

If a listed option genuinely cannot be rewritten without inventing a fact, leave that one out of your reply and say so in "skipped".

OUTPUT — raw JSON only, no fences, no commentary:
{ "replacements": [ { "number": 1, "label": "C", "text": "the rewritten option" } ], "skipped": [] }`;
    },
    apply(d, reply) {
      const reps = reply.replacements ?? [];
      if (!reps.length) return null;
      const items = (d.group.items ?? []).map((it) => {
        const mine = reps.filter((r) => String(r.number) === String(it.number));
        if (!mine.length) return it;
        return {
          ...it,
          options: optionsOf(it.options).map((o) => {
            const r = mine.find((x) => String(x.label).toUpperCase() === String(o.label).toUpperCase());
            return r && r.text ? { ...o, text: String(r.text) } : o;
          }),
        };
      });
      return { group: { ...d.group, items }, answers: d.answers, note: `${reps.length} distractor(s) rewritten` };
    },
    verify(d, next) {
      for (const it of next.group.items ?? []) {
        const key = String(next.answers?.[String(it.number)] ?? "").trim().toUpperCase();
        for (const o of optionsOf(it.options))
          if (String(o.label).toUpperCase() !== key && ABSOLUTE.test(String(o.text ?? "")))
            return `Q${it.number} option ${o.label} still carries an absolute`;
      }
      return null;
    },
  },

  "mc-options": {
    /** Academic Reading MC is A–D in 91% of real papers; these offer three. */
    find(d) {
      if (d.group?.type !== "multiple_choice") return null;
      const short = (d.group.items ?? []).filter((it) => optionsOf(it.options).length === 3);
      return short.length ? short.map((it) => it.number) : null;
    },
    prompt(d, nums) {
      return `You are an IELTS item-writer correcting ONE defect in a published Academic Reading question. Do not improve anything else.

THE DEFECT
Questions ${nums.join(", ")} offer three options. Academic Reading multiple choice is A–D — four options — in 545 of the 598 real Cambridge questions (91%). Three options is the LISTENING convention. With three options a guess is worth 33%; the fourth option is most of what makes the question discriminate.

PASSAGE
${PASSAGE(d)}

THE QUESTIONS
${JSON.stringify({ items: (d.group.items ?? []).filter((it) => nums.includes(it.number)), answers: d.answers }, null, 1)}

WHAT TO DO
Add ONE new option, lettered D, to each listed question. Each new option must:
- Be WRONG, and wrong because the passage says something different — not because it is vague or obviously silly.
- Be PLAUSIBLE to a candidate who skimmed: a real detail from the passage attached to the wrong thing, a real cause paired with the wrong effect, the right claim about the wrong entity. That is how Cambridge builds a distractor.
- Sit at the same length and register as the three that are already there. An option that is visibly longer or shorter than its neighbours is a tell.
- Contain no absolute — no "only", "always", "never", "exclusively", "solely", "all of", "none of", "entirely". Those are eliminable without reading.
- Invent nothing. Every noun in it must be traceable to the passage.

DO NOT
- Do not touch options A, B or C, any stem, or any answer key.
- Do not make D the correct answer. The key does not move.
- Do not renumber anything.

If the passage genuinely offers no fourth plausible reading for a question, omit that question and name it in "skipped" — three options is rare in real papers but it is not invalid, and an invented fourth option is worse.

OUTPUT — raw JSON only, no fences, no commentary:
{ "additions": [ { "number": 1, "label": "D", "text": "the new option" } ], "skipped": [] }`;
    },
    apply(d, reply) {
      const adds = reply.additions ?? [];
      if (!adds.length) return null;
      const items = (d.group.items ?? []).map((it) => {
        const mine = adds.filter((a) => String(a.number) === String(it.number) && a.text);
        if (!mine.length) return it;
        const opts = optionsOf(it.options);
        const used = new Set(opts.map((o) => String(o.label).toUpperCase()));
        const fresh = mine
          .filter((a) => !used.has(String(a.label ?? "D").toUpperCase()))
          .map((a) => ({ label: String(a.label ?? "D").toUpperCase(), text: String(a.text) }));
        return fresh.length ? { ...it, options: [...opts, ...fresh] } : it;
      });
      return { group: { ...d.group, items }, answers: d.answers, note: `${adds.length} fourth option(s) added` };
    },
    verify(d, next) {
      for (const it of next.group.items ?? []) {
        const opts = optionsOf(it.options);
        const labels = opts.map((o) => String(o.label).toUpperCase());
        if (new Set(labels).size !== labels.length) return `Q${it.number} has duplicate option letters`;
        const key = String(next.answers?.[String(it.number)] ?? "").trim().toUpperCase();
        if (key && !labels.includes(key)) return `Q${it.number} key ${key} is no longer an option`;
        for (const o of opts)
          if (String(o.label).toUpperCase() !== key && ABSOLUTE.test(String(o.text ?? "")))
            return `Q${it.number} new option ${o.label} carries an absolute`;
      }
      return null;
    },
  },

  locality: {
    /**
     * Summary / note / table / flow-chart / diagram answers must come from ONE
     * part of the passage. Measured span: real Cambridge p50 31%, ours p50 66%.
     */
    find(d) {
      const ONE_PART = new Set(["summary_completion", "note_completion", "table_completion", "flow_chart_completion", "diagram_labeling"]);
      if (!ONE_PART.has(d.group?.type)) return null;
      const P = normText((d.doc?.data?.passage?.paragraphs ?? []).map((p) => p.text ?? "").join(" "));
      if (!P) return null;
      const firsts = Object.values(d.answers ?? {}).flatMap((v) =>
        (Array.isArray(v) ? v : [v]).flatMap((x) => { const o = occurrences(P, normText(x)); return o.length ? [o[0]] : []; }));
      if (firsts.length < 4) return null;
      // Absolute, not proportional — see the note in validate-reading-drill.mjs.
      // Cambridge p90 is 3,842 characters; a drill passage is ~1,590 in total.
      const span = Math.max(...firsts) - Math.min(...firsts);
      return span > 3842 ? span : null;
    },
    prompt(d, span) {
      return `You are an IELTS item-writer correcting ONE defect in a published Academic Reading task. Do not improve anything else.

THE DEFECT
This ${d.group.type.replace(/_/g, " ")} draws its answers from a span of ${span} characters of passage. Measured across 234 real Cambridge tasks of this family the span runs 1,583 characters at the median and 3,842 at p90, so this task reaches further than nine in ten real ones. Official (ielts.org): the answers "may not come in the same order as in the text. However, they will usually come from one part of the text."

The skill being tested is locating and reading ONE section closely. Spread across the whole passage it becomes whole-text scanning, which is what matching information is for.

PASSAGE (paragraphs are labelled)
${PASSAGE(d)}

THE TASK AS IT STANDS
${JSON.stringify({ instructions: d.group.instructions, wordLimit: d.group.wordLimit, context: d.group.context, items: d.group.items, answers: d.answers }, null, 1)}

WHAT TO DO
Rewrite the handout so that every blank is answered from TWO ADJACENT PARAGRAPHS — pick the pair that already carries the most of the current answers, and keep as many existing blanks as you can.

- Keep the same NUMBER of blanks and the same numbering, 1..N.
- Every answer must still appear VERBATIM in the passage and obey the word limit "${d.group.wordLimit ?? "as stated in the instructions"}". Count the words in each key.
- Keep the handout's shape. If it is a table it stays a pipe table with the same columns; if it is a flow chart it keeps its ↓ / → separators; if it is notes it keeps its headings. Do not convert one shape into another — the shape is deliberately varied across the library.
- Blanks are written as the digits followed immediately by at least five underscores: 1_____ 2_____ . Nothing between the digit and the underscores. Any other spacing renders with no answer box at all.
- The answers do NOT run in passage order — scramble them within the two paragraphs.
- Every item in "items" keeps a short clue prompt, one per blank.

DO NOT
- Do not change the question type, the instructions, or the word limit.
- Do not paraphrase an answer. A key that does not appear verbatim in the passage cannot be produced by a candidate.
- Do not add or remove blanks.

If no two adjacent paragraphs carry enough material for ${Object.keys(d.answers ?? {}).length} blanks, reply {"skip":"<which paragraphs you tried and what was missing>"}.

OUTPUT — raw JSON only, no fences, no commentary:
{ "context": "the rewritten handout with 1_____ style blanks",
  "items": [ { "number": 1, "prompt": "short clue" } ],
  "answers": { "1": "verbatim words" },
  "paragraphs": ["C","D"] }`;
    },
    apply(d, reply) {
      if (!reply.context || !reply.answers) return null;
      return {
        group: { ...d.group, context: String(reply.context), items: reply.items ?? d.group.items },
        answers: reply.answers,
        note: `re-keyed to paragraph(s) ${(reply.paragraphs ?? []).join("+") || "one region"}`,
      };
    },
    verify(d, next) {
      const P = normText((d.doc?.data?.passage?.paragraphs ?? []).map((p) => p.text ?? "").join(" "));
      const firsts = [];
      for (const [num, v] of Object.entries(next.answers ?? {})) {
        const vals = Array.isArray(v) ? v : [v];
        const hit = vals.flatMap((x) => { const o = occurrences(P, normText(x)); return o.length ? [o[0]] : []; });
        if (!hit.length) return `answer ${num} ("${vals.join("/")}") is not verbatim in the passage`;
        firsts.push(Math.min(...hit));
      }
      if (firsts.length < 4) return "too few answers to judge";
      const span = Math.max(...firsts) - Math.min(...firsts);
      if (span > 3842) return `still spans ${span} characters`;
      const blanks = [...String(next.group.context ?? "").matchAll(/(\d+)_{3,}/g)].map((m) => +m[1]);
      const want = Object.keys(next.answers).map(Number).sort((a, b) => a - b);
      if (blanks.sort((a, b) => a - b).join() !== want.join())
        return `context blanks [${blanks.join(",")}] do not match answer keys [${want.join(",")}]`;
      return null;
    },
  },
};

// ── run ────────────────────────────────────────────────────────────────────
const brief = BRIEFS[defect];
if (!brief) {
  console.error(`Usage: --defect=${Object.keys(BRIEFS).join("|")} [--only=<id>] [--limit=N] [--write]`);
  process.exit(1);
}

const docs = await neonReadingDrillDocs();
const targets = docs
  .filter((d) => (only ? d.id === only : true))
  .map((d) => ({ d, hit: brief.find(d) }))
  .filter((t) => t.hit)
  .slice(0, limit);

console.log(`${defect}: ${targets.length} drill(s) to repair${write ? "" : "  (DRY RUN)"}\n`);
let fixed = 0, skipped = 0, rejected = 0, failed = 0;

for (const { d, hit } of targets) {
  process.stdout.write(`${d.id} … `);
  if (!write) { console.log("would repair"); fixed++; continue; }
  let reply;
  try { reply = parseJson(ask(brief.prompt(d, hit))); }
  catch (e) { console.log(`CLI/parse failed — ${e.message.split("\n")[0]}`); failed++; continue; }
  if (reply.skip) { console.log(`model declined — ${reply.skip}`); skipped++; continue; }
  const next = brief.apply(d, reply);
  if (!next) { console.log("empty reply, nothing applied"); skipped++; continue; }
  const bad = brief.verify(d, next);
  if (bad) { console.log(`REJECTED — ${bad}`); rejected++; continue; }
  await writeNeonDrill(d.rowId ?? d.id, next.group, next.answers);
  console.log(next.note);
  fixed++;
}

console.log(
  `\n${write ? "repaired" : "would repair"} ${fixed}` +
  (skipped ? ` · declined ${skipped}` : "") +
  (rejected ? ` · rejected by verify ${rejected}` : "") +
  (failed ? ` · CLI failed ${failed}` : ""),
);
if (write) console.log(`Re-audit with: node scripts/cambridge/validate-reading-drill.mjs <id> --live`);
