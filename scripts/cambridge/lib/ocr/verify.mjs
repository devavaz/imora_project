/**
 * The three checks.
 *
 * An OCR run that reports nothing but "done" is the problem this module exists
 * to fix: the old pipeline shipped `micancninonanieee Ghoening` into a test
 * file and nothing downstream noticed, because nothing was looking. Each check
 * here answers a different question, and a page has to survive all three before
 * the run will call it clean.
 *
 *   A — agreement    Do two independent engines read this page the same way?
 *   B — quality      Does the winning reading look like language at all?
 *   C — re-read      For anything A or B flagged, does a third, differently
 *                    configured pass settle it — or is the page genuinely bad?
 *
 * Plus two guards that are cheap and catch whole classes of silent corruption:
 * provenance (the emitted text contains no token no engine actually read) and
 * document invariants (question numbers run 1..N without gaps or repeats).
 */
import { agreement, coverage, qualityScore, isLatinScript } from "./text.mjs";

export const DEFAULTS = {
  minAgreement: 0.82, // token F1 between the two engines
  minQuality: 0.75, // composite score from text.mjs; clean prose lands 0.95+
  minChars: 40, // below this a page is treated as blank, not bad
  minProseWords: 25, // below this there is not enough prose to score
};

/**
 * Check 0 — the engine returned something at all.
 *
 * Apple Vision hands back an empty result, with no error, when the system
 * recognition service is under contention — two large runs at once is enough.
 * A whole book once scored "178 pages, 178 pass" while 171 of them were blank,
 * because a blank page trips the near-blank skip in check B and the no-second-
 * engine skip in check A, and three skips read as success.
 *
 * A genuinely blank page in an exam book is rare and cheap to acknowledge in
 * the report; silently passing an empty extraction is not.
 */
export function checkExtraction(reading, page) {
  const lines = reading?.lines?.length ?? 0;
  if (lines > 0) return { name: "extraction", status: "pass", lines };
  return {
    name: "extraction",
    status: page?.source === "native" ? "flag" : "fail",
    detail: "engine returned no text for this page",
    lines: 0,
  };
}

/** Check A — cross-engine consensus. */
export function checkAgreement(primary, secondary, opts = {}) {
  const { minAgreement } = { ...DEFAULTS, ...opts };
  if (!secondary || !secondary.text?.trim()) {
    return { name: "agreement", status: "skip", detail: "no second engine reading" };
  }
  const a = agreement(primary.text, secondary.text);
  // Recall of the *other* engine matters more than raw F1: the failure that
  // hurts is text one engine found and the winner missed entirely.
  const missed = 1 - coverage(secondary.text, primary.text);
  return {
    name: "agreement",
    status: a.f1 >= minAgreement ? "pass" : "flag",
    f1: round(a.f1),
    precision: round(a.precision),
    recall: round(a.recall),
    missedFromOther: round(missed),
    engines: [primary.engine, secondary.engine],
  };
}

/** Check B — does the winning reading look like language? */
export function checkQuality(reading, opts = {}) {
  const { minQuality, minChars, minProseWords } = { ...DEFAULTS, ...opts };
  const q = qualityScore(reading.text);
  if (q.chars < minChars) {
    return { name: "quality", status: "skip", detail: "near-blank page", chars: q.chars };
  }
  if (q.lowerWords < minProseWords) {
    // A form or a timetable is mostly proper nouns, single-letter options and
    // answer blanks. There is nothing for a dictionary to judge, and scoring it
    // anyway flags every listening handout in the book.
    return { name: "quality", status: "skip", detail: "too little prose to score", proseWords: q.lowerWords };
  }
  if (!isLatinScript(reading.text)) {
    // The scorer is dictionary-driven; a CJK or Cyrillic page has nothing to
    // hit and would score 0 for reasons that say nothing about its accuracy.
    return { name: "quality", status: "skip", detail: "non-Latin script", chars: q.chars };
  }
  return {
    name: "quality",
    status: q.score >= minQuality ? "pass" : "flag",
    score: round(q.score),
    dictRate: round(q.dictRate),
    runHits: q.runHits,
    caseFlips: q.caseFlips,
    chars: q.chars,
  };
}

/**
 * Check C — adjudicate a flagged page with a third reading.
 *
 * The third pass must not be a rerun of the first: the caller renders at a
 * different resolution and disables Vision's language model, so a shared
 * mistake means the page really is that bad rather than that one configuration
 * has a blind spot.
 */
export function checkReread(primary, secondary, reread, opts = {}) {
  const { minAgreement } = { ...DEFAULTS, ...opts };
  if (!reread || !reread.text?.trim()) {
    return { name: "reread", status: "skip", detail: "no third reading" };
  }
  const withPrimary = agreement(primary.text, reread.text).f1;
  const withSecondary = secondary?.text ? agreement(secondary.text, reread.text).f1 : 0;

  let status;
  let resolution;
  if (withPrimary >= minAgreement) {
    status = "pass";
    resolution = "primary-confirmed";
  } else if (withSecondary >= minAgreement && withSecondary > withPrimary) {
    status = "flag";
    resolution = "prefer-secondary";
  } else {
    status = "fail";
    resolution = "no-consensus";
  }
  return {
    name: "reread",
    status,
    resolution,
    withPrimary: round(withPrimary),
    withSecondary: round(withSecondary),
    engine: reread.engine,
  };
}

/**
 * Guard — every token in the emitted text was actually read by the engine.
 *
 * Layout only reorders lines and pads with spaces, so this must hold exactly.
 * It is here to fail loudly if a future cleaning step starts rewriting content
 * rather than arranging it.
 */
export function checkProvenance(text, lines) {
  const source = lines.map((l) => l.text).join(" ");
  const cov = coverage(text, source);
  return {
    name: "provenance",
    status: cov >= 0.999 ? "pass" : "fail",
    coverage: round(cov),
  };
}

/**
 * A question number opening a line: "7." / "7)" / "7   " before real text.
 *
 * Two digits at most, and never a bare number followed by another number —
 * that shape is a table row (catalogue no. 664, quantity 6), not question 66.
 */
const QUESTION_RE = /^\s{0,12}(\d{1,2})(?:\s*[.)]\s+|\s{2,})(?=[A-Za-z"'\u2018\u201c])/;

/** Question numbers that begin a line, in document order. */
export function questionNumbers(text) {
  const out = [];
  for (const line of text.split("\n")) {
    const m = line.match(QUESTION_RE);
    if (m) out.push(Number(m[1]));
  }
  return out;
}

/**
 * Document invariants across the whole run.
 *
 * An IELTS test numbers its questions 1..40 exactly once each. A gap means a
 * page or a column was lost; a repeat usually means a page was OCRed twice or a
 * column was read in both halves of an old width/2 crop.
 */
export function verifyDocument(pages, { expectQuestions = null } = {}) {
  const all = [];
  for (const p of pages) for (const n of questionNumbers(p.text)) all.push({ n, page: p.page });

  const seen = new Map();
  const duplicates = [];
  for (const { n, page } of all) {
    if (seen.has(n)) duplicates.push({ number: n, pages: [seen.get(n), page] });
    else seen.set(n, page);
  }

  const found = [...seen.keys()].sort((a, b) => a - b);
  const gaps = [];
  // A page range of pure passage text has no numbered questions at all; that is
  // not a gap, it is a different kind of page.
  let lo = 0;
  let hi = 0;
  if (found.length || expectQuestions) {
    hi = expectQuestions ?? Math.max(...found);
    lo = expectQuestions ? 1 : Math.min(...found);
    for (let i = lo; i <= hi; i++) if (!seen.has(i)) gaps.push(i);
  }

  // Out-of-order numbering is the signature of interleaved columns.
  let inversions = 0;
  for (let i = 1; i < all.length; i++) if (all[i].n < all[i - 1].n) inversions++;

  const blank = pages.filter((p) => p.text.trim().length < DEFAULTS.minChars).map((p) => p.page);

  return {
    questionsFound: found.length,
    range: found.length ? [Math.min(...found), Math.max(...found)] : null,
    gaps,
    duplicates,
    inversions,
    blankPages: blank,
    status: gaps.length === 0 && duplicates.length === 0 && inversions === 0 ? "pass" : "flag",
  };
}

/** A page's verdict is the worst of its checks. */
export function verdict(checks) {
  if (checks.some((c) => c.status === "fail")) return "fail";
  if (checks.some((c) => c.status === "flag")) return "review";
  return "pass";
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}
