/**
 * Repair the primary reading from the second engine, at line granularity.
 *
 * Two engines fail differently on the same page. On a degraded scan of a
 * question list, Vision skipped the bracketed numerals "(29)" "31)" "32]"
 * entirely while reading the question text perfectly; Tesseract caught every
 * numeral and misread "30" as "&". Neither reading alone carries all forty
 * question numbers, and a missing question number is not a cosmetic loss — it
 * is the key the structuring step indexes answers by.
 *
 * Token-level agreement will not catch this: seven numerals out of ~350 tokens
 * still scores above any sane threshold. So repair is deliberately narrow and
 * targets exactly the tokens the document-level invariants check —
 * line-opening question numbers and paragraph labels — rather than trying to
 * merge two readings in general, which would let the weaker engine's noise
 * back into the winning text.
 */
import { agreement, isJunk } from "./text.mjs";

/** A question number or paragraph label opening a line, however bracketed. */
const MARKER_RE = /^\s*[([{]?\s*(\d{1,2}|[A-Z])\s*[)\]}.:,]?\s+(?=\S)/;

const MIN_VERTICAL_OVERLAP = 0.5;
const MIN_BODY_AGREEMENT = 0.7;
const MIN_MARKER_CONF = 0.55;

function verticalOverlap(a, b) {
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  const overlap = bottom - top;
  if (overlap <= 0) return 0;
  return overlap / Math.min(a.h, b.h);
}

function horizontalOverlap(a, b) {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.w, b.x + b.w);
  return Math.max(0, right - left) / Math.min(a.w, b.w);
}

function splitMarker(text) {
  const m = text.match(MARKER_RE);
  if (!m) return null;
  return { marker: m[1], body: text.slice(m[0].length) };
}

/**
 * @param primary   lines of the winning engine, in that engine's pixel space
 * @param secondary lines of the second engine, same page and same scale
 * @param exclude   predicate marking lines that must never be repaired
 * @returns { lines, repairs } — `lines` is `primary` with markers restored
 */
export function reconcile(primary, secondary, { maxMarker = 60, exclude = () => false } = {}) {
  if (!secondary?.length) return { lines: primary, repairs: [] };

  const lines = primary.map((l) => ({ ...l }));
  const repairs = [];

  for (const cand of secondary) {
    const split = splitMarker(cand.text);
    if (!split) continue;
    if (cand.conf < MIN_MARKER_CONF) continue;
    // Two-digit numbers only, in a range a question or label could occupy.
    if (/^\d+$/.test(split.marker) && Number(split.marker) > maxMarker) continue;
    if (!split.body.trim() || isJunk(split.body, cand.conf)) continue;
    // A single letter is a paragraph label, and a paragraph starts a sentence.
    // Without this, any stray capital the second engine hallucinates in the
    // margin gets promoted onto a continuation line — which is how "U." landed
    // in front of "provides strong backing for Greenberg's view".
    if (/^[A-Z]$/.test(split.marker) && !/^["'\u2018\u201c(]?[A-Z]/.test(split.body.trim())) continue;

    let best = null;
    let bestScore = 0;
    for (const line of lines) {
      // A folio sitting beside a running head looks exactly like a question
      // number beside its question. Page chrome is never a repair target.
      if (exclude(line)) continue;
      const v = verticalOverlap(cand, line);
      if (v < MIN_VERTICAL_OVERLAP) continue;
      const score = agreement(line.text, split.body).f1;
      if (score > bestScore) {
        bestScore = score;
        best = line;
      }
    }
    if (!best || bestScore < MIN_BODY_AGREEMENT) continue;

    // Already there — either on this line or as its own line in the same row,
    // which is how Vision renders a numeral it did read.
    if (splitMarker(best.text)?.marker === split.marker) continue;
    const inRow = lines.some(
      (l) =>
        l !== best &&
        verticalOverlap(cand, l) >= MIN_VERTICAL_OVERLAP &&
        l.text.trim().replace(/[^A-Za-z0-9]/g, "") === split.marker,
    );
    if (inRow) continue;

    // The marker must sit to the left of the text it introduces.
    if (cand.x >= best.x) continue;

    best.text = `${split.marker}. ${best.text}`;
    best.repaired = true;
    repairs.push({ marker: split.marker, y: best.y, from: "secondary", text: best.text.slice(0, 60) });
  }

  return { lines, repairs };
}

/**
 * Lines the second engine read that the primary has no geometry for at all.
 *
 * Reported rather than merged: an unmatched line is either content the winner
 * missed or noise the loser invented, and only a human looking at the page can
 * tell which. Surfacing them keeps the decision visible instead of silently
 * picking one.
 */
export function unmatched(primary, secondary) {
  const out = [];
  for (const cand of secondary || []) {
    if (isJunk(cand.text, cand.conf)) continue;
    const hit = primary.some(
      (l) => verticalOverlap(cand, l) >= MIN_VERTICAL_OVERLAP && horizontalOverlap(cand, l) > 0.3,
    );
    if (!hit) out.push({ text: cand.text, conf: cand.conf, x: cand.x, y: cand.y });
  }
  return out;
}
