/**
 * Text comparison and quality scoring shared by every stage of the OCR pipeline.
 *
 * Everything here is pure and deterministic — the verification stages compare
 * engines against each other, so a scorer that drifted between calls would make
 * the whole agreement check meaningless.
 */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * The wordlist is vendored (see web2.README), not read from
 * /usr/share/dict/words.
 *
 * That path exists on macOS and not on ubuntu-latest, which made this module's
 * "pure and deterministic" promise false across machines. It failed in two
 * directions and both were quiet: the OCR tests passed locally and failed on
 * CI, and `cambridge:audit` — the same scorer behind a `--fail-below 0.80`
 * gate — scored every passage as damaged on any box without the file, because
 * an absent list degraded to an empty Set and every real word read as junk.
 */
const WORD_LIST = new URL("./web2.txt", import.meta.url);

/** Fold to a form where two engines' readings of the same page should match. */
export function normalizeForCompare(s) {
  return (s || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // Dotted answer leaders are decoration, not content, and each engine
    // renders them differently — Vision drops them, Tesseract invents words.
    .replace(/[.․…_]{3,}/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokens(s) {
  const n = normalizeForCompare(s);
  return n ? n.split(" ") : [];
}

function multiset(list) {
  const m = new Map();
  for (const t of list) m.set(t, (m.get(t) || 0) + 1);
  return m;
}

function intersectionSize(a, b) {
  let n = 0;
  for (const [k, v] of a) n += Math.min(v, b.get(k) || 0);
  return n;
}

/**
 * Token-multiset precision/recall/F1 between two readings of the same page.
 *
 * Multiset rather than set: a page that repeats "Questions" six times should
 * not be scored as agreeing when one engine found it once.
 */
export function agreement(a, b) {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.length && !tb.length) return { precision: 1, recall: 1, f1: 1, aTokens: 0, bTokens: 0 };
  if (!ta.length || !tb.length) return { precision: 0, recall: 0, f1: 0, aTokens: ta.length, bTokens: tb.length };
  const shared = intersectionSize(multiset(ta), multiset(tb));
  const precision = shared / ta.length;
  const recall = shared / tb.length;
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { precision, recall, f1, aTokens: ta.length, bTokens: tb.length, shared };
}

/** Fraction of `sub`'s tokens that appear (with multiplicity) in `sup`. */
export function coverage(sub, sup) {
  const ts = tokens(sub);
  if (!ts.length) return 1;
  return intersectionSize(multiset(ts), multiset(tokens(sup))) / ts.length;
}

let dictCache = null;
export function dictionary() {
  if (dictCache) return dictCache;
  // Loud, not empty. A missing list used to yield a dictionary of size zero,
  // which is not "no opinion" — it is the opinion that every word is junk,
  // and it reaches the caller as a plausible-looking score.
  if (!existsSync(WORD_LIST)) {
    throw new Error(
      `OCR wordlist missing at ${fileURLToPath(WORD_LIST)} — incomplete checkout.`,
    );
  }
  dictCache = new Set();
  for (const w of readFileSync(WORD_LIST, "utf8").split("\n")) {
    const t = w.trim().toLowerCase();
    if (t) dictCache.add(t);
  }
  return dictCache;
}

/**
 * Candidate base forms for a word, because /usr/share/dict/words is web2 — a
 * 1934 wordlist carrying base forms only. Without this, "presents", "groups",
 * "comparisons" and "organised" all count as misses, which drags every clean
 * English passage down toward the score garbage gets and destroys the
 * separation the whole check depends on.
 */
function* stems(w) {
  yield w;
  if (w.endsWith("'s")) yield w.slice(0, -2);
  if (w.endsWith("ies") && w.length > 4) yield `${w.slice(0, -3)}y`;
  if (w.endsWith("es") && w.length > 3) yield w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss")) yield w.slice(0, -1);
  if (w.endsWith("ed") && w.length > 3) {
    yield w.slice(0, -1); // organised -> organise
    yield w.slice(0, -2); // worked    -> work
    if (w.length > 4 && w[w.length - 3] === w[w.length - 4]) yield w.slice(0, -3); // stopped -> stop
  }
  if (w.endsWith("ing") && w.length > 4) {
    yield w.slice(0, -3); // working -> work
    yield `${w.slice(0, -3)}e`; // making -> make
    if (w.length > 5 && w[w.length - 4] === w[w.length - 5]) yield w.slice(0, -4); // running -> run
  }
  if (w.endsWith("ly") && w.length > 3) yield w.slice(0, -2);
  if (w.endsWith("er") && w.length > 3) yield w.slice(0, -1);
  if (w.endsWith("est") && w.length > 4) yield w.slice(0, -3);
  // British spellings the American wordlist does not carry.
  if (w.includes("ise")) yield w.replace(/ise/g, "ize");
  if (w.includes("isation")) yield w.replace(/isation/g, "ization");
  if (w.includes("our")) yield w.replace(/our/g, "or");
  if (w.endsWith("re") && w.length > 4) yield `${w.slice(0, -2)}er`; // centre -> center
  if (w.endsWith("res") && w.length > 5) yield `${w.slice(0, -3)}er`; // metres -> meter
}

/**
 * Forms no suffix rule can reach, plus words postdating a 1934 wordlist.
 *
 * A closed class, so a list is the honest fix rather than a cleverer stemmer.
 * Measured need: without these, 8% of ordinary English words read as misses,
 * which is the same magnitude as the OCR damage the score is trying to find.
 */
const IRREGULAR = new Set(
  (
    "began begun broke broken brought bought built burnt caught chose chosen came " +
    "did done drew drawn drank drunk drove driven ate eaten fell fallen felt fought " +
    "found flew flown forgot forgotten froze frozen got gotten gave given went gone " +
    "grew grown had heard hid hidden held kept knew known laid led learnt left lent " +
    "let lost made meant met paid put read rode ridden rang rung rose risen ran said " +
    "saw seen sold sent set shone shot showed shown shut sang sung sat slept spoke " +
    "spoken spent stood stole stolen swam taught tore torn told took taken thought " +
    "threw thrown understood woke woken wore worn won wrote written " +
    "children women men feet teeth mice geese lives leaves knives wives halves " +
    "shelves wolves selves loaves thieves calves " +
    "email emails online internet website websites app apps online smartphone " +
    "smartphones laptop laptops download downloads upload uploads blog blogs " +
    "became become box boxes programme programmes pm am " +
    "ok okay"
  ).split(" "),
);

function known(w) {
  if (IRREGULAR.has(w)) return true;
  const dict = dictionary();
  for (const candidate of stems(w)) if (dict.has(candidate)) return true;
  return false;
}

/**
 * Is this a real word?
 *
 * Contractions and hyphenated compounds are checked part by part: stripping the
 * punctuation first turns "you'll" into "youll" and "multiple-choice" into
 * "multiplechoice", neither of which any wordlist carries. Those two shapes
 * alone accounted for most of the apparent misses in this corpus.
 */
export function inDictionary(word) {
  const w = String(word || "").toLowerCase();
  if (!w) return false;
  if (known(w.replace(/[^a-z]/g, ""))) return true;
  // A contraction is judged by its head: the tail ("ll", "nt", "ve") is never a
  // word on its own, so checking both halves would reject "you'll" outright.
  const [head, tail = ""] = w.split(/['\u2019]/);
  if (head !== w && head.length >= 2) {
    // The "n't" family keeps its n on the head: isn't, doesn't, wasn't.
    if (tail.startsWith("t") && head.endsWith("n") && known(head.slice(0, -1))) return true;
    return inDictionary(head);
  }
  const parts = w.split(/-+/).filter((x) => x.length >= 2);
  if (parts.length > 1) return parts.every((part) => known(part));
  return false;
}

/**
 * A literal two-character "\n" where a newline belongs.
 *
 * Not an OCR artefact — a JSON escaping mistake — but it ships to the reader as
 * visible backslash-n in a listening transcript, so it belongs in the same
 * sweep.
 */
const LITERAL_ESCAPE_RE = /\\[nrt]/g;

/** Repeated-character runs ("wwwwww"), the classic dotted-leader misread. */
const RUN_RE = /([a-z])\1{3,}/gi;
/** Case flipping inside a word ("IN AdVANCE", "YOrK") — OCR, never typesetting. */
const CASE_FLIP_RE = /\b[a-z]+[A-Z]{2,}[a-z]*\b|\b[A-Z][a-z]+[A-Z]{2,}\b/g;
/** Answer blanks and table rules are structure, not language; score neither. */
const STRUCTURE_RE = /\d*_{3,}|\|/g;
/**
 * Sentences that begin lower-case, as a share of all sentences.
 *
 * Catches a failure the dictionary cannot: text where every word is real but
 * the passage has been shredded and reassembled out of answer-sheet fragments —
 * "has more opportunities than the averag Reading answer sheet. seeks to
 * Jerstand brain chemistry. nade in the brain." Every clean passage scores near
 * zero here; a paragraph continuing mid-sentence from the previous one costs
 * one segment out of many, which is why this needs several sentences before it
 * counts at all.
 */
function fragmentRate(text) {
  // Completion contexts are lists and tables, not prose. Their items begin
  // lower-case by design ("• show that highest noise levels are on roads") and
  // their rows open with a cell that is not a sentence start ("5th-10th
  // centuries | New technology allowed..."). Measuring those as fragments
  // condemns every correctly transcribed handout in the library.
  const prose = text
    .split(/\n/)
    .filter((line) => !line.includes("|"))
    .filter((line) => !/^\s*(?:[•·▪—–*-]|\(?[a-z0-9]\)|\d+[.)])\s/.test(line))
    .join("\n");
  const segments = prose
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => /[A-Za-z]/.test(s) && s.split(/\s+/).length >= 3);
  if (segments.length < 4) return 0;
  let lower = 0;
  for (const seg of segments) {
    const first = seg.match(/[A-Za-z]/)?.[0];
    if (first && first === first.toLowerCase()) lower++;
  }
  return lower / segments.length;
}

/** Long alphabetic tokens with no vowel at all. */
const NO_VOWEL_RE = /^[bcdfghjklmnpqrstvwxz]{5,}$/i;

/**
 * Composite 0..1 quality score for a page's text, plus the evidence behind it.
 *
 * Used three ways: to decide whether a PDF's own text layer is trustworthy, to
 * rank two engines' readings of the same page, and to flag pages for escalation.
 */
export function qualityScore(text) {
  const raw = (text || "").replace(STRUCTURE_RE, " ");
  const words = raw.split(/\s+/).filter(Boolean);
  if (!words.length) {
      return { score: 0, chars: 0, words: 0, dictRate: 0, lowerDictRate: 0, lowerWords: 0, fragmentRate: 0, truncationRate: 0, runHits: 0, caseFlips: 0, literalEscapes: 0, noVowel: 0, shortRate: 1, nonAsciiRate: 0 };
  }

  let checked = 0;
  let hits = 0;
  let lowerChecked = 0;
  let lowerHits = 0;
  let noVowel = 0;
  let short = 0;
  let truncated = 0;
  for (const w of words) {
    // Keep the joiners: inDictionary needs them to check compounds part by part.
    const token = w.replace(/[^A-Za-z'\u2019-]/g, "").replace(/^[-'\u2019]+|[-'\u2019]+$/g, "");
    const bare = token.replace(/[^A-Za-z]/g, "");
    if (bare.length <= 2) short++;
    // A short lower-case token that is not a word is usually the left half of
    // one: "on this te", "not enough of the we", "the advantages ... disz".
    // Text clipped at a page edge keeps every surviving word real, so the
    // dictionary rate stays high and only these offcuts give it away.
    // Skip anything carrying a digit: an ordinal like "19th" strips to "th",
    // which is not a word and is not a truncation either.
    if (
      bare &&
      bare.length <= 6 &&
      bare === bare.toLowerCase() &&
      !/\d/.test(w) &&
      !inDictionary(token)
    ) {
      truncated++;
    }
    if (bare.length < 3) continue;
    checked++;
    const isWord = inDictionary(token);
    if (isWord) hits++;
    // Capitalised tokens are mostly proper nouns, which no wordlist carries —
    // "Ticuna", "Amazon", "Wheatstone" are misses in clean text as readily as
    // in garbled text. Lower-case tokens have no such excuse: in real English
    // prose they are ~97% dictionary words, so they carry the actual signal.
    if (bare === bare.toLowerCase()) {
      lowerChecked++;
      if (isWord) lowerHits++;
    }
    if (NO_VOWEL_RE.test(bare)) noVowel++;
  }

  const runHits = (raw.match(RUN_RE) || []).length;
  const literalEscapes = ((text || "").match(LITERAL_ESCAPE_RE) || []).length;
  const fragments = fragmentRate(text || "");
  const truncationRate = truncated / words.length;
  const caseFlips = (raw.match(CASE_FLIP_RE) || []).length;
  const nonAscii = (raw.match(/[^\x00-\x7F]/g) || []).length;

  const dictRate = checked ? hits / checked : 0;
  const lowerDictRate = lowerChecked ? lowerHits / lowerChecked : dictRate;
  const shortRate = short / words.length;
  const nonAsciiRate = nonAscii / raw.length;

  // Start from dictionary agreement, then subtract for each garbage signature.
  // The weights are tuned so a clean page scores >0.8 and a page of dotted-leader
  // mush scores <0.5; see text.test.mjs for the fixtures that pin them.
  // Weighted toward the lower-case rate, which proper nouns cannot inflate.
  let score = 0.65 * lowerDictRate + 0.35 * dictRate;
  score -= Math.min(0.3, (runHits / words.length) * 6);
  score -= Math.min(0.2, (caseFlips / words.length) * 8);
  score -= Math.min(0.15, (noVowel / Math.max(checked, 1)) * 4);
  score -= Math.min(0.15, Math.max(0, shortRate - 0.35) * 0.8);
  score -= Math.min(0.35, Math.max(0, fragments - 0.15) * 0.6);
  score -= Math.min(0.25, Math.max(0, truncationRate - 0.015) * 5);

  return {
    score: Math.max(0, Math.min(1, score)),
    chars: raw.length,
    words: words.length,
    dictRate,
    lowerDictRate,
    lowerWords: lowerChecked,
    fragmentRate: fragments,
    truncationRate,
    runHits,
    caseFlips,
    literalEscapes,
    noVowel,
    shortRate,
    nonAsciiRate,
  };
}

/**
 * Is this line verified junk — decoration an OCR engine read as words?
 *
 * Confidence alone is not grounds for deleting a line. Vision returns 0.30 for
 * a lone "1", and on a gap-fill page that "1" is the question number. So a line
 * is only dropped when the evidence is positive: no digits, no dictionary word,
 * and either a repeated-character run or mostly non-alphanumeric characters.
 */
export function isJunk(text, conf) {
  const t = (text || "").trim();
  if (!t) return true;
  if (/\d/.test(t)) return false;
  const hasWord = t
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z]/g, ""))
    .some((w) => w.length >= 3 && inDictionary(w));
  if (hasWord) return false;
  const alnum = (t.match(/[A-Za-z0-9]/g) || []).length;
  if (alnum / t.length < 0.5) return true;
  if (/([a-z])\1{3,}/i.test(t)) return true;
  return typeof conf === "number" && conf < 0.5;
}

/**
 * Quality scoring assumes a Latin script. CJK/Cyrillic pages have no dictionary
 * to hit, so callers must not read `score` as "bad" for them.
 */
export function isLatinScript(text) {
  const letters = (text.match(/[A-Za-zЀ-ӿ぀-ヿ一-鿿가-힯]/g) || []);
  if (!letters.length) return true;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  return latin / letters.length > 0.6;
}
