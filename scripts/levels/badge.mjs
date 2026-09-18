/**
 * The badge chrome: silhouette, metal, enamel well, specular highlight.
 *
 * Everything here is shared by all fifteen badges, which is the whole argument
 * for drawing them rather than generating them. Fifteen separately generated
 * images drift — different rim weights, different highlight angles, a shield
 * that came back rounder than the last one — and the only defence is to
 * regenerate until they agree. Here the rim weight *is* one number, so they
 * cannot disagree.
 *
 * Read with `motifs.mjs` (what goes inside) and `data.mjs` (which colours).
 *
 * ── Why the fills are interpolated rather than held in CSS variables ───────
 * A `--metal` custom property set once on a group would read better than
 * threading `m` through every shape function. It does not work: `var()` resolves
 * in CSS property values, and a *presentation attribute* (`fill="var(--m)"`) is
 * not reliably one across renderers — and these ship as standalone documents
 * behind an `<img>`, where there is no stylesheet to fall back on. Generated
 * code has nothing to gain from the indirection anyway.
 */

import { MOTIF, TIERS } from "./data.mjs";
import { MOTIFS } from "./motifs.mjs";

/* ── colour ────────────────────────────────────────────────────────────── */

/** Blend towards white, for the lit edge of a metal rim. */
function lighten(h, amount) {
  const out = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16))
    .map((c) => Math.round(c + (255 - c) * amount));
  return "#" + out.map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/* ── silhouettes ───────────────────────────────────────────────────────── */

const SHIELD = "M18 16 H82 V50 Q82 78 50 94 Q18 78 18 50 Z";
const CROWN = "M33 18 V4 L42 12 L50 2 L58 12 L67 4 V18 Z";

function star(cx, cy, outer, inner, points, rotate = -Math.PI / 2) {
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / points) * i + rotate;
    d += (i ? "L" : "M") + (cx + r * Math.cos(a)).toFixed(2) + " " + (cy + r * Math.sin(a)).toFixed(2) + " ";
  }
  return d + "Z";
}

/**
 * A laurel branch: a curved spine with four leaves along it, two flanking the
 * crest. Drawn rather than approximated with a single ellipse, because at 128px
 * an ellipse reads as a blob, and Legend is the tier a reader looks at longest.
 */
function laurel(side, m) {
  const s = side === "left" ? -1 : 1;
  const x = 50 + s * 34;
  const cx = 50 + s * 44;
  let out = `<path d="M${x} 32 Q${cx} 54 ${x - s * 2} 76" fill="none" stroke="${m}" stroke-width="4" stroke-linecap="round"/>`;
  for (let i = 0; i < 4; i++) {
    const t = 0.14 + i * 0.24;
    const px = ((1 - t) ** 2 * x + 2 * (1 - t) * t * cx + t ** 2 * (x - s * 2)).toFixed(1);
    const py = ((1 - t) ** 2 * 32 + 2 * (1 - t) * t * 54 + t ** 2 * 76).toFixed(1);
    out += `<ellipse cx="${px}" cy="${py}" rx="7.5" ry="4" fill="${m}" transform="rotate(${s * 62} ${px} ${py})"/>`;
  }
  return out;
}

/**
 * Each silhouette answers three questions: the outer metal shape, the enamel
 * field inside it, and where a highlight falls on the rim.
 *
 * `fit` is how far the motif has to shrink to sit inside that field. The motifs
 * are all drawn for a circle; a shield and a crest taper, so the same drawing
 * spills out of the bottom corners at full size. Scaling per silhouette is what
 * lets one motif library serve five shapes — and the clip is the guarantee,
 * since a motif tuned by eye on a circle is exactly the kind of thing that
 * quietly overhangs a crest.
 */
const SHAPES = {
  circle: {
    rim: (t, m) => `<circle cx="50" cy="50" r="46" fill="${m}"/>`,
    field: (L, t, m, s) =>
      `<circle cx="50" cy="50" r="37" fill="${s}"/><circle cx="50" cy="50" r="35.5" fill="${L.field}"/>`,
    clip: `<circle cx="50" cy="50" r="35.5"/>`,
    shine: `<path d="M18 38 A34 34 0 0 1 40 16" fill="none" stroke="#FFF" stroke-opacity=".45" stroke-width="5" stroke-linecap="round"/>`,
    fit: [1, 0],
  },
  rosette: {
    rim: (t, m) => {
      let bumps = "";
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        bumps += `<circle cx="${(50 + 42 * Math.cos(a)).toFixed(2)}" cy="${(50 + 42 * Math.sin(a)).toFixed(2)}" r="11" fill="${m}"/>`;
      }
      return bumps + `<circle cx="50" cy="50" r="41" fill="${m}"/>`;
    },
    field: (L, t, m, s) =>
      `<circle cx="50" cy="50" r="34" fill="${s}"/><circle cx="50" cy="50" r="32.5" fill="${L.field}"/>`,
    clip: `<circle cx="50" cy="50" r="32.5"/>`,
    shine: `<path d="M22 40 A31 31 0 0 1 42 20" fill="none" stroke="#FFF" stroke-opacity=".45" stroke-width="4.5" stroke-linecap="round"/>`,
    fit: [0.94, 0],
  },
  shield: {
    rim: (t, m) => `<path d="${SHIELD}" fill="${m}"/>`,
    field: (L, t, m, s) =>
      `<path d="${SHIELD}" fill="${s}" transform="translate(50,55) scale(.79) translate(-50,-55)"/>` +
      `<path d="${SHIELD}" fill="${L.field}" transform="translate(50,55) scale(.76) translate(-50,-55)"/>`,
    clip: `<path d="${SHIELD}" transform="translate(50,55) scale(.76) translate(-50,-55)"/>`,
    shine: `<path d="M23 21 V50 Q23 66 34 76" fill="none" stroke="#FFF" stroke-opacity=".4" stroke-width="4.5" stroke-linecap="round"/>`,
    fit: [0.72, -2],
  },
  star8: {
    rim: (t, m) => `<path d="${star(50, 50, 47, 34, 8)}" fill="${m}"/>`,
    field: (L, t) =>
      `<circle cx="50" cy="50" r="31" fill="${t.ring}"/><circle cx="50" cy="50" r="27" fill="${L.field}"/>`,
    clip: `<circle cx="50" cy="50" r="27"/>`,
    shine: `<path d="M27 42 A24 24 0 0 1 42 27" fill="none" stroke="#FFF" stroke-opacity=".4" stroke-width="4" stroke-linecap="round"/>`,
    fit: [0.85, 0],
  },
  crest: {
    rim: (t, m) =>
      laurel("left", m) + laurel("right", m) +
      `<path d="${CROWN}" fill="${m}"/><path d="${SHIELD}" fill="${m}"/>`,
    field: (L, t) =>
      `<path d="${SHIELD}" fill="${t.ring}" transform="translate(50,55) scale(.77) translate(-50,-55)"/>` +
      `<path d="${SHIELD}" fill="${L.field}" transform="translate(50,55) scale(.72) translate(-50,-55)"/>`,
    clip: `<path d="${SHIELD}" transform="translate(50,55) scale(.72) translate(-50,-55)"/>`,
    shine: `<path d="M24 21 V50 Q24 65 34 74" fill="none" stroke="#FFF" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>`,
    fit: [0.66, -3],
  },
};

/* ── the badge ─────────────────────────────────────────────────────────── */

/**
 * One level's badge as a standalone SVG document.
 *
 * The metal is a three-stop gradient derived from *one* authored colour — lit
 * edge, base, shadow — so a tier's metal is a single hex in `data.mjs` rather
 * than a palette somebody has to keep in agreement with itself.
 *
 * Gradient and clip ids carry the level number. These ship as separate
 * documents, so a collision is impossible behind an `<img>` — but an id is only
 * unique to its document, and the day one of these is inlined into a page
 * beside another, `url(#m)` on both would silently paint every badge with the
 * first one's metal.
 */
export function renderBadge(L) {
  const t = TIERS[L.tier];
  const shape = SHAPES[t.shape];
  if (!shape) throw new Error(`level ${L.lv}: tier ${L.tier} has no silhouette named "${t.shape}"`);
  const glyph = MOTIFS[L.glyph];
  if (!glyph) throw new Error(`level ${L.lv}: no motif named "${L.glyph}"`);

  const m = `url(#m${L.lv})`;
  const [scale, dy] = shape.fit;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512" role="img" aria-label="Level ${L.lv}, ${L.title}">
<title>Level ${L.lv} — ${L.title}</title>
<defs>
<linearGradient id="m${L.lv}" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="${lighten(t.rim, 0.42)}"/>
<stop offset=".45" stop-color="${t.rim}"/>
<stop offset="1" stop-color="${t.shadow}"/>
</linearGradient>
<clipPath id="c${L.lv}">${shape.clip}</clipPath>
</defs>
${shape.rim(t, m)}
${shape.field(L, t, m, t.shadow)}
<g clip-path="url(#c${L.lv})" transform="translate(50,${50 + dy}) scale(${scale}) translate(-50,-50)">
${glyph(MOTIF, L.accent, L.field)}
</g>
${shape.shine}
</svg>
`;
}
