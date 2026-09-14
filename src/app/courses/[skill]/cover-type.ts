/**
 * How each cover sets its own title.
 *
 * This file is **hand-authored and the palette registry is not** — the split
 * is the point. `cover-plates.json` holds what a machine measured off the
 * artwork (dominant colour, an ink that clears AA, how much veil the type
 * needed) and is rewritten wholesale by `scripts/courses/build-cover-plates.mjs`
 * on every run. What face a Venetian grammar treatise sets its title in is not
 * measurable and never will be; it is art direction, and putting it in the
 * generated file would mean losing it the next time a cover is rebuilt.
 *
 * Why it exists at all: with one typeface across the shelf the artwork was
 * twenty-four different books and the type was one template — a 1548 treatise
 * and a 1959 Swiss cover wearing the same grotesque, which is the single thing
 * that made a wall of distinct plates still read as a system output. A cover
 * is a *pairing*. The face belongs to the school the plate is drawn from.
 *
 * A course with no entry here falls back to the app's own Geist in sentence
 * case, which is what every unplated series board already uses — so this is
 * additive and a missing entry costs nothing.
 */

/**
 * The faces, with the one number the layout cannot get from CSS: average
 * character advance in ems, which `fitScale` needs to know how large a title
 * can be set before its longest word runs off the board. Caps are wider than
 * lower-case in every face and have no descenders, so both are measured.
 *
 * Get these wrong and nothing errors — the title simply overshoots the trim,
 * which is exactly how "Imtihonga" ran off the Swiss cover the first time.
 */
export const COVER_FACES = {
  /** Geist — the app's own grotesque. Swiss, De Stijl, Pelican. */
  sans: { css: "var(--font-sans), system-ui, sans-serif", lower: 0.6, upper: 0.72 },
  /** EB Garamond — an old-style serif for the historical plates. */
  serif: { css: "var(--font-cover-serif), Georgia, serif", lower: 0.46, upper: 0.62 },
  /** Archivo Narrow — the condensed grotesque a sleeve or a poster is set in. */
  narrow: { css: "var(--font-cover-narrow), 'Arial Narrow', sans-serif", lower: 0.47, upper: 0.58 },
  /** IBM Plex Mono — a technical monograph. Advance is 0.6em by construction. */
  mono: { css: "var(--font-cover-mono), ui-monospace, monospace", lower: 0.6, upper: 0.6 },
} as const;

export type CoverFace = keyof typeof COVER_FACES;

export interface CoverType {
  face: CoverFace;
  /** Caps where the school sets caps. Changes the advance, so it is measured. */
  upper?: boolean;
  weight: number;
  /** em, as CSS letter-spacing. Negative closes display type up. */
  tracking: number;
  /** Multiplier on the size step, for a face that wants to sit larger or quieter. */
  scale?: number;
}

/**
 * Note what is *not* here: where the title sits. Placement changes which part
 * of the plate the type crosses, so it belongs on the measured side — pass
 * `--place=bottom` to the build script and it lands in `cover-plates.json`
 * beside the ink and the scrims it decided. A face and a tracking cannot move
 * the type off the band that was measured; a placement can.
 */

export const COVER_TYPE: Record<string, CoverType> = {
  // 01 Swiss International Style, Basel 1959 — the grotesque set tight and
  // hung off the left margin, which is the whole of the school.
  "ielts-101": { face: "sans", weight: 700, tracking: -0.035 },

  // 02 An eighteenth-century anatomical atlas, Leiden — a plate is captioned
  // in the book's text face, not labelled in a signwriter's.
  "til-organish-metodikasi": { face: "serif", weight: 500, tracking: -0.005 },

  // 03 An antiquarian gilt-tooled binding, 1830s — a title on a board is
  // stamped, and a stamp is letterspaced caps.
  "eng-yaxshi-kitoblar": { face: "serif", weight: 500, upper: true, tracking: 0.08, scale: 0.86 },

  // 04 De Stijl, 1923 — the lettering is drawn from the same rectangles as the
  // painting: heavy, closed up, and shouting.
  // Caps read a size larger than lower-case at the same point size, and this
  // is the longest title on the shelf; left at full step it wrapped to five
  // lines and walked off the bottom of the band the scrim covers.
  "aniq-fikrlash": { face: "sans", weight: 800, upper: true, tracking: -0.02, scale: 0.84 },

  // 05 Sumi-e on kozo, Kyoto — the one cover where the type must get out of
  // the way of the empty paper, which is the subject.
  "tafakkur-tarzi": { face: "serif", weight: 400, tracking: 0.01, scale: 0.88 },

  // 06 A Blue Note sleeve, Reid Miles 1957 — condensed caps jammed into a
  // corner is the single most recognisable typographic gesture in the set.
  "complete-listening-mastery": { face: "narrow", weight: 700, upper: true, tracking: -0.005 },

  // 07 A Bell Laboratories monograph, 1962 — set on the typewriter the report
  // was written on, letterspaced the way a cover sheet is.
  "ielts-listening-precision-and-fluency": { face: "mono", weight: 500, tracking: 0.04, scale: 0.82 },

  // 08 A Pelican paperback, 1961 — a humanist sans in sentence case, sitting
  // in the blue band the design leaves for it.
  "advanced-academic-listening-strategies": { face: "sans", weight: 600, tracking: -0.02 },

  // 09 An Ordnance Survey cover, 1930s — a map sheet is titled in engraved
  // caps, generously spaced.
  "visual-logic-and-collaborative-discourse": {
    face: "serif", weight: 500, upper: true, tracking: 0.06, scale: 0.88,
  },

  // 10 Italian Futurism, Depero 1927 — the loudest thing on the shelf, and it
  // should be. Condensed black caps, closed up to the point of collision.
  "academic-reading-accelerator": { face: "narrow", weight: 700, upper: true, tracking: -0.01, scale: 1.08 },

  // 11 A Venetian grammar treatise, 1548 — a roman, and (via --place=bottom)
  // set low, because a title page of that century carries its device above and
  // its text below.
  "ielts-reading-linguistic-mastery": { face: "serif", weight: 400, tracking: 0, scale: 0.9 },

  // 12 Victorian publisher's cloth, 1880s — a title on a stamped board is
  // gilt caps. Heavier and closer than the Regency binding at 03: cloth takes
  // a deeper strike than leather and the letter fills out with it.
  "ielts-reading-disciplinary-frameworks": {
    face: "serif", weight: 600, upper: true, tracking: 0.05, scale: 0.82,
  },

  // 13 A Geneva watchmaker's engraved plate — the lettering on a movement
  // drawing is a fine roman at the size the burin can cut, not a display face.
  "reading-clockwork-precision": { face: "serif", weight: 400, tracking: 0.02, scale: 0.88 },

  // 14 Gouaches découpées, Matisse 1947 — Tériade set the Jazz portfolio in a
  // heavy grotesque, and cut paper wants type with the same flat edge.
  "lexical-inference-mastery": { face: "sans", weight: 700, tracking: -0.03 },

  // 15 An architectural cyanotype, 1900 — a title block is lettered by the
  // same hand that drew the plan, on the drafting board's own even advance.
  "academic-writing-blueprint": {
    face: "mono", weight: 400, upper: true, tracking: 0.05, scale: 0.74,
  },

  // 16 Art Deco lacquerwork, Paris 1929 — geometric caps opened right up. The
  // widest tracking on the shelf, which is the period's whole signature.
  "advanced-writing-logic-and-precision": {
    face: "sans", weight: 600, upper: true, tracking: 0.12, scale: 0.78,
  },

  // 17 Isotype, Vienna 1930 — Neurath labelled his charts in an even
  // geometric sans and never shouted; the pictograms carry the emphasis.
  "task-response-and-data-precision": { face: "sans", weight: 500, tracking: -0.005, scale: 0.95 },

  // 18 A Japanese print studio, blind deboss — the plate is one inked crease
  // in a whole sheet of nothing. Type that raised its voice would undo it.
  "task-2-essay-structural-mastery": { face: "sans", weight: 400, tracking: 0.06, scale: 0.8 },

  // 19 William Playfair's statistical atlas, 1801 — an engraved title page of
  // that decade sets a display roman solid, not letterspaced.
  "task-1-visual-types-mastery": { face: "serif", weight: 600, tracking: -0.01, scale: 0.92 },

  // 20 An Art Nouveau stone lithograph, Prague 1898 — Secession lettering is
  // drawn tall and narrow, and (via --place=bottom) it sits inside the
  // cartouche the border leaves empty for it.
  "speaking-confidence-and-fluency": {
    face: "narrow", weight: 500, upper: true, tracking: 0.06, scale: 0.8,
  },

  // 21 Op Art, Bridget Riley 1964 — the catalogues of that moment set their
  // titles in lower-case Helvetica and let the painting do the shouting. The
  // plate needs a 0.7 veil to be readable at all, so the type is already on a
  // solid panel; opening it slightly stops it reading as a caption.
  "ielts-speaking-pragmatics-and-advanced-topics": {
    face: "sans", weight: 500, tracking: 0.02, scale: 0.9,
  },

  // 22 Timurid girih tilework, Samarkand 15c — the veil lays a lapis band over
  // the tiles, which is the panel an inscription actually occupies on a
  // Timurid façade. Light open caps is what goes in one.
  "ielts-speaking-vocabulary-and-functional-mastery": {
    face: "serif", weight: 400, upper: true, tracking: 0.1, scale: 0.76,
  },

  // 23 Uzbek suzani, Nurata — hand-stitched silk on linen, and the one plate
  // on the shelf whose craft is the reader's own. A warm humanist roman set
  // quietly, not caps stamped across somebody's embroidery.
  "ielts-speaking-extended-turn-mastery": {
    face: "serif", weight: 500, tracking: 0.005, scale: 0.9,
  },

  // 24 A sociometric plate from Moreno's "Who Shall Survive?", 1934 — the
  // drawing that founded network analysis, and the one plate on the shelf
  // whose subject is the course's own. A research plate is not titled in the
  // monograph's book face; it is captioned in the condensed gothic a chart
  // legend uses, quietly and letterspaced. Also the mindset shelf's first
  // narrow — its other four are serif, serif, sans, serif.
  "atrofdagi-odamlar": {
    face: "narrow", weight: 600, upper: true, tracking: 0.07, scale: 0.8,
  },
};
