/**
 * Blank normalization + coverage for completion groups.
 * Canonical form: N_____  (e.g. 7_____)
 * Matches the UI regex in reading-questions.tsx (PLACEHOLDER_RE_SOURCE).
 */

/** Numbered blank: 7_____, 7 _____, (7)_____, £(7)_____, etc. */
const NUMBERED_BLANK_RE =
  /(?:£\s*)?(?:\((\d+)\)|(\d+))\.?\s*(?:£|\$)?\s*(?:_{3,}|\.{3,}|…+)/g;

/** Trailing numbered blank: _____ (7) */
const TRAILING_NUM_RE = /(?:_{3,}|\.{3,}|…+)\s*\((\d+)\)/g;

/**
 * Normalize every answer gap to canonical `N_____` when a number is present,
 * or plain `_____` for unnumbered gaps.
 */
export function normalizeBlanks(text) {
  if (!text || typeof text !== "string") return text;
  let s = text;

  // Currency / parenthetical forms first
  s = s.replace(/£\s*\((\d+)\)\s*(?:_{2,}|\.{3,}|…+)/g, "£$1_____");
  s = s.replace(/\((\d+)\)\s*(?:_{2,}|\.{3,}|…+)/g, "$1_____");
  s = s.replace(/(\d+)\s*\$\s*(?:_{2,}|\.{3,}|…+)/g, "$1_____");
  s = s.replace(/(\d+)\s*£\s*(?:_{2,}|\.{3,}|…+)/g, "$1_____");

  // "1 O _____" / "1 0 _____" OCR for 10
  s = s.replace(/1\s*[OoОо]\s*(?:_{2,}|\.{3,}|…+)/g, "10_____");

  // Plain "7 _____" / "7....." / "7……"
  // Only treat 1–40 as question numbers — never years like "2006 _____"
  // (that bug glued years into blanks: "In 2006_____" → UI binds Q2006).
  s = s.replace(/\b([1-9]|[1-3][0-9]|40)\s*(?:_{2,}|\.{3,}|…+)/g, "$1_____");

  // "_____ (7)" → "7_____"
  s = s.replace(/(?:_{2,}|\.{3,}|…+)\s*\((\d+)\)/g, "$1_____");

  // Unnumbered underscore gaps → five underscores
  s = s.replace(/_{2,}/g, "_____");

  // Do NOT convert bare "..." / "…" to blanks.
  // Numbered forms (7....., 7 …) are already handled above.
  // Bare trailing ellipses are almost always incomplete MCQ / matching stems
  // ("the human brain has ...", "the purpose is ...") — converting them to
  // _____ makes the reading UI treat A–D radios as word-bank fill-ins.
  // Real unnumbered completion gaps must be written as _____ in source JSON.

  // Unglue years stuck to blanks: "2006_____" → "2006 _____"
  // (years are 1000–9999; question numbers are only 1–40)
  s = s.replace(/\b([12]\d{3})_____(?!\d)/g, "$1 _____");

  // Collapse accidental "7_____ _____" double gaps
  s = s.replace(/(\d+_____)(?:\s*_____)+/g, "$1");

  // [blank] OCR placeholders
  s = s.replace(/(\d+)\.\s*\[blank\]/gi, "$1_____");
  s = s.replace(/\[blank\]/gi, "_____");

  return s;
}

/** Question numbers that appear as numbered blanks in text. */
export function numberedBlankSet(text, lo = 1, hi = 40) {
  const found = new Set();
  if (!text) return found;
  const patterns = [NUMBERED_BLANK_RE, TRAILING_NUM_RE];
  for (const re of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      const n = Number(m[1] ?? m[2]);
      if (Number.isFinite(n) && n >= lo && n <= hi) found.add(n);
    }
  }
  // Also after normalize (N_____ only)
  const simple = /(?<!\d)(\d+)_____/g;
  let sm;
  while ((sm = simple.exec(text)) !== null) {
    const n = Number(sm[1]);
    if (n >= lo && n <= hi) found.add(n);
  }
  return found;
}

/** Count of any blank tokens (numbered or not). */
export function blankTokenCount(text) {
  if (!text) return 0;
  const m = text.match(/(?:_{3,}|\.{3,}|…+|\d+_____)/g);
  return m ? m.length : 0;
}

/**
 * Coverage for a completion group range.
 * Prefers numbered blanks; falls back to blank-token count when unnumbered.
 */
export function coverageReport(context, range) {
  const [lo, hi] = range;
  const expected = [];
  for (let i = lo; i <= hi; i++) expected.push(i);
  const expectedSet = new Set(expected);
  const numbered = numberedBlankSet(context, lo, hi);
  const missing = expected.filter((n) => !numbered.has(n));
  const extra = [...numbered].filter((n) => !expectedSet.has(n)).sort((a, b) => a - b);
  const tokens = blankTokenCount(context);
  const fullNumbered = missing.length === 0;
  const tokenOk = tokens >= expected.length;

  return {
    lo,
    hi,
    expected: expected.length,
    numbered: [...numbered].sort((a, b) => a - b),
    missing,
    extra,
    tokens,
    ok: fullNumbered || tokenOk,
    fullNumbered,
  };
}
