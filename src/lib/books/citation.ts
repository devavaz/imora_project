/**
 * Citations into the corpus — parsing, and the one check that matters.
 *
 * Pure. No I/O, no React, no db: the authoring script, the validator and the
 * renderer all need this, and two of the three run outside Next.
 *
 * THE CHECK THAT MATTERS
 *
 * A worked example is only worth more than an invented one if the line it
 * quotes is genuinely in the passage. A model asked to "quote the sentence
 * that decides this" will paraphrase it about a third of the time — tidying a
 * clause, dropping a hedge, fixing a comma — and a tidied quotation is exactly
 * the wrong thing to teach from, because the hedge it dropped is often the
 * word the answer turns on. `spanIsVerbatim` is therefore not a formality; it
 * is the difference between a textbook and a plausible one, and
 * `books:validate` fails a chapter on it.
 *
 * Matching is whitespace-insensitive and quote-insensitive and nothing else.
 * Curly quotes, non-breaking spaces and line wrapping are typography; a
 * changed word is a changed claim.
 */

/** `drill:<id>#<n>` for one item, `drill:<id>` for a whole set. */
const ITEM_RE = /^drill:([A-Za-z0-9._-]+)#(\d+)$/;
const SET_RE = /^drill:([A-Za-z0-9._-]+)$/;

export interface ParsedCitation {
  kind: "item" | "set";
  drillId: string;
  /** Absent on a set citation. */
  number?: number;
}

export function parseCitation(cite: string): ParsedCitation | null {
  const item = ITEM_RE.exec(cite);
  if (item) {
    const number = Number(item[2]);
    if (!Number.isInteger(number) || number < 1 || number > 40) return null;
    return { kind: "item", drillId: item[1], number };
  }
  const set = SET_RE.exec(cite);
  if (set) return { kind: "set", drillId: set[1] };
  return null;
}

export function formatCitation(drillId: string, number?: number): string {
  return number === undefined ? `drill:${drillId}` : `drill:${drillId}#${number}`;
}

/**
 * Typography flattened, words untouched.
 *
 * Curly quotes and dashes fold to their ASCII form, every run of whitespace
 * (including the non-breaking space a copy-paste out of a rendered page
 * carries) becomes one space, and the result is trimmed. Case is left alone on
 * purpose: a quotation that silently changed "The" to "the" has been retyped
 * rather than copied, and the point of the check is that nobody retyped it.
 */
export function flattenTypography(s: string): string {
  return s
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Is `span` present in `haystack`, word for word? */
export function spanIsVerbatim(span: string, haystack: string): boolean {
  const needle = flattenTypography(span);
  if (needle.length === 0) return false;
  return flattenTypography(haystack).includes(needle);
}

/**
 * Split `text` into the run before the span, the span, and the run after — so
 * a renderer can mark the evidence inside its own paragraph without a regular
 * expression built from user text.
 *
 * Returns `null` when the span is not there, which is the caller's signal to
 * render the paragraph unmarked rather than to throw. A chapter that reached
 * production with a drifted quotation should read as a plain paragraph, not as
 * a stack trace; `books:validate` is where that is supposed to be caught.
 */
export function markSpan(
  text: string,
  span: string,
): { before: string; match: string; after: string } | null {
  const flatText = flattenTypography(text);
  const flatSpan = flattenTypography(span);
  const at = flatText.indexOf(flatSpan);
  if (at === -1) return null;
  return {
    before: flatText.slice(0, at),
    match: flatText.slice(at, at + flatSpan.length),
    after: flatText.slice(at + flatSpan.length),
  };
}
