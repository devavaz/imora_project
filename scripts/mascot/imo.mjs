/**
 * "Imo" — the Imora mascot, as real vector geometry.
 *
 * The character spec is `public/landing/illustrations/MASCOT-PROMPTS.md`; this
 * file is that spec expressed as code instead of as a prompt. The reason it is
 * code: the crest is not a *drawing of* the logo wave, it is the logo wave —
 * `wave()` below is the same parametric curve `src/app/profile/about/logo-3d.tsx`
 * extrudes for the 3D app icon, sampled at the same amplitude, envelope and
 * taper. Every pose therefore carries a byte-identical crest, which is the one
 * thing image generation could never hold still (the prompts file budgets for
 * drift "around the sixth image").
 *
 * Coordinates are a 240x240 square. Nothing here does I/O — `build.mjs` writes
 * the files.
 */

/* ── palette (the prompt file's list, unchanged) ───────────────────────────── */
export const C = {
  top: "#8FCE07",
  mid: "#6DB802",
  low: "#5CAD02",
  white: "#FFFFFF",
  ink: "#14261B",
  coral: "#FF6B6B",
  paper: "#F7FBF3",
  /** limb tone — a darker step of the same green, i.e. shading, not a new hue. */
  limb: "#23A05A",
};

/* ── geometry helpers ──────────────────────────────────────────────────────── */

const n = (v) => (Math.round(v * 100) / 100).toString();

/**
 * Catmull-Rom through `pts` emitted as cubic beziers. Closed loops wrap; open
 * ones duplicate their endpoints, so a tangent at the ends is the chord and the
 * curve neither overshoots nor flattens.
 */
function smooth(pts, closed = true) {
  const p = pts;
  const N = p.length;
  const at = (i) =>
    closed ? p[(i + N) % N] : p[Math.min(Math.max(i, 0), N - 1)];
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  const last = closed ? N : N - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(p2[0])} ${n(p2[1])}`;
  }
  return closed ? d + "Z" : d;
}

/** Superellipse — the app icon's squircle, reused for the body. */
function squircle(cx, cy, a, b, k = 3, steps = 56) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * 2 * Math.PI;
    const c = Math.cos(t), s = Math.sin(t);
    pts.push([
      cx + a * Math.sign(c) * Math.abs(c) ** (2 / k),
      cy + b * Math.sign(s) * Math.abs(s) ** (2 / k),
    ]);
  }
  return smooth(pts);
}

/* ── the crest: the logo's own "m" ─────────────────────────────────────────── */

// Straight from logo-3d.tsx `waveShape()`. Do not "clean up" these constants —
// they are what makes the crest read as the mark at 64px. `weight` is the one
// departure: logo-3d extrudes this outline with a 0.035 bevel on a 0.185 half
// thickness, so the icon everyone recognises is visibly fatter than the flat
// curve. The multiplier adds that back rather than editing A/T out of sync
// with the 3D logo.
const WAVE = { A: 0.36, T: 0.185, X: 0.95 };
const waveMid = (t) =>
  -WAVE.A * Math.sin(t * 4 * Math.PI) * Math.sin(Math.PI * t) ** 0.25;
const waveHalf = (t) => WAVE.T * Math.sin(Math.PI * t) ** 0.65;

/**
 * The wave as a closed outline: forward along the top edge, back along the
 * bottom, meeting in a cusp at each end where the thickness tapers to zero.
 * `cx`/`cy` place the centreline, `w` sets the span (height follows).
 */
export function crest(cx, cy, w, weight = 1.55, samples = 40) {
  const s = w / (2 * WAVE.X);
  const top = [], bot = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = cx - WAVE.X * s + 2 * WAVE.X * s * t;
    // SVG y grows downward, so the extruded shape's y is negated.
    const mid = cy - waveMid(t) * s;
    const h = waveHalf(t) * weight * s;
    top.push([x, mid - h]);
    bot.push([x, mid + h]);
  }
  return smooth([...top, ...bot.reverse()]);
}

/* ── body ──────────────────────────────────────────────────────────────────── */

export const BODY = { cx: 120, cy: 132, a: 58, b: 75 }; // 116 x 150 -> 1 : 1.29

/**
 * The crest rides *inside* the silhouette, high on the head. It was drafted
 * cresting above it — which is what the prompt file describes, because a raster
 * mascot is always composited over a page — but a white peak on a white ground
 * is an invisible peak, and the mark stops reading at exactly the size
 * (`RowSpot`, 104px) it most has to. Worn on the head it is the app icon: white
 * "m" on brand green, legible on any background.
 */
export const CREST = { cx: 120, cy: 88, w: 86 };

const shoulder = (side) => [BODY.cx + side * 50, 154];

/**
 * A limb: a round-capped stroke from the shoulder to `hand`, bowed outward so
 * it reads as an arm rather than a stick, ending in a mitten.
 */
function arm(side, hand, bow = 15) {
  const [sx, sy] = shoulder(side);
  const [hx, hy] = hand;
  const mx = (sx + hx) / 2 + side * bow;
  const my = (sy + hy) / 2;
  return `<path d="M${n(sx)} ${n(sy)}Q${n(mx)} ${n(my)} ${n(hx)} ${n(hy)}" fill="none" stroke="${C.limb}" stroke-width="16" stroke-linecap="round"/><circle cx="${n(hx)}" cy="${n(hy)}" r="10.5" fill="${C.limb}"/>`;
}

export const HANDS = {
  rest: [[50, 186], [190, 186]],
  hold: [[86, 184], [154, 184]],
  up: [[52, 84], [188, 84]],
  greet: [[50, 186], [190, 88]],
  point: [[50, 186], [176, 150]],
};

export function arms(kind = "rest") {
  const [l, r] = HANDS[kind];
  return arm(-1, l) + arm(1, r);
}

/**
 * The mittens alone. Arms live *behind* the body so the shoulder join never
 * draws a seam across the belly; a held prop therefore covers the hands, and
 * this puts them back on top of it.
 */
export function mittens(kind = "hold") {
  const [l, r] = HANDS[kind];
  return [l, r]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10.5" fill="${C.limb}"/>`)
    .join("");
}

export function feet() {
  return [-22, 22]
    .map((dx) => `<ellipse cx="${120 + dx}" cy="209" rx="16" ry="10" fill="${C.limb}"/>`)
    .join("");
}

/* ── face ──────────────────────────────────────────────────────────────────── */

/**
 * `calm` is the landing/exam register (small composed eyes, closed smile);
 * `bright` is the mobile reward register. The prompts file treats mixing the
 * two as the main way this goes wrong, so they are one switch, not free props.
 */
export function face(mode = "calm", eyes = "open") {
  const y = 146;
  const dx = 19;
  let out = "";
  if (eyes === "closed") {
    out += [-dx, dx]
      .map((o) => `<path d="M${120 + o - 7} ${y + 2}q7 8 14 0" fill="none" stroke="${C.ink}" stroke-width="3.2" stroke-linecap="round"/>`)
      .join("");
  } else {
    const r = mode === "bright" ? 8.6 : 6.2;
    out += [-dx, dx]
      .map(
        (o) =>
          `<circle cx="${120 + o}" cy="${y}" r="${r}" fill="${C.ink}"/>` +
          `<circle cx="${120 + o - r * 0.32}" cy="${y - r * 0.36}" r="${n(r * 0.3)}" fill="${C.white}"/>` +
          (mode === "bright"
            ? `<circle cx="${120 + o + r * 0.34}" cy="${y + r * 0.4}" r="${n(r * 0.16)}" fill="${C.white}" opacity=".8"/>`
            : ""),
      )
      .join("");
  }
  if (mode === "bright") {
    out +=
      `<path d="M108 165q12 16 24 0a13 13 0 0 1-24 0Z" fill="${C.ink}"/>` +
      [-34, 34]
        .map((o) => `<ellipse cx="${120 + o}" cy="160" rx="9" ry="5.5" fill="${C.coral}" opacity=".38"/>`)
        .join("");
  } else {
    out += `<path d="M110 166q10 8 20 0" fill="none" stroke="${C.ink}" stroke-width="3.2" stroke-linecap="round"/>`;
  }
  return out;
}

/* ── document ──────────────────────────────────────────────────────────────── */

const DEFS = `<defs>
<linearGradient id="b" x1="0" y1="0" x2=".25" y2="1">
<stop offset="0" stop-color="${C.top}"/><stop offset=".55" stop-color="${C.mid}"/><stop offset="1" stop-color="${C.low}"/>
</linearGradient>
<radialGradient id="s" cx=".34" cy=".22" r=".62">
<stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
</radialGradient>
<linearGradient id="u" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="${C.ink}" stop-opacity=".16"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/>
</linearGradient>
<clipPath id="c"><path d="${squircle(BODY.cx, BODY.cy, BODY.a, BODY.b)}"/></clipPath>
</defs>`;

/**
 * Assemble one pose. Layers are explicit because the draw order is the pose:
 * a held prop sits between the body and the hands, a worn one sits above both.
 */
export function imo({
  behind = "",
  handKind = "rest",
  mode = "calm",
  eyes = "open",
  held = "",
  front = "",
  /** Moves the character only — props in `behind`/`front` stay in canvas space. */
  shift = [0, 0],
  tilt = 0,
} = {}) {
  const bodyPath = squircle(BODY.cx, BODY.cy, BODY.a, BODY.b);
  const t =
    shift[0] || shift[1] || tilt
      ? ` transform="translate(${shift[0]} ${shift[1]}) rotate(${tilt} 120 150)"`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240" fill="none">
${DEFS}
${behind}
<g${t}>
${feet()}
${arms(handKind)}
<path d="${bodyPath}" fill="url(#b)"/>
<g clip-path="url(#c)">
<rect x="58" y="56" width="124" height="70" fill="url(#u)"/>
<path d="${bodyPath}" fill="url(#s)"/>
</g>
${face(mode, eyes)}
${held}
<path d="${crest(CREST.cx, CREST.cy, CREST.w)}" fill="${C.white}"/>
</g>
${front}
</svg>
`;
}
