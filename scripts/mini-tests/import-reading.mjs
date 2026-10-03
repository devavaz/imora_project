/**
 * Import the stand-alone reading passages in ~/Desktop/practice into
 * `content/mini-tests/reading/<id>.json`, one file per passage, plus the list
 * index `src/data/mini-tests/reading-index.json`.
 *
 * Output is the Cambridge question model (`ReadingPassage` + `QuestionGroup[]`
 * from `src/lib/drills-wire.ts`) and a reading answer key, so a mini test
 * renders in the same `ReadingExam` shell and is scored by the same
 * `scoreReadingExam` as a Cambridge paper.
 *
 * Source: one HTML page per passage — passage on the left, question sections
 * on the right, every answer printed as `<span class="answer">Answer: X</span>`
 * after the control it belongs to. `listening/` is skipped: reading only.
 *
 * What the import does to each page:
 *   - pairs every "Answer: X" with its control (the rule the source `check.js`
 *     used, plus "9. Answer: X" naming its own question) and snaps closed keys
 *     onto the control's options ("FLASE", "TRỦE", YES on a TRUE box);
 *   - turns the passage into paragraphs, with A/B/C letters and section
 *     headings as labels, and the source's answer-location spans as `evidence`;
 *   - turns each question section into typed groups — TFNG/YNNG, headings,
 *     matching, multiple choice, choose-N, sentence/summary/note/table
 *     completion — with blanks written `N_____` the way the books store them.
 * A page is skipped when it has no answer key, when its questions do not
 * survive conversion intact (every number in range, each with a key), or when
 * its passage is already one of our tests: a mini test must be new reading,
 * not a Cambridge passage under another name (see `alreadyInBooks`).
 *
 * Usage:
 *   node scripts/mini-tests/import-reading.mjs [--source ~/Desktop/practice] [--only <file.html>]
 */

import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { JSDOM } from "jsdom";

function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(process.cwd(), file), "utf-8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env");
loadEnv(".env.local");

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const SOURCE = arg("--source") ? resolve(arg("--source")) : join(homedir(), "Desktop/practice");
const ONLY = arg("--only");
const OUT_DIR = resolve("content/mini-tests/reading");
const INDEX = resolve("src/data/mini-tests/reading-index.json");
const R2_PUBLIC = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "").replace(/\/+$/, "");
if (!R2_PUBLIC) {
  console.error("✗ NEXT_PUBLIC_R2_PUBLIC_URL is not set — images need a public R2 domain");
  process.exit(1);
}
const R2_PREFIX = "mini-tests/reading";

const CONTROL = "select[id^=q], input[type=text][id^=q], input[type=radio][name^=q], input[type=checkbox][name^=q]";
const BLOCK_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "LI", "BLOCKQUOTE", "TABLE", "FIGCAPTION", "PRE"]);
const CONTAINER_TAGS = new Set(["DIV", "SECTION", "ARTICLE", "FIGURE", "UL", "OL", "CENTER", "MAIN", "SPAN", "FONT"]);
const ROMAN = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv)$/i;
const MARK = (q) => `\u0001${q}\u0002`;
const MARK_RE = /\u0001(q\d+)\u0002/g;

const slugify = (file) =>
  file.replace(/\.html$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Collapse whitespace inside lines, keep line breaks, drop soft hyphens. */
const tidy = (s) =>
  s
    .replace(/­/g, "")
    .replace(/ /g, " ")
    .replace(/[ \t\f\v\r]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
const flat = (s) => tidy(s).replace(/\s*\n\s*/g, " ").trim();

const qNum = (q) => Number(q.slice(1));
const ctlKey = (el) => el.id || el.getAttribute("name");
const ctlKind = (el) => (el.tagName === "SELECT" ? "select" : el.getAttribute("type"));

/* ------------------------------------------------------------------ */
/* Answer keys                                                         */
/* ------------------------------------------------------------------ */

const lev = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\.$/, "");

/** "A or B", "A/B", "A// B" — the alternatives one closed key names. */
const closedAlternatives = (w) =>
  w
    .split(/\s*\/\/?\s*|\s+or\s+|\s*;\s*/i)
    .map((x) => x.replace(/[.;]+$/, "").trim())
    .filter(Boolean);

/**
 * Snap a closed question's raw keys onto the control's own option values.
 * Returns null when none match — the control is then retyped as a text box
 * (a drop-down whose options cannot hold its own key is broken in the source).
 */
function snapClosed(options, wants) {
  const SAME = { yes: "true", true: "yes", no: "false", false: "no" };
  const out = new Set();
  for (const a of wants.flatMap(closedAlternatives)) {
    const exact = options.find((o) => fold(o) === fold(a));
    if (exact) {
      out.add(exact);
      continue;
    }
    const twin = SAME[fold(a)];
    const viaTwin = twin && options.find((o) => fold(o) === twin);
    if (viaTwin) {
      out.add(viaTwin);
      continue;
    }
    const near = options.filter((o) => lev(fold(o), fold(a)) <= 2);
    if (near.length === 1 && fold(a).length > 2) out.add(near[0]);
  }
  return out.size ? [...out] : null;
}

/** Letters a "Choose TWO" key names: "B OR D IN EITHER ORDER", "A,B,E,G", "B\D\E". */
function multiLetters(options, wants) {
  const opts = new Map(options.map((o) => [o.trim().toUpperCase(), o]));
  const letters = new Set();
  for (const w of wants) {
    const body = w.replace(/\b(IN\s+)?(EITHER|ANY)\s+ORDER\b/gi, "");
    for (const tok of body.split(/[\s,/\\;&]+|\band\b|\bor\b/i)) {
      const t = tok.replace(/[^A-Za-z]/g, "").toUpperCase();
      if (opts.has(t)) letters.add(opts.get(t));
    }
  }
  return [...letters];
}

/** Pair each "Answer: X" in the questions panel with its control. */
function rawKeys(examEl, controls) {
  const raw = {};
  let last = null;
  const walker = examEl.ownerDocument.createTreeWalker(examEl, 1);
  for (let el = walker.currentNode; el; el = walker.nextNode()) {
    if (el.matches?.(CONTROL)) last = ctlKey(el);
    else if (el.classList?.contains("answer") && last) {
      const text = flat(el.textContent);
      const numbered = text.match(/^(\d+)\.?\s*Answer:\s*/i);
      const target = numbered && controls.has(`q${numbered[1]}`) ? `q${numbered[1]}` : last;
      const want = flat(text.replace(/^(\d+\.?\s*)?Answer:\s*/i, ""));
      if (want) (raw[target] ??= []).push(want);
    }
  }
  return raw;
}

/* ------------------------------------------------------------------ */
/* Text extraction                                                     */
/* ------------------------------------------------------------------ */

/** Text of a node with controls as markers and <br> as line breaks. */
function textOf(node) {
  let out = "";
  const walk = (n) => {
    if (n.nodeType === 3) {
      out += n.nodeValue.replace(/\s+/g, " ");
      return;
    }
    if (n.nodeType !== 1) return;
    if (n.matches(CONTROL)) {
      out += MARK(ctlKey(n));
      return;
    }
    const tag = n.tagName;
    if (tag === "BR") {
      out += "\n";
      return;
    }
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "IMG" || tag === "OPTION") return;
    const block = tag === "P" || tag === "DIV" || tag === "LI" || /^H\d$/.test(tag) || tag === "TR";
    if (block && out && !out.endsWith("\n")) out += "\n";
    if (tag === "TD" || tag === "TH") {
      out += " ";
    }
    n.childNodes.forEach(walk);
    if (block && !out.endsWith("\n")) out += "\n";
  };
  walk(node);
  return tidy(out);
}

/** Block-level pieces of a panel, in reading order. Lists and tables stay one unit each. */
function blocksOf(root) {
  const out = [];
  let loose = null;
  const flush = () => {
    if (loose && loose.text.trim()) out.push(loose);
    loose = null;
  };
  const visit = (n) => {
    if (n.nodeType === 3) {
      if (n.nodeValue.trim()) (loose ??= { el: null, tag: "TEXT", text: "" }).text += n.nodeValue;
      return;
    }
    if (n.nodeType !== 1) return;
    const tag = n.tagName;
    if (tag === "BR") {
      if (loose) loose.text += "\n";
      return;
    }
    if (tag === "IMG") {
      flush();
      out.push({ el: n, tag: "IMG", text: "" });
      return;
    }
    if (BLOCK_TAGS.has(tag)) {
      flush();
      const text = tag === "TABLE" ? "" : textOf(n);
      if (tag === "TABLE" || text) out.push({ el: n, tag, text, list: n.parentElement?.tagName });
      for (const img of tag === "TABLE" ? [] : n.querySelectorAll("img")) out.push({ el: img, tag: "IMG", text: "" });
      return;
    }
    if (CONTAINER_TAGS.has(tag) && [...n.children].some((c) => BLOCK_TAGS.has(c.tagName) || CONTAINER_TAGS.has(c.tagName) || c.tagName === "IMG")) {
      flush();
      n.childNodes.forEach(visit);
      flush();
      return;
    }
    // Inline element at block level (a bare <strong>, <span>, a control).
    const piece = textOf(n);
    if (piece) (loose ??= { el: n, tag: "TEXT", text: "" }).text += piece;
    for (const img of n.querySelectorAll?.("img") ?? []) {
      flush();
      out.push({ el: img, tag: "IMG", text: "" });
    }
  };
  root.childNodes.forEach(visit);
  flush();
  return out.map((b) => ({ ...b, text: tidy(b.text) }));
}

function imageUrl(img) {
  const src = img.getAttribute("src") ?? "";
  const m = src.match(/^(?:\.\/)?images\/([^/?#]+)$/);
  if (m) return `${R2_PUBLIC}/${R2_PREFIX}/${m[1]}`;
  return /^https:\/\//.test(src) ? src : null;
}

/* ------------------------------------------------------------------ */
/* Passage                                                             */
/* ------------------------------------------------------------------ */

const isLabelOnly = (t) => /^(?:(?:paragraph|section)\s+(?:[A-Z]|\d{1,2})|[A-Z])[.):]?$/i.test(t.trim());

function buildPassage(passageEl, title) {
  // Evidence: the source marks the span that answers question N.
  const evidence = {};
  for (const el of passageEl.querySelectorAll("[class*=explainq]")) {
    const text = flat(el.textContent);
    if (!text) continue;
    for (const c of el.classList) {
      const m = c.match(/^explainq(\d+)$/);
      if (m) (evidence[m[1]] ??= []).push(text);
    }
  }
  for (const junk of passageEl.querySelectorAll("script, style, iframe, ins, .ap_container, .google-auto-placed, .ads, .adsTitle, textarea, button"))
    junk.remove();

  const paragraphs = [];
  let pendingLabel = null;
  let subtitle;
  let sawTitle = false;
  for (const b of blocksOf(passageEl)) {
    if (b.tag === "IMG") {
      // Pictures stay where the page put them; a heading waiting for its
      // paragraph keeps waiting rather than labelling the picture.
      const url = imageUrl(b.el);
      if (url) paragraphs.push({ text: "", imageUrl: url });
      continue;
    }
    let text = b.tag === "TABLE" ? tableText(b.el) : b.text;
    text = text.replace(MARK_RE, "").trim();
    if (!text) continue;
    if (!sawTitle && /^H\d$/.test(b.tag) && flat(text).toLowerCase() === title.toLowerCase()) {
      sawTitle = true;
      continue;
    }
    if (isLabelOnly(text)) {
      // "B" / "Paragraph B" → "B"; "Paragraph 2." → "Paragraph 2", a heading like its neighbours.
      const bare = text.trim().replace(/[.):]$/, "");
      pendingLabel = /\d$/.test(bare) ? bare.replace(/^\w/, (c) => c.toUpperCase()) : bare.replace(/^(paragraph|section)\s+/i, "").toUpperCase();
      continue;
    }
    // A short bold-only line is a section heading for the paragraph below it.
    const boldOnly = b.el && /^(P|H\d)$/.test(b.tag) && isEmphasisOnly(b.el) && text.length <= 90 && !/[.!?]$/.test(text);
    if ((boldOnly || /^H\d$/.test(b.tag)) && !pendingLabel && paragraphs.length + (subtitle ? 1 : 0) >= 0) {
      if (!paragraphs.length && !subtitle && !sawTitle && /^H\d$/.test(b.tag)) {
        sawTitle = true; // a second heading above the text reads as the title line
        continue;
      }
      pendingLabel = flat(text);
      continue;
    }
    // "A. In Mexico, …" / "A In Mexico" with the letter in bold.
    let label = pendingLabel;
    pendingLabel = null;
    const lead = b.el ? leadingBoldLetter(b.el) : null;
    if (lead && !label) {
      label = lead;
      text = text.replace(/^[A-Z]\s*[.):]?\s*/, "");
    }
    paragraphs.push(label ? { label, text } : { text });
  }
  const cleaned = stripSiteMatter(paragraphs);
  if (cleaned.leaksQuestions) return { leaksQuestions: true };
  if (!cleaned.paragraphs.some((p) => p.text)) return null;
  return { paragraphs: cleaned.paragraphs, subtitle, evidence };
}

/*
 * What the practice site put inside the passage panel that is not the passage.
 * Measured on the whole set, never guessed: the patterns below are every kind
 * found, each with the tests it was found in.
 */
/** A rule line; everything after it is site footer (contact, dictation, translation links). */
const SITE_RULE = /^[-=_*]{5,}$/;
/** Footer lines that also appear without a rule above them. */
const SITE_FOOTER = /^(if you want to make a better world|you can (practi[cs]e|view)\b.*\b(dictation|translation)\b|ads by\b)/i;
/** The site's answer-explanation tables and notes, which print the key. */
const SITE_EXPLAINER =
  /keywords? in (the )?questions?|similar words in (the )?passage|we can locate the answer|=>\s*the answer|the answer (must|should) be|by using skimming|the question can be (described|rephrased|written)|^\+\s|same meaning (as|with) the question|question statement|take a look at the (\w+ )?sentence|choose the wrong answer/i;
/** An exam instruction printed above the text ("Write your answer in boxes 1-3…"). It belongs to the questions. */
const SITE_INSTRUCTION = /(write your answers? in boxes|on your answer sheet|to answer questions? \d)/i;
/** A question printed in the passage ("Q1: What is…") — the page interleaves its own questions. */
const SITE_QUESTION = /^\s*Q\d+\s*[:.]/;

function stripSiteMatter(paragraphs) {
  const out = [];
  for (const raw of paragraphs) {
    // Line by line first: a footer can sit inside a paragraph, after an
    // advert's address. A rule inside a paragraph (above a glossary) is
    // decoration, not a cut.
    const lines = (raw.text ?? "")
      .split("\n")
      .filter((l) => !SITE_RULE.test(l.trim()))
      .filter((l) => !SITE_FOOTER.test(l.trim()));
    const p = { ...raw, text: lines.join("\n").trim() };
    // An explainer takes its whole paragraph: the rows under its header
    // ("Q5: … | …") are the explainer too.
    if (SITE_EXPLAINER.test(p.text)) {
      if (/^note:?$/i.test(out.at(-1)?.text ?? "")) out.pop();
      continue;
    }
    const t = p.text;
    if (SITE_RULE.test((raw.text ?? "").trim())) break;
    if (!t && !p.imageUrl) continue;
    if (SITE_QUESTION.test(t)) return { leaksQuestions: true, paragraphs: [] };
    if (SITE_FOOTER.test(t) || SITE_EXPLAINER.test(t)) {
      // A "Note:" that only introduced the explainer goes with it.
      if (/^note:?$/i.test(out.at(-1)?.text ?? "")) out.pop();
      continue;
    }
    if (SITE_INSTRUCTION.test(t) && t.length < 300) continue;
    out.push(p);
  }
  return { leaksQuestions: false, paragraphs: out };
}

function isEmphasisOnly(el) {
  const text = flat(el.textContent);
  if (!text) return false;
  const strong = [...el.querySelectorAll("strong, b, h1, h2, h3, h4")].map((s) => flat(s.textContent)).join(" ");
  return flat(strong).length >= text.length - 1;
}

function leadingBoldLetter(el) {
  const first = el.querySelector("strong, b");
  if (!first) return null;
  const before = el.textContent.slice(0, el.textContent.indexOf(first.textContent)).trim();
  if (before) return null;
  const m = flat(first.textContent).match(/^([A-Z])\s*[.):]?$/);
  return m ? m[1] : null;
}

function tableText(table) {
  return [...table.querySelectorAll("tr")]
    .map((tr) => [...tr.children].map((td) => flat(textOf(td)) || " ").join(" | "))
    .filter((row) => row.replace(/[|\s]/g, ""))
    .join("\n");
}

/* ------------------------------------------------------------------ */
/* Question groups                                                     */
/* ------------------------------------------------------------------ */

const INSTRUCTION =
  /^(questions?\s+\d|read (each|the)|complete|choose|write|do the following|look at|match|label|classify|answer the|reading passage|which paragraph|which section|the (reading )?passage has|use no more|no more than|using no more|in boxes|on your answer sheet|true\b|false\b|not given\b|yes\b|no\b|list of|there are more|you may use|note:)/i;

/** The control kind a block belongs to, from its markers. */
function blockKinds(text, kinds) {
  const ks = new Set();
  for (const m of text.matchAll(MARK_RE)) ks.add(kinds.get(m[1]));
  return ks;
}

/** Parse "A  China", "i. Not enough tea…", "c Portugal" lines into a choice pool. */
function parseChoices(lines, wanted /* "letter" | "roman" */) {
  const out = [];
  const isLabel = (t) => (wanted === "roman" ? ROMAN.test(t) : /^[A-Z]$/i.test(t));
  for (const raw of lines) {
    for (const line of raw.split("\n")) {
      // A word-bank table row: "A | aphids | B | agricultural".
      const cells = line.split(/\s*\|\s*/).map((c) => c.replace(/[.):]$/, "").trim());
      if (cells.length > 1) {
        for (let i = 0; i < cells.length - 1; i++) {
          if (isLabel(cells[i]) && cells[i + 1] && !isLabel(cells[i + 1])) {
            out.push({ label: wanted === "roman" ? cells[i].toLowerCase() : cells[i].toUpperCase(), text: line.split(/\s*\|\s*/)[i + 1].trim() });
            i++;
          }
        }
        if (out.length) continue;
      }
      const t = line.replace(MARK_RE, "").trim();
      const m =
        wanted === "roman"
          ? t.match(/^\(?((?:x|ix|iv|v?i{0,3})+)\)?\s*[.):\-–]?\s+(.+)$/i)
          : t.match(/^\(?([A-Z])\)?\s*[.):\-–]?\s+(.+)$/i);
      if (!m || !m[1]) continue;
      if (wanted === "roman" && !ROMAN.test(m[1])) continue;
      out.push({ label: wanted === "roman" ? m[1].toLowerCase() : m[1].toUpperCase(), text: m[2].trim() });
    }
  }
  // A page that prints its list twice — once run together on one line, once a
  // line per item — yields each label twice; the shortest text is the item.
  const best = new Map();
  for (const c of out) if (!best.has(c.label) || c.text.length < best.get(c.label).text.length) best.set(c.label, c);
  return [...best.values()];
}

/**
 * Every option the drop-downs offer must be a choice the reader can see. A
 * pool that misses a few (a parsing gap, an unlabelled row) is completed with
 * the bare letter; one that misses most of them is not trusted at all.
 */
function coverOptions(pool, opts) {
  const byLabel = new Map(pool.map((c) => [fold(c.label), c]));
  const covered = opts.filter((o) => byLabel.has(fold(o))).length;
  if (opts.length && covered < Math.ceil(opts.length * 0.75)) return null;
  const extra = opts.filter((o) => !byLabel.has(fold(o))).map((o) => ({ label: o.trim(), text: o.trim() }));
  return [...pool, ...extra];
}

/** <li> items of the first list in the section, labelled by position. */
function listChoices(blocks, wanted) {
  const lis = blocks.filter((b) => b.tag === "LI" && !MARK_RE.test(b.text));
  MARK_RE.lastIndex = 0;
  if (!lis.length) return [];
  const romans = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv"];
  return lis.map((b, i) => ({
    label: wanted === "roman" ? romans[i] : String.fromCharCode(65 + i),
    text: flat(b.text),
  }));
}

/** "N_____" for the control, the number stripped from wherever the source printed it. */
function blanked(text) {
  return text
    .replace(/(?:\(?\b(\d{1,2})\)?\s*[.:)]?\s*)?\u0001q(\d+)\u0002/g, (_, printed, n) => `${n}_____`)
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** A short, readable stem around one blank, for the navigator and review. */
function snippet(context, n) {
  const i = context.indexOf(`${n}_____`);
  if (i < 0) return `${n}_____`;
  const left = context.slice(0, i).split(/(?<=[.!?:\n])\s*/).pop() ?? "";
  const right = context.slice(i + `${n}_____`.length).split(/(?<=[.!?\n])/)[0] ?? "";
  return flat(`${left.slice(-70)}${n}_____${right.slice(0, 70)}`.replace(/\d+_____/g, (m) => (m === `${n}_____` ? m : " ")));
}

const stripNumber = (t) =>
  t
    .replace(/^\s*\{\d+\}\s*/, "")
    .replace(/^\s*(?:Questions?\s*)?\(?\d{1,2}\)?\s*[.):\-–]?\s*/i, "")
    .replace(/\s+\d{1,2}\s*$/, "")
    .trim();

function classifyText(instructions, blocks, keys) {
  const ins = instructions.toLowerCase();
  if (/flow[\s-]?chart/.test(ins)) return "flow_chart_completion";
  // A table counts only when the boxes are in it; a table without boxes is a word bank.
  if (blocks.some((b) => b.tag === "TABLE" && b.text.includes("\u0001"))) return "table_completion";
  if (/diagram|label/.test(ins)) return "diagram_labeling";
  if (/\bnotes?\b/.test(ins)) return "note_completion";
  if (/\bform\b/.test(ins)) return "form_completion";
  if (/\btable\b/.test(ins)) return "table_completion";
  if (/summary|paragraph below|passage below|text below/.test(ins)) return "summary_completion";
  if (/answer the questions|short answer/.test(ins)) return "short_answer";
  // One numbered box per line reads as sentences; boxes running through prose as a summary.
  const controlBlocks = blocks.filter((b) => keys.some((q) => b.text.includes(MARK(q))));
  const onePerBlock = controlBlocks.every((b) => (b.text.match(MARK_RE) ?? []).length === 1);
  if (/sentence/.test(ins) || onePerBlock) return controlBlocks.every((b) => /\?\s*\u0001/.test(b.text) || /\?\s*$/.test(b.text.replace(MARK_RE, "").trim())) ? "short_answer" : "sentence_completion";
  return "summary_completion";
}

/**
 * One exam-section → one or more groups. Returns null (with a reason) when a
 * section cannot be represented faithfully.
 */
function buildGroups(sectionEl, keyOf, ctl, answers) {
  const imgs = [...sectionEl.querySelectorAll("img")].map(imageUrl).filter(Boolean);
  const blocks = blocksOf(sectionEl).filter((b) => b.tag !== "IMG" && !(/^H2$/.test(b.tag) && /^questions?\b/i.test(b.text)));
  for (const b of blocks) if (b.tag === "TABLE") b.text = tableTextWithMarks(b.el);

  // Split into runs of one control family; prose between runs goes with the run after it.
  const kinds = new Map([...ctl].map(([q, c]) => [q, c.family]));
  const runs = [];
  let cur = { family: null, blocks: [], pre: [] };
  for (const b of blocks) {
    const fam = [...blockKinds(b.text, kinds)][0] ?? null;
    if (fam && cur.family && fam !== cur.family) {
      // Trailing instruction-looking prose belongs to the next run.
      const tail = [];
      while (cur.blocks.length && !blockKinds(cur.blocks.at(-1).text, kinds).size && INSTRUCTION.test(cur.blocks.at(-1).text)) tail.unshift(cur.blocks.pop());
      runs.push(cur);
      cur = { family: fam, blocks: [], pre: tail };
    }
    if (fam && !cur.family) cur.family = fam;
    cur.blocks.push(b);
  }
  if (cur.family) runs.push(cur);

  const groups = [];
  for (const run of runs) {
    const all = [...run.pre, ...run.blocks];
    const firstCtl = all.findIndex((b) => blockKinds(b.text, kinds).size);
    const head = all.slice(0, firstCtl);
    const body = all.slice(firstCtl);
    const keys = [...new Set(body.flatMap((b) => [...b.text.matchAll(MARK_RE)].map((m) => m[1])))].filter((q) => keyOf[q]);
    if (!keys.length) continue;

    const instructionBlocks = [];
    const leadBlocks = [];
    for (const b of head) (INSTRUCTION.test(b.text) && !leadBlocks.length ? instructionBlocks : leadBlocks).push(b);
    const instructions = instructionBlocks.map((b) => b.text.replace(MARK_RE, "")).join("\n").trim();
    const wordLimit = instructions.match(/((?:NO MORE THAN|ONE|TWO|THREE|A NUMBER)[A-Z ,/-]*?(?:WORDS?|NUMBERS?)(?: AND\/OR A NUMBER)?(?: ONLY)?)/)?.[1];
    const family = run.family;
    const g = { range: [0, 0], type: "", instructions };
    if (wordLimit) g.wordLimit = wordLimit.trim();
    if (imgs.length) g.imageUrl = imgs[0];

    if (family === "radio" || family === "checkbox") {
      // Each control name is one question; its stem is the prose since the previous question.
      const stems = new Map();
      const options = new Map();
      // Line by line: some sources put a whole question set in one <p> with <br>s.
      const lines = [...leadBlocks, ...body].flatMap((b) => b.text.split("\n")).map((l) => l.trim()).filter(Boolean);
      const stray = [];
      let pending = [];
      let afterOptions = false;
      for (const line of lines) {
        const segs = line.split(MARK_RE);
        if (segs.length === 1) {
          if (afterOptions) pending = [];
          afterOptions = false;
          pending.push(line);
          continue;
        }
        // segs: [before, q, after, q, after, …]
        for (let i = 1; i < segs.length; i += 2) {
          const q = segs[i];
          if (!stems.has(q)) {
            const own = i === 1 ? segs[0].replace(/\(?\b[A-Z]\)?\s*[.)]?\s*$/, "").trim() : "";
            const isIns = (l) => INSTRUCTION.test(l) && !/\?\s*$/.test(l);
            if (!stems.size) stray.push(...pending.filter(isIns));
            const stemLines = pending.filter((l) => !isIns(l));
            stems.set(q, flat(stripNumber(own) || stemLines.map(stripNumber).join(" ")));
            options.set(q, []);
          }
          const used = options.get(q).length;
          const value = ctl.get(q).els[used]?.getAttribute("value") ?? "";
          let text = segs[i + 1];
          text = text.replace(/\s*\(?\b[A-Z]\)?\s*[.)]?\s*$/, "").replace(/^\s*[.):\-–]\s*/, "");
          options.get(q).push({ label: value.trim(), text: flat(text) || value.trim() });
        }
        afterOptions = true;
      }
      if (!g.instructions && stray.length) g.instructions = stray.join("\n");
      const qs = [...stems.keys()].filter((q) => keyOf[q]);
      if (family === "radio") {
        g.type = "multiple_choice";
        g.items = qs.map((q) => ({
          number: qNum(q),
          prompt: stripNumber(stems.get(q)) || `Question ${qNum(q)}`,
          options: options.get(q).map(({ label, text }) => ({ label, text })),
        }));
        g.range = [qNum(qs[0]), qNum(qs.at(-1))];
      } else {
        for (const q of qs) {
          const marks = keyOf[q].marks;
          const start = qNum(q);
          const opts = options.get(q).map(({ label, text }) => ({ label, text }));
          const prompt = stripNumber(stems.get(q)) || flat(instructions.split("\n").at(-1) ?? "");
          groups.push({
            ...g,
            type: "multiple_choice_multi",
            range: [start, start + marks - 1],
            choices: opts,
            items: Array.from({ length: marks }, (_, i) => ({ number: start + i, prompt, options: opts })),
          });
        }
        continue;
      }
      groups.push(g);
      continue;
    }

    if (family === "select") {
      const opts = [...new Set(keys.flatMap((q) => ctl.get(q).options))];
      const upper = new Set(opts.map((o) => o.trim().toUpperCase()));
      const isSet = (...vals) => [...upper].every((v) => vals.includes(v));
      const controlBlocks = body.filter((b) => blockKinds(b.text, kinds).size);
      // A line per question ("3 [box] statement", "statement [box]") is matching;
      // boxes running through sentences are a summary to complete.
      const lines = controlBlocks.flatMap((b) => b.text.split("\n")).filter((l) => l.includes("\u0001"));
      const midSentence = (l) => {
        const [before, , after = ""] = l.split(MARK_RE);
        const words = (x) => x.replace(MARK_RE, "").trim().split(/\s+/).filter((w) => /[a-z]{2}/i.test(w)).length;
        return words(stripNumber(before)) >= 2 && words(after) >= 2;
      };
      const inline =
        /summary|complete the (notes|text|paragraph)|using the list of words/i.test(instructions) ||
        lines.some((l) => (l.match(MARK_RE) ?? []).length > 1) ||
        lines.filter(midSentence).length > lines.length / 2;
      // The statement is usually on the box's own line; some sources break the
      // line straight after the box, so an empty line falls back to its paragraph.
      const lineOf = (q) => {
        const line = lines.find((l) => l.includes(MARK(q))) ?? "";
        if (/[a-z]{2}/i.test(stripNumber(line.replace(MARK_RE, " ")))) return line;
        const block = controlBlocks.find((b) => b.text.includes(MARK(q)));
        return block ? flat(block.text) : line;
      };
      const proseBlocks = [...leadBlocks, ...body.filter((b) => !blockKinds(b.text, kinds).size)].map((b) => b.text);

      if (isSet("TRUE", "FALSE", "NOT GIVEN")) g.type = "true_false_not_given";
      else if (isSet("YES", "NO", "NOT GIVEN")) g.type = "yes_no_not_given";
      else if (opts.length && opts.every((o) => ROMAN.test(o.trim()))) {
        g.type = "matching_headings";
        const pool = parseChoices(proseBlocks, "roman");
        g.choices = coverOptions(pool.length >= opts.length - 1 ? pool : listChoices(head.concat(body), "roman"), opts);
        if (!g.choices?.length) return [];
      } else if (opts.length && opts.every((o) => /^[A-Z]$/i.test(o.trim()))) {
        let pool = parseChoices(proseBlocks, "letter");
        // Some pages print the list in the same paragraph as the instructions
        // ("…in boxes 6-9.<br>A Early language…<br>B No single…"). Lift it out,
        // so it is a choice list rather than a block of instruction text.
        if (!pool.length) {
          const inIns = parseChoices([g.instructions], "letter").filter((c) => c.text.split(/\s+/).length >= 2);
          if (inIns.length >= 2) {
            pool = inIns;
            const listed = new Set(inIns.map((c) => c.text));
            g.instructions = g.instructions
              .split("\n")
              .filter((l) => !listed.has(l.replace(/^\(?[A-Z]\)?\s*[.):\-–]?\s+/i, "").trim()))
              .join("\n")
              .trim();
          }
        }
        const fromList = pool.length ? pool : listChoices(head.concat(body), "letter");
        const ins = instructions.toLowerCase();
        if (inline) g.type = "summary_completion";
        else if (/which (paragraph|section)|paragraphs?\s*,?\s*[a-z]\s*[-–]\s*[a-z]|sections?\s*[a-z]\s*[-–]\s*[a-z]|contains? the following|following information/.test(ins) && !fromList.length) g.type = "matching_information";
        else if (/ending|complete each sentence|complete the sentences/.test(ins)) g.type = "matching_sentence_endings";
        else if (fromList.length) g.type = "matching_features";
        else g.type = "matching_information";
        g.choices = fromList.length ? coverOptions(fromList, opts) : opts.map((o) => ({ label: o.toUpperCase(), text: o.toUpperCase() }));
        if (!g.choices) return [];
      } else {
        // A word bank in the drop-down itself (summary from a list of words).
        g.type = inline ? "summary_completion" : "sentence_completion";
        g.choices = opts.map((o) => ({ label: o, text: o }));
      }

      if (g.type === "summary_completion") {
        const isBank = (b) => !blockKinds(b.text, kinds).size && parseChoices([b.text], "letter").length >= 2;
        g.context = blanked(
          [...leadBlocks.filter((b) => !INSTRUCTION.test(b.text)), ...body]
            .filter((b) => !isBank(b))
            .map((b) => b.text)
            .join("\n"),
        );
        g.items = keys.map((q) => ({ number: qNum(q), prompt: snippet(g.context, qNum(q)) }));
      } else if (g.type === "sentence_completion") {
        g.items = keys.map((q) => ({ number: qNum(q), prompt: blanked(stripNumber(lineOf(q))) }));
      } else {
        g.items = keys.map((q) => {
          const prompt = flat(stripNumber(stripNumber(lineOf(q)).replace(MARK(q), " ")).replace(MARK_RE, ""));
          return { number: qNum(q), prompt: prompt || `Question ${qNum(q)}` };
        });
      }
      g.range = [qNum(keys[0]), qNum(keys.at(-1))];
      groups.push(g);
      continue;
    }

    // Text boxes.
    g.type = classifyText(instructions, body, keys);
    const lead = leadBlocks.map((b) => b.text);
    if (["summary_completion", "note_completion", "table_completion", "flow_chart_completion", "form_completion", "diagram_labeling"].includes(g.type)) {
      const titleBlock = lead.length && lead[0].length <= 90 && !lead[0].includes("\u0001") ? lead[0] : null;
      if (titleBlock && g.type !== "table_completion") g.title = flat(titleBlock);
      // A box-less table of words under a summary is its word bank: offered as
      // choices when it holds every key, and kept out of the summary text.
      const bank = body.filter((b) => b.tag === "TABLE" && !b.text.includes("\u0001"));
      const words = bank.flatMap((b) => b.text.split(/\n|\s*\|\s*/)).map((w) => w.replace(/\u200b/g, "").trim()).filter(Boolean);
      const keyed = keys.every((q) => {
        const k = answers[qNum(q)];
        return (Array.isArray(k) ? k : [k]).some((v) => words.some((w) => fold(w) === fold(String(v))));
      });
      if (bank.length && keyed) g.choices = words.map((w) => ({ label: w, text: w }));
      const ctxBlocks = [...(titleBlock ? lead.slice(1) : lead), ...body.filter((b) => !(bank.includes(b) && keyed)).map((b) => b.text)];
      g.context = blanked(ctxBlocks.join("\n").replace(/\u200b/g, "").replace(/\n{2,}/g, "\n"));
      g.items = keys.map((q) => ({ number: qNum(q), prompt: snippet(g.context, qNum(q)) }));
      if (g.type === "diagram_labeling" || g.type === "form_completion") {
        // These renderers read item prompts, not a context skeleton.
        g.items = keys.map((q) => ({ number: qNum(q), prompt: snippet(g.context, qNum(q)) }));
        if (g.type === "form_completion") g.type = "note_completion";
        else delete g.context;
      }
    } else if (g.type === "short_answer") {
      g.items = keys.map((q) => {
        const b = body.find((x) => x.text.includes(MARK(q)));
        return { number: qNum(q), prompt: flat(stripNumber(b.text.replace(MARK_RE, " "))) };
      });
    } else {
      g.items = keys.map((q) => {
        const b = body.find((x) => x.text.includes(MARK(q)));
        return { number: qNum(q), prompt: blanked(flat(stripNumber(b.text))) };
      });
    }
    g.range = [qNum(keys[0]), qNum(keys.at(-1))];
    groups.push(g);
  }
  return groups;
}

function tableTextWithMarks(table) {
  return [...table.querySelectorAll("tr")]
    .map((tr) => [...tr.children].map((td) => flat(textOf(td)) || " ").join(" | "))
    .filter((row) => row.replace(/[|\s]/g, ""))
    .join("\n");
}

/* ------------------------------------------------------------------ */
/* Passages we already have                                            */
/* ------------------------------------------------------------------ */

const BOOKS_DIR = resolve("src/data/cambridge/books");
/** Share of 4-word runs two passages have in common, over the shorter one. */
const DUPLICATE_AT = 0.1;
const shingles = (text) => {
  const w = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const out = new Set();
  for (let i = 0; i + 4 <= w.length; i++) out.add(w.slice(i, i + 4).join(" "));
  return out;
};

/**
 * Every reading passage in the Cambridge books, indexed by 4-word run.
 *
 * Why 4-word runs over the shorter text, and why 0.1: measured across the
 * corpus, 418 practice passages share under 4% with any book passage, and
 * every one at 13% or more is the same passage under the same title — our book
 * copies are OCR'd or partly re-typed, so an identical passage can share as
 * little as 13% of its runs. Nothing falls between 4% and 13%.
 */
function bookPassageIndex() {
  const runs = new Map();
  const passages = [];
  for (const book of readdirSync(BOOKS_DIR)) {
    const dir = join(BOOKS_DIR, book);
    let files;
    try {
      files = readdirSync(dir).filter((f) => /^test-\d+\.json$/.test(f));
    } catch {
      continue;
    }
    for (const f of files) {
      const test = JSON.parse(readFileSync(join(dir, f), "utf8"));
      for (const p of test.reading ?? []) {
        const set = shingles((p.paragraphs ?? []).map((x) => x.text ?? "").join(" "));
        if (set.size < 50) continue;
        const i = passages.push({ where: `${book}/${f.replace(/\.json$/, "")} · ${p.title ?? ""}`, size: set.size }) - 1;
        for (const r of set) (runs.get(r) ?? runs.set(r, []).get(r)).push(i);
      }
    }
  }
  return { runs, passages };
}

/** The indexed passage this one copies, or null. */
function alreadyInBooks(index, passage, at = DUPLICATE_AT) {
  const set = shingles(passage.paragraphs.map((p) => p.text).join(" "));
  const hits = new Map();
  for (const r of set) for (const i of index.runs.get(r) ?? []) hits.set(i, (hits.get(i) ?? 0) + 1);
  for (const [i, n] of hits) {
    const share = n / Math.min(set.size, index.passages[i].size);
    if (share >= at) return `${index.passages[i].where} (${Math.round(share * 100)}% shared)`;
  }
  return null;
}

/**
 * The practice set repeats itself too — one article under two titles. Those
 * copies run 46–100% shared; two different articles on one topic (two on
 * yawning) share 17% at most, so within the set the bar is 40%, not 10%.
 */
const REPEAT_AT = 0.4;

function remember(index, passage, where) {
  const set = shingles(passage.paragraphs.map((p) => p.text).join(" "));
  const i = index.passages.push({ where, size: set.size }) - 1;
  for (const r of set) (index.runs.get(r) ?? index.runs.set(r, []).get(r)).push(i);
}

/* ------------------------------------------------------------------ */
/* One page                                                            */
/* ------------------------------------------------------------------ */

function importPage(file) {
  const html = readFileSync(join(SOURCE, file), "utf8");
  const doc = new JSDOM(html).window.document;
  const passageEl = doc.querySelector(".reading-text");
  const examEl = doc.querySelector(".exam-content");
  if (!passageEl || !examEl) return { skip: "no passage/questions panel" };
  const title = flat(doc.querySelector("header h1")?.textContent ?? doc.title.replace(/—.*$/, ""));

  // Controls: kind, options, elements.
  const ctl = new Map();
  for (const el of examEl.querySelectorAll(CONTROL)) {
    const q = ctlKey(el);
    const c = ctl.get(q) ?? { family: ctlKind(el), options: [], els: [] };
    c.els.push(el);
    if (el.tagName === "SELECT") c.options.push(...[...el.options].map((o) => o.value).filter((v) => v.trim()));
    else if (c.family !== "text") c.options.push(el.getAttribute("value") ?? "");
    ctl.set(q, c);
  }

  // Keys, snapped; broken drop-downs become text boxes.
  const raw = rawKeys(examEl, ctl);
  const keyOf = {};
  const answers = {};
  const unkeyed = [];
  for (const [q, wants] of Object.entries(raw)) {
    const c = ctl.get(q);
    if (!c) continue;
    if (c.family === "checkbox") {
      const letters = multiLetters(c.options, wants);
      if (!letters.length) {
        unkeyed.push(q);
        continue;
      }
      const marks = Math.min(wants.length, letters.length);
      keyOf[q] = { marks };
      for (let i = 0; i < marks; i++) answers[qNum(q) + i] = letters;
      continue;
    }
    if (c.family === "text") {
      keyOf[q] = { marks: 1 };
      answers[qNum(q)] = wants.length === 1 ? wants[0] : wants;
      continue;
    }
    const snapped = snapClosed(c.options, wants);
    if (snapped) {
      keyOf[q] = { marks: 1 };
      answers[qNum(q)] = snapped.length === 1 ? snapped[0] : snapped;
    } else if (c.family === "select") {
      const box = doc.createElement("input");
      box.setAttribute("type", "text");
      box.setAttribute("id", q);
      c.els[0].replaceWith(box);
      ctl.set(q, { family: "text", options: [], els: [box] });
      keyOf[q] = { marks: 1 };
      answers[qNum(q)] = wants.length === 1 ? wants[0] : wants;
    } else unkeyed.push(q);
  }
  if (!Object.keys(keyOf).length) return { skip: "no answer key" };

  for (const junk of examEl.querySelectorAll(".answer, a.btn-xs, script, style, iframe, ins, .ap_container, .google-auto-placed, textarea, button")) junk.remove();

  const passage = buildPassage(passageEl, title);
  if (!passage) return { skip: "empty passage" };
  if (passage.leaksQuestions) return { skip: "the passage prints the questions and their answers" };

  const groups = [];
  for (const sec of examEl.querySelectorAll(".exam-section")) {
    sec.querySelector("h2")?.remove();
    groups.push(...buildGroups(sec, keyOf, ctl, answers));
  }
  if (!groups.length) return { skip: "no question groups" };

  // Evidence onto items.
  for (const g of groups)
    for (const it of g.items) {
      const ev = passage.evidence[it.number];
      if (ev?.length) it.evidence = ev.length === 1 ? ev[0] : ev;
    }

  // Integrity: one contiguous run of numbers, each in exactly one group, each keyed.
  groups.sort((a, b) => a.range[0] - b.range[0]);
  const numbers = groups.flatMap((g) => g.items.map((i) => i.number));
  const lo = Math.min(...numbers);
  const hi = Math.max(...numbers);
  const problems = [];
  if (new Set(numbers).size !== numbers.length) problems.push("a number appears twice");
  for (let n = lo; n <= hi; n++) {
    if (!numbers.includes(n)) problems.push(`Q${n} missing`);
    else if (answers[n] === undefined) problems.push(`Q${n} has no key`);
  }
  for (const g of groups) {
    const [a, b] = g.range;
    if (g.items.length !== b - a + 1) problems.push(`group ${a}-${b} item count`);
    if (g.choices && g.type !== "multiple_choice_multi") {
      const labels = new Set(g.choices.map((c) => fold(c.label)));
      for (let n = a; n <= b; n++) {
        const k = answers[n];
        for (const v of Array.isArray(k) ? k : [k]) if (!labels.has(fold(v))) problems.push(`Q${n} key "${v}" not among choices`);
      }
    }
    for (const it of g.items) if (!it.prompt || /^Question \d+$/.test(it.prompt)) problems.push(`Q${it.number} has no question text`);
    // "Label the diagram" with no diagram (the source page lost it) and bare
    // numbered blanks cannot be answered by anyone.
    const bare = (t) => t.replace(/\d*_____/g, "").replace(/[^a-z]/gi, "").length < 4;
    if (/^(diagram|map)_labeling$/.test(g.type) && !g.imageUrl && g.items.some((it) => bare(it.prompt)))
      problems.push(`Q${a}-${b} label a diagram the page does not have`);
    if (g.context) for (let n = a; n <= b; n++) if (!g.context.includes(`${n}_____`)) problems.push(`Q${n} blank not in context`);
  }
  if (problems.length) return { skip: problems.slice(0, 3).join("; ") };

  const key = {};
  for (let n = lo; n <= hi; n++) key[n] = answers[n];

  return {
    title,
    passage: {
      number: 1,
      title,
      ...(passage.subtitle ? { subtitle: passage.subtitle } : {}),
      paragraphs: passage.paragraphs,
      questionRange: [lo, hi],
      groups,
    },
    answers: key,
    unkeyed,
  };
}

function main() {
  if (!existsSync(SOURCE)) {
    console.error(`✗ Source not found: ${SOURCE}`);
    process.exit(1);
  }
  const files = readdirSync(SOURCE)
    .filter((f) => f.endsWith(".html") && f !== "index.html")
    .filter((f) => !ONLY || f === ONLY)
    .sort();
  if (!ONLY) rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(resolve("src/data/mini-tests"), { recursive: true });

  const books = bookPassageIndex();
  const index = [];
  const seen = new Set();
  const skipped = [];
  const duplicates = [];
  const repeats = [];
  const taken = { runs: new Map(), passages: [] };
  const types = {};
  for (const file of files) {
    let r;
    try {
      r = importPage(file);
    } catch (e) {
      r = { skip: `crashed: ${e.message}` };
    }
    if (r.skip) {
      skipped.push(`${file}: ${r.skip}`);
      continue;
    }
    const copy = alreadyInBooks(books, r.passage);
    if (copy) {
      duplicates.push(`${file} = ${copy}`);
      continue;
    }
    const repeat = alreadyInBooks(taken, r.passage, REPEAT_AT);
    if (repeat) {
      repeats.push(`${file} = ${repeat}`);
      continue;
    }
    remember(taken, r.passage, file);
    let id = slugify(file);
    for (let n = 2; seen.has(id); n++) id = `${slugify(file)}-${n}`;
    seen.add(id);
    const body = { id, title: r.title, source: file, passage: r.passage, answers: r.answers };
    if (ONLY) {
      console.log(JSON.stringify(body, null, 1));
      return;
    }
    writeFileSync(join(OUT_DIR, `${id}.json`), JSON.stringify(body, null, 1) + "\n");
    const [lo, hi] = r.passage.questionRange;
    for (const g of r.passage.groups) types[g.type] = (types[g.type] ?? 0) + 1;
    index.push({
      id,
      title: r.title,
      questionCount: hi - lo + 1,
      types: [...new Set(r.passage.groups.map((g) => g.type))],
    });
  }
  if (ONLY) {
    console.log(skipped.join("\n"));
    return;
  }
  index.sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }));
  writeFileSync(INDEX, JSON.stringify(index, null, 1) + "\n");

  console.log(`✓ ${index.length} reading mini tests → ${OUT_DIR}`);
  console.log("  groups by type:", JSON.stringify(types));
  console.log(`  ${duplicates.length} already in our tests, left out:\n  ` + duplicates.join("\n  "));
  console.log(`  ${repeats.length} repeat another practice passage, left out:\n  ` + repeats.join("\n  "));
  if (skipped.length) console.log(`  skipped ${skipped.length}:\n  ` + skipped.join("\n  "));
}

main();
