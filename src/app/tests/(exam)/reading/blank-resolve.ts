/**
 * Answer-blank patterns in completion contexts. Supports the forms Cambridge
 * extracts actually use:
 *   1_____   1 _____   1.........   1………
 *   £(2)_____   (3)_____   7 $_____   20£_____
 *   _____   _____ (4)
 *   5_____ , _____ and _____   (multi-part gaps for one question)
 *
 * Capture groups (first non-undefined wins as the question number):
 *   1 = (N) before gap   2 = plain N before gap   3 = (N) after gap
 */
const BLANK_CORE = "(?:_{3,}|\\.{3,}|…+)";
const PLACEHOLDER_RE_SOURCE =
  `(?:£\\s*)?(?:\\((\\d+)\\)|(\\d+))\\.?\\s*(?:£|\\$)?\\s*${BLANK_CORE}` +
  `|(?:${BLANK_CORE})(?:\\s*\\((\\d+)\\))?`;

export function makePlaceholderRe(): RegExp {
  return new RegExp(PLACEHOLDER_RE_SOURCE, "g");
}

function blankQuestionNumber(
  match: RegExpExecArray,
  fallback: number,
): { qNum: number; explicit: number | null } {
  const explicitRaw = match[1] ?? match[2] ?? match[3] ?? null;
  const explicit = explicitRaw != null ? Number(explicitRaw) : null;
  return { qNum: explicit ?? fallback, explicit };
}

/**
 * Cambridge extracts often write both a line label and a numbered blank for the
 * same question, e.g. "9 By using… the 9_____" or "4. 4_____". The input already
 * shows the question number as its placeholder — leave either label and the UI
 * doubles the number. Strip list-style labels that match this blank.
 */
export function stripRedundantBlankNumberLabel(
  preText: string,
  explicit: number,
): string {
  let text = preText;
  // Immediately before the blank: "4. 4_____" / "4 4_____"
  text = text.replace(new RegExp(`\\b${explicit}\\.?\\s*$`), "");
  // Line label at the start of this segment: "9 Sentence… 9_____"
  text = text.replace(
    new RegExp(`^\\s*${explicit}(?:[.)]|\\s)\\s*`),
    "",
  );
  // Prose-joined multi-item contexts: "…sources. 10 In addition… 10_____"
  // Only strip when the number starts a new sentence (capital / open paren).
  text = text.replace(
    new RegExp(
      `([.!?]\\s+)${explicit}(?:[.)]\\s+|\\s+)(?=[A-Z(])`,
      "g",
    ),
    "$1",
  );
  text = text.replace(
    new RegExp(
      `(\\n\\s*)${explicit}(?:[.)]\\s+|\\s+)(?=[A-Z(])`,
      "g",
    ),
    "$1",
  );
  return text;
}

/**
 * Text between two gaps that belong to the *same* question number, e.g.
 * `33_____ and _____` or `5_____ , _____ and _____`. Requires a real connector
 * (and/or/comma/&/dash) — pure whitespace alone means sequential bare blanks.
 */
function isMultiPartConnector(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (/^(?:[\s,;&./–—\-@]|and|or|to|per)+$/i.test(t) && /and|or|to|per|,|&|–|—|@/.test(t.toLowerCase())) {
    return true;
  }
  // One printed word may sit between the gap and its connector:
  // "21_____ whales and _____ whales" is still two parts of question 21.
  return /^[A-Za-z’'-]+\s+(?:and|or|to|per|&)$/i.test(t);
}

type ResolvedBlank = {
  qNum: number;
  explicit: number | null;
  index: number;
  length: number;
};

/** Resolve each blank in `context` to a question number (multi-part aware). */
export function resolveBlankNumbers(
  context: string,
  range: [number, number],
  /** Starting counter for bare blanks (shared across table cells / prose lines). */
  startCounter?: number,
): { blanks: ResolvedBlank[]; nextCounter: number } {
  const re = makePlaceholderRe();
  const blanks: ResolvedBlank[] = [];
  let m: RegExpExecArray | null;
  let counter = startCounter ?? range[0];
  let lastQNum: number | null = null;
  let lastEnd = 0;

  while ((m = re.exec(context)) !== null) {
    const { explicit } = blankQuestionNumber(m, counter);
    const pre = context.slice(lastEnd, m.index);
    let qNum: number;
    if (explicit !== null) {
      qNum = explicit;
      if (counter <= explicit) counter = explicit + 1;
    } else if (lastQNum !== null && isMultiPartConnector(pre)) {
      qNum = lastQNum;
    } else {
      qNum = counter;
      counter += 1;
    }
    blanks.push({
      qNum,
      explicit,
      index: m.index,
      length: m[0].length,
    });
    lastQNum = qNum;
    lastEnd = m.index + m[0].length;
  }
  return { blanks, nextCounter: counter };
}

/** True if a string contains any fillable answer blank. */
export function hasAnswerBlank(text: string): boolean {
  return makePlaceholderRe().test(text);
}

/**
 * Which question numbers in [lo, hi] appear as blanks in `context`.
 * Mirrors renderContextWithBlanks numbering (explicit N, multi-part, positional).
 */
export function contextCoveredNumbers(
  context: string,
  range: [number, number],
): Set<number> {
  const covered = new Set<number>();
  for (const b of resolveBlankNumbers(context, range).blanks) {
    if (b.qNum >= range[0] && b.qNum <= range[1]) covered.add(b.qNum);
  }
  return covered;
}
