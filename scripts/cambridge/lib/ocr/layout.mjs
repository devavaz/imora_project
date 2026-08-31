/**
 * Reading order and page-chrome removal from line geometry.
 *
 * Every producer in this pipeline — the PDF's own text layer, Apple Vision,
 * Tesseract TSV — emits the same `{ text, conf, x, y, w, h }` line record, so
 * one layout engine serves all three.
 *
 * The old scripts cropped every page at `width / 2 + 20` and OCRed the halves.
 * That is wrong twice over: it splits single-column pages down the middle, and
 * on a form it separates labels from their answers. Here a column split has to
 * be *earned* — a vertical band of whitespace only counts as a gutter when not
 * one line in the region crosses it.
 */

import { isJunk } from "./text.mjs";

const MARGIN_BAND = 0.12; // top/bottom fraction searched for running heads
/**
 * A gutter is measured against the type, not the page.
 *
 * A fixed fraction of page width fails on real books: Cambridge 7 sets its
 * reading passages with a 50px gutter on a 2128px page, and a flat 2.5% rule
 * (53px) missed it by three pixels — so every two-column passage in the book
 * came out interleaved. What actually distinguishes a column gutter from a word
 * space is that it dwarfs the type, so scale it by line height and keep a
 * loose page-relative floor as a backstop.
 */
const MIN_GUTTER_FRAC = 0.015;
const MIN_GUTTER_LINES = 0.6; // multiples of median line height
/**
 * A line at least this wide, relative to its region, spans the whole region.
 *
 * Passage titles, footnotes and rules cross the gutter by design. Treating them
 * as proof that there is no gutter is what made every two-column reading
 * passage in Cambridge 7 come out interleaved: excluding them, the gutter is
 * unmistakable; including them, it disappears behind a single title line.
 */
const SPANNING_FRAC = 0.7;
const MAX_DEPTH = 6;

function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function bounds(lines) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const l of lines) {
    x0 = Math.min(x0, l.x);
    y0 = Math.min(y0, l.y);
    x1 = Math.max(x1, l.x + l.w);
    y1 = Math.max(y1, l.y + l.h);
  }
  return { x0, y0, x1, y1 };
}

/**
 * Vertical whitespace bands inside a region that no line crosses.
 *
 * "No line crosses" is the whole test. A table's label/value gap looks exactly
 * like a column gutter until you notice the caption above it spans both sides.
 */
function findGutters(lines, pageWidth, region) {
  if (lines.length < 4) return [];
  const { x0, x1 } = region;
  const span = x1 - x0;
  const lineH = median(lines.map((l) => l.h)) || 1;
  const minGutter = Math.max(pageWidth * MIN_GUTTER_FRAC, lineH * MIN_GUTTER_LINES, 8);
  if (span < minGutter * 3) return [];

  // Occupancy at 1px resolution over the region, then read off the zero runs.
  const occ = new Uint8Array(Math.ceil(span) + 1);
  for (const l of lines) {
    const a = Math.max(0, Math.floor(l.x - x0));
    const b = Math.min(occ.length - 1, Math.ceil(l.x + l.w - x0));
    for (let i = a; i <= b; i++) occ[i] = 1;
  }

  const gutters = [];
  let runStart = -1;
  for (let i = 0; i <= occ.length; i++) {
    const free = i < occ.length && occ[i] === 0;
    if (free && runStart < 0) runStart = i;
    if (!free && runStart >= 0) {
      const width = i - runStart;
      // Interior only: leading/trailing whitespace is margin, not a gutter.
      if (width >= minGutter && runStart > 0 && i < occ.length) {
        gutters.push({ start: x0 + runStart, end: x0 + i, width });
      }
      runStart = -1;
    }
  }
  return gutters;
}

/**
 * Lines per side and band fill required before a gap counts as a column.
 *
 * A table's label/value gap passes the no-crosser test as readily as a real
 * gutter does — that is how the first cut of this file tore "Name" away from
 * the answer beside it. What separates them is bulk: a prose column runs for
 * many lines and its lines fill the band, while table cells are few and short.
 *
 * The asymmetry here is deliberate. Declining to split costs nothing on a
 * single-column page or a table, because the row-major leaf emitter already
 * reads those correctly; splitting wrongly destroys the label/answer pairing.
 * So the bar is set high and only long, full, parallel columns clear it.
 */
/**
 * Rows — distinct vertical bands — required on each side before a gap counts
 * as a column gutter.
 *
 * Raw line count does not work: a five-column table puts several cells on the
 * same side of the gap in one row, so an eight-row table reports fourteen
 * lines on the left and clears any line-count bar a prose column clears.
 * Neither does row parallelism, the obvious next idea — Cambridge sets its two
 * columns on a shared baseline grid, so its prose pairs across the gutter
 * *more* often (93%) than a real table does (63%).
 *
 * Height is what actually separates them. A prose column on a book page runs
 * 30-40 rows; a listening handout's table runs eight.
 */
const MIN_COLUMN_ROWS = 12;
/**
 * Two columns of a text block are set to the same measure, and the gutter
 * between them is a fraction of that measure. A form's label/value gap is the
 * opposite on both counts: the gap dwarfs the value column, and the two sides
 * are nothing like the same width.
 *
 * These replaced a fill-ratio test that looked reasonable and measured nothing:
 * the band edges are derived from where the text actually sits, so the text
 * fills its band by construction and the ratio was ~1.0 for columns and forms
 * alike.
 */
const MIN_COLUMN_BALANCE = 0.5; // narrower column / wider column
const MAX_GUTTER_SHARE = 0.4; // gutter width / narrower column width

/**
 * Split a region into columns, tolerating lines that span the whole region.
 *
 * The gutter is looked for among the narrow lines only; the wide ones are then
 * required to be genuinely full-width. A crosser that is neither — a table
 * caption sitting over a label/value gap — still vetoes the split, which is
 * what keeps forms intact.
 */
function splitVertical(lines, pageWidth) {
  const region = bounds(lines);
  const span = region.x1 - region.x0;
  const narrow = lines.filter((l) => l.w < span * SPANNING_FRAC);
  if (narrow.length < MIN_COLUMN_ROWS) return null;

  const gutters = findGutters(narrow, pageWidth, region);
  if (!gutters.length) return null;
  // Widest gutter first — a book's column gutter is the largest interior gap.
  gutters.sort((a, b) => b.width - a.width);
  for (const g of gutters) {
    const mid = (g.start + g.end) / 2;
    const left = lines.filter((l) => l.x + l.w <= g.start);
    const right = lines.filter((l) => l.x >= g.end);
    const spanning = lines.filter((l) => !left.includes(l) && !right.includes(l));
    if (spanning.some((l) => l.w < span * SPANNING_FRAC)) continue; // a real crosser
    if (Math.min(rows(left).length, rows(right).length) < MIN_COLUMN_ROWS) continue;
    const leftBand = g.start - region.x0;
    const rightBand = region.x1 - g.end;
    const narrowBand = Math.min(leftBand, rightBand);
    if (narrowBand <= 0) continue;
    if (narrowBand / Math.max(leftBand, rightBand) < MIN_COLUMN_BALANCE) continue;
    if (g.width / narrowBand > MAX_GUTTER_SHARE) continue;
    return { columns: [left, right], spanning, gutter: { ...g, mid } };
  }
  return null;
}

const centreY = (l) => l.y + l.h / 2;

/**
 * Emit a two-column region, with spanning lines acting as horizontal dividers.
 *
 * A passage title belongs above both columns and its footnotes below both, so
 * the region is cut into bands at each spanning line and each band is read left
 * column then right column.
 */
function emitColumns(v, pageWidth, depth, trace) {
  const dividers = [...v.spanning].sort((a, b) => a.y - b.y);
  const [left, right] = v.columns;
  const out = [];
  let top = -Infinity;

  const band = (from, to) => {
    const pick = (col) => col.filter((l) => centreY(l) >= from && centreY(l) < to);
    for (const col of [pick(left), pick(right)]) {
      if (col.length) out.push(...orderRegion(col, pageWidth, depth + 1, trace));
    }
  };

  for (const d of dividers) {
    band(top, centreY(d));
    out.push(d.text.trim());
    top = centreY(d);
  }
  band(top, Infinity);
  return out;
}

/** Split on horizontal whitespace wider than normal leading. */
function splitHorizontal(lines) {
  if (lines.length < 3) return null;
  const sorted = [...lines].sort((a, b) => a.y - b.y || a.x - b.x);
  const lineH = median(sorted.map((l) => l.h)) || 1;
  const gapMin = lineH * 1.4;

  const groups = [];
  let current = [sorted[0]];
  let frontier = sorted[0].y + sorted[0].h;
  for (let i = 1; i < sorted.length; i++) {
    const l = sorted[i];
    if (l.y - frontier > gapMin) {
      groups.push(current);
      current = [l];
    } else {
      current.push(l);
    }
    frontier = Math.max(frontier, l.y + l.h);
  }
  groups.push(current);
  return groups.length > 1 ? groups : null;
}

/** Group lines whose vertical centres coincide — i.e. one visual row. */
export function rows(lines) {
  const sorted = [...lines].sort((a, b) => a.y - b.y || a.x - b.x);
  const lineH = median(sorted.map((l) => l.h)) || 1;
  const tol = lineH * 0.6;
  const out = [];
  for (const l of sorted) {
    const centre = l.y + l.h / 2;
    const last = out[out.length - 1];
    if (last && Math.abs(last.centre - centre) <= tol) {
      last.lines.push(l);
      last.centre = (last.centre * (last.lines.length - 1) + centre) / last.lines.length;
    } else {
      out.push({ centre, lines: [l] });
    }
  }
  for (const r of out) r.lines.sort((a, b) => a.x - b.x);
  return out;
}

/**
 * Emit a leaf region as text.
 *
 * A row holding one line is prose and is emitted flush left. A row holding
 * several is a table row, and gets padded to its real column positions so the
 * association between a label and its answer survives into the text file — the
 * thing the old half-page crop destroyed.
 */
function emitLeaf(lines) {
  const region = bounds(lines);
  const charW = median(
    lines.filter((l) => l.text.length > 3).map((l) => l.w / l.text.length),
  ) || 8;
  const out = [];
  for (const row of rows(lines)) {
    if (row.lines.length === 1) {
      out.push(row.lines[0].text.trim());
      continue;
    }
    let buf = "";
    for (const l of row.lines) {
      const col = Math.max(0, Math.round((l.x - region.x0) / charW));
      if (col > buf.length) buf += " ".repeat(col - buf.length);
      else if (buf.length) buf += "  ";
      buf += l.text.trim();
    }
    out.push(buf.trimEnd());
  }
  return out;
}

function orderRegion(lines, pageWidth, depth, trace) {
  if (!lines.length) return [];
  if (lines.length <= 2 || depth >= MAX_DEPTH) return emitLeaf(lines);

  // Vertical before horizontal: in two-column prose the columns run the height
  // of the region, and cutting horizontally first would interleave them.
  const v = splitVertical(lines, pageWidth);
  if (v) {
    trace.columns.push({
      depth,
      mid: Math.round(v.gutter.mid),
      width: Math.round(v.gutter.width),
      spanning: v.spanning.length,
    });
    return emitColumns(v, pageWidth, depth, trace);
  }

  const h = splitHorizontal(lines);
  if (h) return h.flatMap((g) => orderRegion(g, pageWidth, depth + 1, trace));

  return emitLeaf(lines);
}

/**
 * Running heads, folios and footers, identified by repetition across pages.
 *
 * Regex-stripping page chrome (what `patch-reading-from-ocr.mjs` does today)
 * needs a new pattern per book and silently eats body text that happens to
 * match. Repetition in the same margin band across many pages is the actual
 * definition of a running head, and it needs no per-book tuning.
 */
export function findChrome(pages, { minShare = 0.4 } = {}) {
  const counts = new Map();
  const total = pages.length;
  if (total < 3) return new Set();

  for (const page of pages) {
    const seen = new Set();
    for (const l of page.lines) {
      const band = marginBand(l, page.height);
      if (!band) continue;
      const key = `${band}:${chromeKey(l.text)}`;
      if (key.endsWith(":")) continue;
      seen.add(key);
    }
    for (const k of seen) counts.set(k, (counts.get(k) || 0) + 1);
  }

  const chrome = new Set();
  for (const [k, n] of counts) if (n / total >= minShare) chrome.add(k);
  return chrome;
}

function marginBand(line, pageHeight) {
  const centre = line.y + line.h / 2;
  if (centre <= pageHeight * MARGIN_BAND) return "top";
  if (centre >= pageHeight * (1 - MARGIN_BAND)) return "bottom";
  return null;
}

/** Digits vary page to page; the surrounding words are what repeat. */
function chromeKey(text) {
  return (text || "")
    .toLowerCase()
    .replace(/\d+/g, "#")
    .replace(/[^a-z#]+/g, " ")
    .trim();
}

export function isChrome(line, page, chrome) {
  const band = marginBand(line, page.height);
  if (!band) return false;
  const key = chromeKey(line.text);
  if (!key) return true; // pure punctuation/decoration in the margin
  if (/^#+$/.test(key)) return true; // bare folio
  return chrome.has(`${band}:${key}`);
}

/**
 * Order one page's lines into text.
 *
 * `chrome` comes from findChrome() over the whole run; pass an empty set to
 * keep running heads (useful when the caller needs to see them for page-range
 * detection).
 */
export function layoutPage(page, chrome = new Set(), { dropChrome = true, dropJunk = true } = {}) {
  const kept = [];
  const dropped = [];
  for (const l of page.lines) {
    if (!l.text || !l.text.trim()) continue;
    if (dropJunk && isJunk(l.text, l.conf)) {
      dropped.push({ ...l, reason: "junk" });
      continue;
    }
    if (dropChrome && isChrome(l, page, chrome)) {
      dropped.push({ ...l, reason: "chrome" });
      continue;
    }
    kept.push(l);
  }
  const trace = { columns: [] };
  const text = orderRegion(kept, page.width, 0, trace).join("\n").replace(/\n{3,}/g, "\n\n");
  return { text, columns: trace.columns, kept: kept.length, dropped };
}
