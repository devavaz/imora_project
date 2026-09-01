// Structural checks on a generated admission lesson body.
//
// Used twice: inside `gen-lessons.mjs` as the accept/re-ask gate, and by
// `validate.mjs` over everything already on disk. One implementation, so a
// lesson can never pass generation and fail validation.
//
// These are shape checks, not fact checks — "is this a lesson" rather than "is
// this true". Truth is the dossier's job, `check-numbers.mjs`'s job, and a
// human's.

/** Headings that say nothing about the lesson they sit in. */
const GENERIC_HEADINGS = [
  "kirish",
  "xulosa",
  "amaliyot",
  "asosiy nuqtalar",
  "asosiy fikrlar",
  "umumiy ma’lumot",
  "umumiy malumot",
  "qo’shimcha",
  "yakun",
  "nima qilish kerak",
  "introduction",
  "conclusion",
  "summary",
  "overview",
];

/** Text the model reaches for when it has nothing to say. */
const FILLER = [
  "azizim o’quvchi",
  "aziz o’quvchi",
  "esda tutingki, bilim - bu kuch",
  "omad tilaymiz",
  "muvaffaqiyat kalitini",
];

/**
 * Promises this package may not make.
 *
 * First-person constructions only. The obvious pattern — any form of "kafolat"
 * near "qabul" or "viza" — rejected four correct lessons on the first run,
 * because the sentence the contract most wants them to write is *"hech kim
 * qabulni kafolatlay olmaydi"*. A passive "kafolatlanadi" is likewise usually a
 * fact about a scholarship scheme, not a promise from us. So match only the
 * voice in which a promise can actually be made.
 */
const GUARANTEE_RE = new RegExp(
  [
    "kafolat(?:laymiz|lab beramiz)",
    "kafolat\\s+beramiz",
    "100\\s*(?:%|foiz)\\s*(?:qabul|viza|stipendiya)",
    "albatta\\s+(?:qabul\\s+qilinasiz|olasiz|topasiz)",
    "(?:ishga\\s+joylashtiramiz|ish\\s+topib\\s+beramiz)",
    "(?:qabul|viza)ni\\s+kafolatlaymiz",
  ].join("|"),
  "i",
);

/** Every string a block contributes to the reading time. */
export function blockStrings(block) {
  const out = [];
  const push = (v) => {
    if (typeof v === "string" && v.trim()) out.push(v);
  };
  switch (block?.kind) {
    case "heading":
    case "paragraph":
      push(block.text);
      break;
    case "list":
    case "checklist":
      (block.items || []).forEach(push);
      break;
    case "callout":
      push(block.title);
      push(block.text);
      break;
    case "table":
      (block.head || []).forEach(push);
      (block.rows || []).forEach((r) => (r || []).forEach(push));
      push(block.caption);
      break;
    case "stats":
      (block.items || []).forEach((s) => {
        push(s?.value);
        push(s?.label);
        push(s?.note);
      });
      break;
    case "compare":
      push(block.doTitle);
      push(block.dontTitle);
      (block.doItems || []).forEach(push);
      (block.dontItems || []).forEach(push);
      break;
    case "task":
      push(block.title);
      (block.steps || []).forEach(push);
      push(block.result);
      break;
    case "quote":
      push(block.text);
      push(block.attribution);
      break;
    default:
      break;
  }
  return out;
}

export function lessonText(blocks) {
  return (Array.isArray(blocks) ? blocks : []).flatMap(blockStrings).join(" ");
}

export function wordCount(blocks) {
  return lessonText(blocks).split(/\s+/).filter(Boolean).length;
}

/** Per-kind field validity. Returns a list of complaints, empty when fine. */
function checkShape(block, i) {
  const at = `block ${i + 1} (${block?.kind ?? "no kind"})`;
  const bad = [];
  const strs = (v, name, min) => {
    if (!Array.isArray(v) || v.length < min || v.some((s) => typeof s !== "string" || !s.trim())) {
      bad.push(`${at}: "${name}" must be an array of at least ${min} non-empty strings`);
    }
  };
  const str = (v, name) => {
    if (typeof v !== "string" || !v.trim()) bad.push(`${at}: "${name}" must be a non-empty string`);
  };

  switch (block.kind) {
    case "heading":
    case "paragraph":
      str(block.text, "text");
      break;
    case "list":
    case "checklist":
      strs(block.items, "items", 2);
      break;
    case "callout":
      str(block.text, "text");
      break;
    case "table": {
      strs(block.head, "head", 2);
      if (!Array.isArray(block.rows) || block.rows.length < 2) {
        bad.push(`${at}: "rows" must have at least 2 rows`);
        break;
      }
      const width = Array.isArray(block.head) ? block.head.length : 0;
      // A ragged row does not throw — React renders the short row with missing
      // cells and the table silently misaligns, which is worse than a crash.
      block.rows.forEach((row, j) => {
        if (!Array.isArray(row) || row.length !== width) {
          bad.push(`${at}: row ${j + 1} has ${row?.length ?? 0} cells, head has ${width}`);
        }
      });
      break;
    }
    case "stats":
      if (!Array.isArray(block.items) || block.items.length < 2 || block.items.length > 4) {
        bad.push(`${at}: "items" must hold 2-4 figures`);
        break;
      }
      block.items.forEach((s, j) => {
        if (!s?.value || !s?.label) bad.push(`${at}: figure ${j + 1} needs "value" and "label"`);
      });
      break;
    case "compare":
      str(block.doTitle, "doTitle");
      str(block.dontTitle, "dontTitle");
      strs(block.doItems, "doItems", 2);
      strs(block.dontItems, "dontItems", 2);
      break;
    case "task":
      str(block.title, "title");
      strs(block.steps, "steps", 3);
      break;
    case "quote":
      str(block.text, "text");
      break;
    default:
      break;
  }
  return bad;
}

/**
 * Words that mark a guarantee as SOMEONE ELSE'S, quoted so the reader learns to
 * spot it.
 *
 * The red-flags lesson is entirely about agents promising guaranteed admission,
 * so it must be able to print the promise verbatim — it failed this check twice
 * for doing its job correctly. A guarantee is a violation only when the lesson
 * makes it in its own voice, which reported speech and quotation marks rule out.
 */
const REPORTED_RE =
  /(agent|vositachi|konsalting|reklama|shior|va’da|va'da|de(?:y(?:di|ishadi|sa)|ganda)|yozadi|aytadi|lu(?:qma|qmasi)|qizil bayroq|aldov|yolg’on|yolg'on|firib|ishonmang|hech kim|bunday va)/i;

/**
 * The first guarantee the lesson makes in its own voice, or "" when every match
 * is reported speech.
 */
function unreportedGuarantee(blocks) {
  for (const str of blocks.flatMap(blockStrings)) {
    for (const sentence of str.split(/(?<=[.!?])\s+/)) {
      if (!GUARANTEE_RE.test(sentence)) continue;
      if (REPORTED_RE.test(sentence)) continue;
      // A guarantee inside quotation marks is being shown, not made.
      if (/[«“"][^«»“”"]*(?:kafolat|100\s*(?:%|foiz))/i.test(sentence)) continue;
      return sentence.trim();
    }
  }
  return "";
}

/**
 * @param {unknown} blocks
 * @param {{minWords:number, maxWords:number, kinds:string[]}} opts
 * @returns {string[]} complaints, empty when the lesson is acceptable
 */
export function checkBlocks(blocks, { minWords, maxWords, kinds }) {
  const bad = [];
  if (!Array.isArray(blocks) || blocks.length < 8) {
    return ["the body must be a JSON array of at least 8 blocks"];
  }

  for (const [i, block] of blocks.entries()) {
    if (!block || typeof block !== "object" || !kinds.includes(block.kind)) {
      bad.push(`block ${i + 1}: unknown kind ${JSON.stringify(block?.kind)}`);
      continue;
    }
    bad.push(...checkShape(block, i));
  }
  if (bad.length) return bad;

  const kindsUsed = new Set(blocks.map((b) => b.kind));
  if (blocks[0].kind !== "paragraph") {
    bad.push("the lesson must open with a paragraph block, not a heading");
  }
  if (!kindsUsed.has("task")) {
    bad.push('the lesson must contain at least one "task" block');
  }
  if (kindsUsed.size < 4) {
    bad.push(`only ${kindsUsed.size} block kinds used — use at least 4`);
  }
  const rich = ["table", "stats", "compare", "task"].filter((k) => kindsUsed.has(k));
  if (rich.length < 2) {
    bad.push(`use at least two of table/stats/compare/task (found: ${rich.join(", ") || "none"})`);
  }

  const words = wordCount(blocks);
  if (words < minWords) bad.push(`only ${words} words — the lesson needs ${minWords}-${maxWords}`);
  if (words > maxWords * 1.25) bad.push(`${words} words — well over the ${maxWords}-word ceiling`);

  const generic = blocks
    .filter((b) => b.kind === "heading")
    .map((b) => b.text.trim().toLowerCase().replace(/[:.!?]+$/, ""))
    .filter((h) => GENERIC_HEADINGS.includes(h));
  if (generic.length) {
    bad.push(`generic heading(s): ${generic.join(", ")} — headings must belong to this lesson`);
  }

  const text = lessonText(blocks);
  const lower = text.toLowerCase();
  for (const phrase of FILLER) {
    if (lower.includes(phrase)) bad.push(`remove the filler phrase "${phrase}"`);
  }
  const promise = unreportedGuarantee(blocks);
  if (promise) {
    bad.push(
      `the lesson guarantees an outcome in its own voice — rewrite: "${promise.slice(0, 120)}"`,
    );
  }
  // Markdown leaking into a plain-text renderer ships as literal asterisks.
  if (/\*\*|`|^#{1,6}\s/m.test(text)) {
    bad.push("markdown syntax (**, backticks or #) found — every string is plain text");
  }
  if (/[Ѐ-ӿ]/.test(text)) {
    bad.push("Cyrillic characters found — the package is Uzbek Latin");
  }
  // Every contract specifies o’, g’, ta’lim. The writer emits a straight quote
  // in roughly one lesson in three, and nothing used to notice — which shipped
  // two spellings of the same Uzbek word inside one package, and 2,700 of them
  // across the product before this check existed. The apostrophe is only wrong
  // BETWEEN two letters; a quotation mark has space or punctuation beside it.
  const straight = text.match(/\p{L}'\p{L}/gu);
  if (straight) {
    bad.push(
      `${straight.length} straight apostrophe(s) inside words (e.g. "${straight[0]}") — ` +
        "use the typographic form: o’, g’, ta’lim",
    );
  }

  return bad;
}
