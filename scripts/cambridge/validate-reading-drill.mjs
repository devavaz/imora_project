/**
 * Validate a reading-drill draft before it is published to Neon.
 *
 *   node scripts/cambridge/validate-reading-drill.mjs <id>
 *   node scripts/cambridge/validate-reading-drill.mjs rd-coral-reefs-tfng
 *   node scripts/cambridge/validate-reading-drill.mjs rd-coral-reefs-tfng --live
 *
 * Reads `.tmp/reading-drills/<id>.json`; with `--live` it reads the published
 * row instead, to re-audit a drill that is already out. Every peer-aware
 * check — layout variety, answer-key balance, duplicate passage — compares
 * against the **live corpus**, because that is the library the learner meets.
 * It used to compare against the draft files on disk, a quarter of the corpus
 * and stale at that.
 */

import { statSync } from "node:fs";
import { tally, balanceVerdict, keyPositions } from "../lib/key-balance.mjs";
import {
  FLOW_CHART_LAYOUTS,
  TABLE_LAYOUTS,
  NOTE_LAYOUTS,
  SUMMARY_LAYOUTS,
  classifyGroupLayout,
  layoutVarietyVerdict,
  countPeerLayouts,
} from "../lib/context-layout.mjs";
import { neonReadingDrill, neonReadingDrillDocs, readDraft } from "../lib/drill-corpus.mjs";

const id = process.argv[2];
const live = process.argv.includes("--live");
if (!id || id.startsWith("--")) { console.error("Usage: node validate-reading-drill.mjs <id> [--live]"); process.exit(1); }

const subject = live ? await neonReadingDrill(id) : readDraft(id);
if (!subject) {
  console.error(live ? `✗ No published drill ${id}` : `✗ No draft at .tmp/reading-drills/${id}.json`);
  process.exit(1);
}
const path = subject.path;
const raw = subject.doc;

/** The published corpus, minus this drill when it is one of them. */
const PEERS = (await neonReadingDrillDocs()).filter(
  (d) => d.id !== id && d.rowId !== id,
);

/**
 * An item's options as a list, whatever shape they are stored in.
 *
 * `options` is `Choice[]` by contract, and the shape check below errors on
 * anything else — but erroring is not the same as surviving. 52 live drills
 * stored the map (`{ "A": "…" }`) instead, and every later check here read
 * `item.options.map(...)` directly, so the run died on the first one and
 * reported none of the rest. A validator that cannot finish on the drills it
 * is meant to catch is how those 52 stayed unseen. Read through this; let the
 * shape error do the complaining.
 */
const optionsOf = (o) =>
  Array.isArray(o) ? o
  : o && typeof o === "object" ? Object.entries(o).map(([label, text]) => ({ label, text }))
  : [];

const VALID_TYPES = [
  "true_false_not_given","yes_no_not_given","matching_headings","matching_information",
  "matching_features","multiple_choice","multiple_choice_multi","sentence_completion",
  "summary_completion","note_completion","table_completion","short_answer",
  "matching_sentence_endings","flow_chart_completion","diagram_labeling",
];
const TYPES_NEEDING_CHOICES = [
  "matching_headings","matching_information","matching_features","matching_sentence_endings",
];
// Types where the answer is a label (A/B/C, i/ii/iii, TRUE/FALSE…) rather than
// verbatim passage text. Items should carry an `evidence` field so the renderer
// can highlight the justifying sentence instead of searching for the answer letter.
const TYPES_NEEDING_EVIDENCE = [
  "true_false_not_given","yes_no_not_given","matching_headings","matching_information",
  "matching_features","multiple_choice","multiple_choice_multi","matching_sentence_endings",
];

let errors = 0;
let warnings = 0;

function err(msg)  { console.log(`  ERROR: ${msg}`); errors++; }
function warn(msg) { console.log(`  WARN:  ${msg}`); warnings++; }
/**
 * A rule added after the corpus shipped: it stops a new draft, and only warns
 * on a published drill so `drills:audit` can still sweep what is left.
 */
function draftErr(msg) {
  if (live) warn(msg);
  else err(msg);
}

// Top-level fields
if (!raw.id)             err("missing id");
if (raw.id !== id)       warn(`id field "${raw.id}" ≠ filename "${id}"`);
if (!raw.question_type)  err("missing question_type");
// The filename prefix is how an author finds a drill, and four YNGN-named files
// hold TFNG content — which quietly overstated how much Yes/No/Not Given the
// library has. Prefixes are advisory, so this is a warning, not a gate.
{
  const PREFIX_TYPE = {
    "rd-tfng-": "true_false_not_given",
    "rd-yngn-": "yes_no_not_given",
    "rd-mcm-": "multiple_choice_multi",
    "rd-mc-": "multiple_choice",
    "rd-mh-": "matching_headings",
    "rd-mi-": "matching_information",
    "rd-mf-": "matching_features",
    "rd-mse-": "matching_sentence_endings",
    "rd-sumc-": "summary_completion",
    "rd-sc-": "sentence_completion",
    "rd-nc-": "note_completion",
    "rd-tc-": "table_completion",
    "rd-fc-": "flow_chart_completion",
    "rd-sa-": "short_answer",
    "rd-dl-": "diagram_labeling",
  };
  // Longest prefix wins — "rd-mcm-" must beat "rd-mc-".
  const prefix = Object.keys(PREFIX_TYPE)
    .sort((a, b) => b.length - a.length)
    .find((p) => id.startsWith(p));
  if (prefix && raw.question_type && PREFIX_TYPE[prefix] !== raw.question_type) {
    warn(`filename says "${prefix}" (${PREFIX_TYPE[prefix]}) but question_type is "${raw.question_type}"`);
  }
}
if (!VALID_TYPES.includes(raw.question_type)) err(`unknown question_type "${raw.question_type}"`);
if (!raw.difficulty)     warn("missing difficulty (should be easy|medium|hard)");
if (!["easy","medium","hard",undefined].includes(raw.difficulty)) err(`invalid difficulty "${raw.difficulty}"`);
if (!raw.topic)          warn("missing topic");
if (!raw.source)         warn("missing source");

// A source is printed to the learner as "Adapted from …", so it has to be a
// page the passage was actually taken from. 624 published drills carried
// `ai-gen:` URLs that 404ed, were bare homepages, or ended in placeholder ids
// (`-12345`, `pone.0123456`) that The Conversation and PLOS resolve to
// unrelated articles. A passage written for Imora says so: `source: "original"`.
// drills:repair-sources has the fuller check (it also compares page titles).
if (typeof raw.source === "string" && raw.source.startsWith("ai-gen:")) {
  const url = /(https?:\/\/.+?)(?::\d{4}-\d{2}-\d{2})?$/.exec(raw.source)?.[1];
  let path = "";
  try { path = url ? new URL(url).pathname.replace(/\/+$/, "") : ""; } catch { /* not a URL */ }
  if (!url || !path) {
    draftErr(`source "${raw.source}" names no article — cite the page the passage came from, or use "original"`);
  } else if (/(?:-|\.|\/)(?:0?12345|123456|987654|[1-9]0{4,})\b/.test(url)) {
    draftErr(`source URL ${url} ends in a placeholder id — cite the page actually fetched, or use "original"`);
  } else if (!live) {
    // Network check on drafts only; the audit sweeps 1,000 live rows.
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(20_000),
        headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36" },
      });
      const landed = new URL(res.url).pathname.replace(/\/+$/, "");
      if (res.status !== 200) err(`source URL ${url} answers HTTP ${res.status} — cite a page that exists, or use "original"`);
      else if (landed.toLowerCase() !== path.toLowerCase())
        err(`source URL ${url} redirects to ${res.url} — cite the page itself, or use "original"`);
    } catch (e) {
      err(`source URL ${url} is unreachable (${e.cause?.code ?? e.name}) — cite a page that can be checked, or use "original"`);
    }
  }
}

// data.passage
const passage = raw.data?.passage;
if (!passage)            err("missing data.passage");
else {
  if (!passage.title)    err("missing data.passage.title");
  if (!Array.isArray(passage.paragraphs) || passage.paragraphs.length < 3)
    err(`data.passage.paragraphs must be array of ≥3 items (got ${passage.paragraphs?.length ?? 0})`);
  else {
    // Paragraph letters are the answer pool for the two types that point at a
    // paragraph, and decoration for every other type — nobody matches a letter
    // in a table-completion drill. Warned unconditionally, this fired on 188
    // drills of which 186 have no use for a label, which is how a warning
    // stops being read at all.
    const NEEDS_PARAGRAPH_LETTERS = ["matching_information", "matching_headings"];
    const labeled = passage.paragraphs.filter(p => p.label);
    if (
      labeled.length !== passage.paragraphs.length &&
      NEEDS_PARAGRAPH_LETTERS.includes(raw.question_type)
    )
      warn("some paragraphs are missing labels (A, B, C …) — this type answers with one");
    passage.paragraphs.forEach((p, i) => {
      if (!p.text || p.text.length < 40)
        warn(`paragraph ${i} text is very short (${p.text?.length ?? 0} chars)`);
    });
    // A drill passage is meant to be SHORT — it carries one question group, not
    // a 900-word exam passage — so there is no floor here and no house length to
    // hit. The only thing worth flagging is a passage that has quietly grown into
    // a full exam passage, at which point it is a different unit of work.
    const wordCount = passage.paragraphs.reduce((s, p) => s + (p.text ?? "").split(" ").length, 0);
    if (wordCount > 700)
      warn(`passage is ${wordCount} words — that is exam-passage length, not drill length; a drill is one question group`);
  }
}

// data.group
const group = raw.data?.group;
if (!group)              err("missing data.group (must be singular object, not array)");
else {
  if (!Array.isArray(group.range) || group.range.length !== 2)
    err("group.range must be [start, end]");
  if (!group.type)       err("missing group.type");
  if (!group.instructions) warn("missing group.instructions");
  if (!Array.isArray(group.items) || group.items.length === 0)
    err("group.items is empty or missing");
  else {
    const [start, end] = group.range ?? [1, 0];
    const expectedCount = end - start + 1;
    if (group.items.length !== expectedCount)
      err(`group.range [${start},${end}] implies ${expectedCount} items but found ${group.items.length} — range[1] must equal the last item number`);
    const maxItemNum = Math.max(...(group.items ?? []).map(it => it.number ?? 0));
    if (maxItemNum > 0 && end !== maxItemNum)
      err(`group.range[1]=${end} but highest item number is ${maxItemNum} — they must match`);
    group.items.forEach((item, i) => {
      if (typeof item.number !== "number") err(`items[${i}].number missing`);
      // Diagram/map labelling is the one type where a blank prompt is correct:
      // the gap belongs *on* the drawing, referenced by its number, and the
      // question-number badge beside the answer box is the label. A written
      // prompt here is a definition of the answer ("transparent, curved outer
      // part at the front of the eye"), which turns the task into a vocabulary
      // quiz that needs neither the diagram nor the passage. Only excused once
      // a drawing actually exists to carry the numbers.
      const labelsOnImage =
        (group.type === "diagram_labeling" || group.type === "map_labeling") && !!group.imageUrl;
      // A multi-select group is ONE question over one pool, and a real paper
      // prints that question as the instruction above the options — "Which TWO
      // features of the 'flow state' are mentioned in the text? Choose TWO
      // letters, A–E." The per-item prompt is then empty by design, and 44 of
      // the 83 multi-select drills are written that way. `CdQuestions` renders
      // the instruction line, so the candidate is asked the question; demanding
      // a prompt as well would print it twice. Only excused when the
      // instructions actually carry a question — an instruction of bare
      // "Choose TWO letters, A–E." asks nothing, and that IS a missing prompt.
      // `cd-questions.test.tsx` holds the rendering this leans on.
      const askedInInstructions =
        group.type === "multiple_choice_multi" && /\?/.test(String(group.instructions ?? ""));
      if (!item.prompt && !labelsOnImage && !askedInInstructions) err(`items[${i}].prompt missing`);
      // A NOT GIVEN answer has no proof to quote — that is the definition — but
      // it does have a *near miss*: the line the statement comes closest to,
      // which still never states it. That is what a teacher points at, and the
      // runner labels it as such. Omitting it used to mean the reader clicked
      // "why?" and nothing at all happened.
      const answer = raw.data?.answers?.[String(item.number)];
      const isNotGiven = typeof answer === "string" && answer.includes("NOT GIVEN");
      if (TYPES_NEEDING_EVIDENCE.includes(group.type) && !item.evidence) {
        warn(
          isNotGiven
            ? `items[${i}] (Q${item.number}) missing evidence — for NOT GIVEN, quote the line the statement comes closest to (the near miss), not a proof`
            : `items[${i}] (Q${item.number}) missing evidence — add a verbatim passage excerpt that justifies the answer`,
        );
      }
      if (group.type === "multiple_choice_multi" && item.evidence && !Array.isArray(item.evidence)) {
        warn(`items[${i}] (Q${item.number}) evidence should be an array for multiple_choice_multi — one entry per correct answer`);
      }
    });
  }
  if (TYPES_NEEDING_CHOICES.includes(group.type)) {
    if (!Array.isArray(group.choices) || group.choices.length === 0)
      err(`group.choices required for type "${group.type}"`);
    else {
      group.choices.forEach((c, i) => {
        if (!c.label) err(`choices[${i}].label missing`);
        if (!c.text)  err(`choices[${i}].text missing`);
      });
    }
  }
  if (group.type === "multiple_choice") {
    (group.items ?? []).forEach((item, i) => {
      if (!Array.isArray(item.options) || item.options.length < 3)
        err(`items[${i}].options needs A/B/C for multiple_choice`);
    });
  }
  if (["sentence_completion","summary_completion","note_completion","short_answer","table_completion","flow_chart_completion"].includes(group.type)) {
    // Word-bank variants are answered with a letter from group.choices, so a
    // word limit does not apply to them.
    const isWordBank = Array.isArray(group.choices) && group.choices.length > 0;
    if (!group.wordLimit && !isWordBank) warn(`wordLimit recommended for type "${group.type}"`);
  }
  // For context-based types, verify the highest numbered blank in context matches range[1]
  if (group.context) {
    const ctxBlanks = [...group.context.matchAll(/(\d+)_{3,}/g)].map(m => parseInt(m[1], 10));
    if (ctxBlanks.length > 0) {
      const maxCtxBlank = Math.max(...ctxBlanks);
      const [, end] = group.range ?? [1, 0];
      if (maxCtxBlank !== end)
        err(`group.range[1]=${end} but highest blank in context is ${maxCtxBlank} — they must match`);
    }
  }

  // UI layout variety — flow charts / tables / notes / summaries must rotate shapes
  if (
    group.type === "flow_chart_completion" ||
    group.type === "table_completion" ||
    group.type === "note_completion" ||
    group.type === "summary_completion"
  ) {
    const classified = classifyGroupLayout(group);
    if (classified) {
      if (group.type === "flow_chart_completion") {
        const ctx = String(group.context || "");
        if (!ctx.trim()) err("flow_chart_completion: missing group.context");
        else if (!/↓|▼|⬇|→|->|⇒|\|/.test(ctx)) {
          err("flow_chart_completion: context needs step separators (↓ vertical, → horizontal, or | branches)");
        }
      }
      if (group.type === "table_completion" && group.context && !String(group.context).includes("|")) {
        err("table_completion: context must use pipe `|` column separators");
      }
      if (group.type === "summary_completion" && classified.layout === "single-block") {
        // Hard fail for new reading summaries — walls of text are the monotony
        // bug — but only for *new* ones: a shipped drill is grandfathered to a
        // warning, because the rule arrived after it did.
        //
        // "New" was read off the draft file's mtime, and a published drill has
        // no draft file: `path` is undefined under --live, `statSync` threw,
        // and the catch called it fresh. So every live summary failed a check
        // written to spare it, and the corpus audit opened with 46 errors that
        // the rule itself did not intend. No path means nothing to date, which
        // means not fresh.
        let fresh = process.env.LAYOUT_VARIETY_STRICT === "1";
        if (!fresh && path) {
          try {
            fresh = Date.now() - statSync(path).mtimeMs < 48 * 60 * 60 * 1000;
          } catch {
            fresh = true;
          }
        }
        const msg =
          "summary_completion layout is a single-block wall of text — add 3–4 section subheadings (sectioned-prose) like real IELTS";
        if (fresh) err(msg);
        else warn(msg);
      }

      const allowed =
        classified.kind === "flow_chart"
          ? [...FLOW_CHART_LAYOUTS]
          : classified.kind === "table"
            ? [...TABLE_LAYOUTS]
            : classified.kind === "summary"
              ? [...SUMMARY_LAYOUTS]
              : [...NOTE_LAYOUTS];

      const peers = countPeerLayouts(PEERS.map((d) => d.group), classified.kind);

      // Fresh drafts (< 48h) and LAYOUT_VARIETY_STRICT=1 get a hard ERROR on
      // overused layouts so new generation cannot pile onto vertical-linear.
      // A published drill (--live) only warns, so re-validation still passes.
      let isNew = process.env.LAYOUT_VARIETY_STRICT === "1";
      if (!isNew && !live) {
        try {
          const ageMs = Date.now() - statSync(path).mtimeMs;
          isNew = ageMs < 48 * 60 * 60 * 1000;
        } catch {
          isNew = true;
        }
      }

      const verdict = layoutVarietyVerdict(classified.kind, classified.layout, peers, allowed, {
        isNew,
      });

      const inv = Object.entries(peers)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k}:${v}`)
        .join(" · ");
      console.log(`  layout: ${classified.layout}${inv ? `  (peers — ${inv})` : ""}`);

      if (verdict?.level === "error") err(verdict.message);
      else if (verdict?.level === "warn") warn(verdict.message);
    }
  }
}

// data.answers
const answers = raw.data?.answers;
if (!answers || typeof answers !== "object")
  err("missing data.answers");
else {
  const [start, end] = group?.range ?? [1, 0];
  for (let n = start; n <= end; n++) {
    if (!(String(n) in answers)) err(`answers missing key ${n}`);
  }
  const tfngValues = ["TRUE","FALSE","NOT GIVEN"];
  const yngnValues = ["YES","NO","NOT GIVEN"];
  if (group?.type === "true_false_not_given") {
    Object.entries(answers).forEach(([k, v]) => {
      if (!tfngValues.includes(v)) err(`answers[${k}]="${v}" — must be TRUE/FALSE/NOT GIVEN`);
    });
  }
  if (group?.type === "yes_no_not_given") {
    Object.entries(answers).forEach(([k, v]) => {
      if (!yngnValues.includes(v)) err(`answers[${k}]="${v}" — must be YES/NO/NOT GIVEN`);
    });
  }
}

// ── Answerability ──────────────────────────────────────────────────────────
// Shape checks above prove the drill renders. These prove it can be *solved*:
// a completion key that never appears in the passage, or one longer than the
// word limit the instructions state, is unanswerable no matter what the
// student writes.

const COMPLETION_TYPES = [
  "sentence_completion","summary_completion","note_completion","table_completion",
  "flow_chart_completion","short_answer","diagram_labeling",
];

const normText = (s) =>
  String(s ?? "")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-").replace(/ /g, " ")
    .replace(/\s+/g, " ").trim().toLowerCase();

const passageBody = normText((passage?.paragraphs ?? []).map((p) => p.text ?? "").join(" "));

/** Max words allowed, and whether a bare number rides free on top. */
function parseWordLimit(wl) {
  const t = String(wl ?? "").toUpperCase();
  if (!t) return null;
  const words = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4 };
  const allowsNumber = /(AND\/OR|AND|OR)\s+A\s+NUMBER/.test(t);
  const m = t.match(/NO MORE THAN (ONE|TWO|THREE|FOUR|\d+)\s+WORDS?/);
  if (m) return { max: words[m[1]] ?? parseInt(m[1], 10), allowsNumber };
  if (/ONE WORD ONLY|\bONE WORD\b/.test(t)) return { max: 1, allowsNumber };
  return null;
}

/**
 * Split alternates: arrays, "a / b", "a OR b" — then read the book's optional
 * brackets the way the scorer's `expandKey` does: "(the) harbour" is
 * "harbour" or "the harbour", "waterfall(s)" is either spelling.
 */
const answerVariants = (a) =>
  (Array.isArray(a) ? a : [a])
    .flatMap((v) => String(v).split(/\s*\/\s*|\s+OR\s+/i))
    .flatMap((v) => (/[()]/.test(v) ? [v.replace(/\s*\([^)]*\)\s*/g, " ").trim(), v.replace(/[()]/g, "")] : [v]));

if (group && passageBody && answers && typeof answers === "object") {
  // The instructions are what the student reads, so they count when the
  // wordLimit field was never set — 72 live drills had the rule on screen and
  // nothing checking their keys against it.
  const limitText = group.wordLimit || group.instructions;
  const limit = parseWordLimit(limitText);

  for (const [num, raw] of Object.entries(answers)) {
    const variants = answerVariants(raw);

    if (COMPLETION_TYPES.includes(group.type)) {
      if (!variants.some((v) => normText(v) && passageBody.includes(normText(v)))) {
        // A short answer may be a COMPOSITION of lifts rather than one span:
        // "Name two materials" is answered "bark and hemp", and "Who, and in
        // what year?" is answered "Richard Thompson 2004". Neither phrase is
        // printed anywhere, both are right, and the flat check called all of
        // them fabricated. So for short_answer only, split on the joiner and
        // on a trailing year/number, and require every PART to be verbatim.
        // A completion gap gets no such licence: it is one contiguous lift by
        // definition, and "3.3 million years ago Lomekwi" — words of the
        // passage in an order the passage never uses — still fails here.
        const composed =
          group.type === "short_answer" &&
          variants.some((v) => {
            const parts = String(v)
              .split(/\s*,\s*|\s+and\s+/i)
              .flatMap((p) => {
                const m = /^(.*\S)\s+([\d][\d.,\u2013\u2014-]*)$/.exec(p.trim());
                return m ? [m[1], m[2]] : [p];
              })
              .map(normText)
              .filter(Boolean);
            return parts.length > 1 && parts.every((p) => passageBody.includes(p));
          });
        if (!composed)
          err(`answers[${num}]=${JSON.stringify(raw)} does not occur in the passage — completion answers must be lifted verbatim`);
      }
      if (limit) {
        const count = (v) => {
          let toks = normText(v).split(" ").filter(Boolean);
          if (limit.allowsNumber) toks = toks.filter((t) => !/^[\d.,%-]+$/.test(t));
          return toks.length;
        };
        const over = variants.filter((v) => count(v) > limit.max);
        if (over.length === variants.length) {
          err(`answers[${num}]=${JSON.stringify(raw)} exceeds the word limit "${limitText}" — a student obeying the instructions cannot produce it`);
        } else if (over.length) {
          // An over-long alternate is not leniency: the exam marks that answer
          // wrong, so accepting it here teaches the habit that loses the mark.
          err(`answers[${num}] accepts ${JSON.stringify(over)}, over the word limit "${limitText}" — the exam marks that wrong; drop it`);
        }
      }
    }

    if (TYPES_NEEDING_CHOICES.includes(group.type)) {
      const labels = new Set((group.choices ?? []).map((c) => String(c.label).toUpperCase()));
      if (labels.size && variants.every((v) => !labels.has(String(v).trim().toUpperCase())))
        err(`answers[${num}]=${JSON.stringify(raw)} is not one of group.choices`);
    }

    if (group.type === "multiple_choice") {
      const item = (group.items ?? []).find((it) => String(it.number) === String(num));
      const opts = new Set(optionsOf(item?.options).map((o) => String(o.label ?? o).toUpperCase()));
      if (opts.size && variants.every((v) => !opts.has(String(v).trim().toUpperCase())))
        err(`answers[${num}]=${JSON.stringify(raw)} is not one of the options for Q${num}`);
    }
  }

  // Evidence drives the "Show evidence" highlight, which is a plain substring
  // match. Mirror drill-runner's ellipsis split so authored "A… B" quotes pass.
  for (const item of group.items ?? []) {
    const evs = Array.isArray(item.evidence) ? item.evidence : item.evidence ? [item.evidence] : [];
    for (const ev of evs) {
      const parts = String(ev).split(/\s*(?:\.\.\.|…)\s*/);
      const terms = parts.length === 1
        ? [String(ev).trim()]
        : parts.map((x) => x.trim().replace(/^[.,;:—-]+|[.,;:]+$/g, "").trim()).filter((x) => x.length >= 8);
      if (terms.length && !terms.some((t) => passageBody.includes(normText(t))))
        warn(`items Q${item.number} evidence is not findable in the passage — "Show evidence" will highlight nothing`);
    }
  }

  // ── Official structural rules (ielts.org Academic Reading format notes) ──
  //
  // Each rule below was checked against the 239 real papers in
  // src/data/cambridge/books/** before it was written, because several
  // plausible-sounding "rules" are not what the exam actually does — see the
  // notes on each. Baselines quoted are measured, not remembered.

  /** Every position at which `needle` occurs in `hay`. */
  const occurrences = (hay, needle) => {
    const out = [];
    if (!needle) return out;
    let i = hay.indexOf(needle);
    while (i >= 0) { out.push(i); i = hay.indexOf(needle, i + 1); }
    return out;
  };

  // 1. QUESTION ORDER.
  //
  // "The questions are in the same order as the information in the text"
  // (ielts.org) for multiple choice, sentence completion, short answer and
  // matching sentence endings; TFNG/YNGN follow the passage in every real
  // paper. This is what lets a candidate read forward once instead of
  // re-scanning for every item, so breaking it does not make a drill harder,
  // it makes it a different task.
  //
  // The test is "does an ascending reading EXIST", not "is the first
  // occurrence of each answer ascending". A naive first-occurrence check
  // reports a violation whenever an answer word also appears earlier for an
  // unrelated reason — that false positive is why the listening validator's
  // equivalent check had to be rewritten too.
  const IN_PASSAGE_ORDER = new Set([
    "multiple_choice", "multiple_choice_multi", "true_false_not_given",
    "yes_no_not_given", "sentence_completion", "short_answer",
    "matching_sentence_endings",
  ]);
  if (IN_PASSAGE_ORDER.has(group.type) && passageBody) {
    const seq = (group.items ?? [])
      .slice()
      .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
      .map((it) => {
        // Anchor on the evidence sentence where the type carries one, on the
        // answer key where it does not. The two are not equally trustworthy and
        // the severity below follows that: an evidence sentence occurs once and
        // locates the item exactly, while a one-word key ("coral", "1897") can
        // occur anywhere. Run against the 239 real Cambridge papers — which
        // carry no evidence field, so every anchor there is a bare key — the
        // key-anchored test flags 6.6% of genuine exam groups. That is the
        // measured false-positive rate of the weak anchor, not a defect rate,
        // so key-anchored disagreement warns and evidence-anchored fails.
        const ev = Array.isArray(it.evidence) ? it.evidence[0] : it.evidence;
        const key = answers?.[String(it.number)];
        const anchor = ev || (Array.isArray(key) ? key[0] : key);
        return { number: it.number, exact: Boolean(ev), occ: occurrences(passageBody, normText(anchor)) };
      });
    const anchored = seq.filter((q) => q.occ.length);
    if (anchored.length >= 4) {
      let prev = -1, ok = true, firstBad = null;
      for (const q of seq) {
        if (!q.occ.length) continue;
        // >= not > : two questions may legitimately be answered by the same
        // sentence, so the rule is non-decreasing. Requiring a strictly later
        // position failed two correctly-ordered drills whose Q2 and Q3 share
        // one line of the passage.
        const next = q.occ.find((p) => p >= prev);
        if (next === undefined) { ok = false; firstBad = q.number; break; }
        prev = next;
      }
      if (!ok) {
        const msg =
          `answers are not in passage order — Q${firstBad} is answered earlier in the passage than a question before it. ` +
          `Official: "the questions are in the same order as the information in the text" for ${group.type}.`;
        if (anchored.every((q) => q.exact)) err(msg);
        else warn(`${msg} (anchored on answer text, not evidence — confirm by hand)`);
      }
    }
  }

  // 2. LOCALITY for the completion family.
  //
  // "The answers may not come in the same order as in the text. However, they
  // will usually come from one part of the text" (ielts.org).
  //
  // The trap here is measuring that as a PERCENTAGE of the passage, which is
  // what this check did first and what produced a confident, wrong finding.
  // A real Academic Reading passage is ~5,200 characters; a drill passage is
  // ~1,590. Measured in absolute text, a real Cambridge completion task draws
  // its answers from a span of 1,583 characters at the median (p75 2,827,
  // p90 3,842) — which is to say **an entire drill passage is about the size of
  // one median real task's span**. So a drill whose answers touch 88% of its
  // own short passage is, in the only terms a reader experiences, MORE local
  // than a typical exam task, not less.
  //
  // The proportional reading said our corpus sat at a median 66% against
  // Cambridge's 31% and looked damning. It was comparing two different
  // denominators. The check is therefore absolute, and it simply does not fire
  // on a drill-length passage — correctly, because there is no defect there. It
  // still catches a genuinely sprawling task if someone authors a drill against
  // a full-length passage.
  const ONE_PART_TYPES = new Set([
    "summary_completion", "note_completion", "table_completion",
    "flow_chart_completion", "diagram_labeling",
  ]);
  if (ONE_PART_TYPES.has(group.type) && passageBody && answers) {
    const firsts = Object.values(answers).flatMap((v) =>
      answerVariants(v).flatMap((x) => {
        const o = occurrences(passageBody, normText(x));
        return o.length ? [o[0]] : [];
      }),
    );
    if (firsts.length >= 4) {
      const spanChars = Math.max(...firsts) - Math.min(...firsts);
      // Cambridge absolute span over 234 real tasks: p50 1583, p75 2827,
      // p90 3842, p99 5284 characters.
      if (spanChars > 5284)
        err(
          `answers are drawn from ${spanChars} characters of passage — wider than 99% of 234 real Cambridge ` +
          `completion tasks (median 1,583 chars). Official: they "will usually come from one part of the text". ` +
          `Key the task to one or two adjacent paragraphs.`,
        );
      else if (spanChars > 3842)
        warn(
          `answers span ${spanChars} characters — above the p90 of 234 real completion tasks (median 1,583). ` +
          `The candidate should be locating one section, not scanning the whole text.`,
        );
    }
  }

  // 3. MULTI-SELECT SHAPE.
  //
  // "Choose TWO letters, A–E" is ONE question worth two marks: one option
  // pool, one answer array, mirrored across the two question numbers it
  // occupies. 242 of the 245 real Cambridge multi-select groups have exactly
  // one pool shared by every item.
  //
  // Nine shipped drills had a different pool per item — five independent
  // questions inside one group. The renderer takes items[0].options as *the*
  // pool and mirrors one answer across the range, so every question after the
  // first drew no options at all and its key could never be entered: 21
  // questions that render unanswerable.
  if (group.type === "multiple_choice_multi") {
    const pools = new Set(
      (group.items ?? [])
        .map((it) => optionsOf(it.options).map((o) => String(o.text ?? o)).join("|"))
        .filter(Boolean),
    );
    if (pools.size > 1)
      err(
        `multiple_choice_multi has ${pools.size} different option pools across its items — a "Choose TWO letters" ` +
        `task is ONE question with ONE pool, mirrored across the numbers it spans. The renderer shows items[0].options ` +
        `only, so every later question here would draw no options and be unanswerable. Split them into separate drills.`,
      );
    const keys = new Set(Object.values(answers ?? {}).map((v) => JSON.stringify(v)));
    if (pools.size <= 1 && keys.size > 1)
      err(
        `multiple_choice_multi answers differ across the range (${[...keys].join(" vs ")}) — one shared pool means ` +
        `one answer array, repeated for every question number in group.range.`,
      );
    const pool = (optionsOf(group.items?.[0]?.options).length || (group.choices ?? []).length);
    const span = (group.range?.[1] ?? 0) - (group.range?.[0] ?? 0) + 1;
    if (pool && span && pool <= span)
      err(`multiple_choice_multi offers ${pool} options for ${span} answers — there must be distractors`);
  }

  // 4. ABSOLUTE-WORD DISTRACTORS.
  //
  // An option built on "only" / "always" / "never" is ruled out by a candidate
  // who has learned that trick rather than by one who read the passage.
  // Measured: real Cambridge puts an absolute in 1.9% of reading MC options;
  // ours had 5.3% — the prompt already banned them and nothing checked.
  if (group.type === "multiple_choice") {
    const ABSOLUTE = /\b(only|always|never|exclusively|solely|all of|none of|entirely)\b/i;
    for (const it of group.items ?? []) {
      const key = String(answers?.[String(it.number)] ?? "").trim().toUpperCase();
      for (const o of optionsOf(it.options)) {
        if (String(o.label).toUpperCase() === key) continue;
        if (ABSOLUTE.test(String(o.text ?? "")))
          warn(
            `Q${it.number} option ${o.label} is an absolute ("${String(o.text).slice(0, 60)}…") — ` +
            `eliminable without reading the passage. Cambridge does this in 1.9% of options; keep it rare.`,
          );
      }
    }
    for (const it of group.items ?? []) {
      const n = optionsOf(it.options).length;
      if (n && n !== 4)
        warn(`Q${it.number} offers ${n} options — Academic Reading MC is A–D in 91% of real papers (3 options is a Listening shape)`);
    }
  }

  // 5. CONTRACTIONS ARE NEVER TESTED.
  //
  // "Contracted words such as 'they're' will not be tested" (ielts.org).
  // Possessives are a different thing and ARE tested — real keys include
  // "children's books" and "a month's rent" — so this must not fire on them.
  if (answers) {
    const CONTRACTION = /\b\w+'(t|re|ve|ll|m|d)\b/i;
    for (const [num, v] of Object.entries(answers)) {
      for (const one of answerVariants(v)) {
        if (CONTRACTION.test(String(one)))
          err(`answers[${num}]="${one}" contains a contraction — official: contracted words are never tested. Possessives ("month's rent") are fine.`);
      }
    }
  }

  // 6. REUSE RUBRIC.
  //
  // Matching information and matching features may reuse a letter; matching
  // headings and sentence endings never may. When a letter repeats and the
  // pool is *over-supplied*, nothing in the task tells the candidate reuse is
  // allowed, so the rubric has to. When the pool is smaller than the question
  // count the arithmetic already says it — which is why real Cambridge carries
  // the "NB" line on only 71 of its 159 reusing groups, and why this is scoped
  // rather than absolute.
  {
    const vals = Object.values(answers ?? {}).map((v) => String(v));
    const reused = vals.length !== new Set(vals).size;
    const pool = (group.choices ?? []).length;
    const nItems = (group.items ?? []).length;
    if (reused && ["matching_headings", "matching_sentence_endings"].includes(group.type))
      err(`${group.type} reuses an option — official: no ${group.type === "matching_headings" ? "heading" : "ending"} may be used more than once`);
    if (
      reused && ["matching_information", "matching_features"].includes(group.type) &&
      pool >= nItems && !/more than once/i.test(String(group.instructions ?? ""))
    )
      err(
        `a letter is reused and the pool (${pool}) is not smaller than the question count (${nItems}), so nothing signals ` +
        `that reuse is allowed — end the instructions with "NB You may use any letter more than once."`,
      );
  }

  // Matching headings must over-supply, or the last one falls out by elimination.
  if (group.type === "matching_headings") {
    const nc = (group.choices ?? []).length, ni = (group.items ?? []).length;
    if (nc && ni && nc <= ni)
      err(`matching_headings offers ${nc} headings for ${ni} paragraphs — supply at least one distractor`);
  }

  // TFNG/YNNG lose their point without a spread of verdicts.
  if (group.type === "true_false_not_given" || group.type === "yes_no_not_given") {
    const vals = Object.values(answers).map((v) => String(v).toUpperCase());
    if (vals.length >= 4 && new Set(vals).size === 1) err(`all ${vals.length} answers are "${vals[0]}"`);
    else if (vals.length >= 4 && !vals.includes("NOT GIVEN"))
      draftErr(`${vals.length} items and no NOT GIVEN — the NOT GIVEN judgement is the whole point of the type`);
  }

  // The keyed option must not be findable by length. "Pick the longest" is a
  // taught trick, and 41% of the corpus's four-option keys were the uniquely
  // longest option (chance: 25%) until drills:repair-mc-distractors.
  if (group.type === "multiple_choice") {
    const items = group.items ?? [];
    const longest = items.filter((it) => {
      const opts = optionsOf(it.options);
      const keyed = opts.find((o) => o.label === answers[String(it.number)]);
      return keyed && opts.length > 2 && opts.every((o) => o === keyed || String(o.text).length < String(keyed.text).length);
    });
    if (items.length && longest.length > items.length / 2)
      draftErr(`the right answer is the longest option in ${longest.length} of ${items.length} questions (Q${longest.map((it) => it.number).join(", Q")}) — make a wrong option at least as long`);
  }
  if (group.type === "multiple_choice_multi") {
    const first = group.items?.[0];
    const opts = optionsOf(group.choices?.length ? group.choices : first?.options);
    const keys = answers[String(first?.number)];
    if (Array.isArray(keys) && opts.length >= 4) {
      const top = [...opts].sort((a, b) => String(b.text).length - String(a.text).length).slice(0, keys.length).map((o) => o.label);
      if (keys.every((k) => top.includes(k)))
        draftErr(`the ${keys.length} right answers are the ${keys.length} longest options — make a wrong option at least as long`);
    }
  }
}

// ── Answer-key balance ─────────────────────────────────────────────────────
// Layout variety is checked against peers above for the same reason this is:
// one drill cannot be lopsided, only a corpus can. A key that piles onto a
// position the library already over-uses is how listening MC reached 45% B —
// answerable by a student who never pressed play. `npm run drills:validate-keys`
// reports the whole picture; this is the gate on the one file being added.
if (group && answers && keyPositions(group, answers).length) {
  const peers = PEERS.map((d) => ({ id: d.id, skill: "reading", group: d.group, answers: d.answers }));

  const self = { id, skill: "reading", group, answers };
  const before = tally(peers);
  const after = tally([...peers, self]);

  for (const [k, bucket] of after) {
    if (!k.startsWith("reading/")) continue;
    const mine = keyPositions(group, answers).filter((p) => p.poolSize === bucket.poolSize);
    if (!mine.length || group.type !== bucket.type) continue;
    const verdict = balanceVerdict(bucket);
    if (verdict.level === "ok" || verdict.level === "skip") continue;
    const was = before.get(k);
    const wasLevel = was ? balanceVerdict(was).level : "skip";
    // Only complain when *this* drill is what tipped it, or made it worse.
    if (wasLevel === verdict.level && verdict.level === "warn") continue;
    const share = bucket.counts.map(
      (c, i) => `${String.fromCharCode(65 + i)}:${Math.round((100 * c) / bucket.n)}%`,
    ).join(" ");
    const msg = `answer key skews ${k} (${share}, n=${bucket.n}) — move an answer to an under-used letter`;
    if (verdict.level === "error") err(msg);
    else warn(msg);
  }
}

// Another drill already using this exact passage makes the second one a freebie.
for (const other of PEERS) {
  const body = normText((other.doc.data?.passage?.paragraphs ?? []).map((p) => p.text ?? "").join(" "));
  if (body && body === passageBody) warn(`passage is identical to ${other.id}`);
}

console.log(`\n${id} — ${errors} error(s), ${warnings} warning(s)`);
if (errors > 0) { console.log(live ? "Published drill has ERRORs." : "Fix ERRORs before publishing."); process.exit(1); }
console.log(live ? "OK — published drill is clean." : "OK — ready to publish (cambridge:seed-reading).");
