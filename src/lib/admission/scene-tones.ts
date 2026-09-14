/**
 * The five colours one destination scene is painted in, derived from the
 * country's flag accent.
 *
 * ## Why derived rather than authored
 *
 * There are thirty destinations. Thirty hand-picked palettes is thirty
 * separate decisions that drift — the admission cards already learned this
 * once, when `packageAccent` drove seven things at once and the grid came out
 * as twenty-four differently-coloured primary buttons with no primary action
 * in it. A *formula* over one input is the opposite: the scenes vary because
 * the flags do, and they read as one shelf because the arithmetic is the same
 * on every card. It is the same argument `build-cover-plates.mjs` makes for
 * measuring a course plate's ink instead of typing it in beside the artwork.
 *
 * ## Why the mixing happens here and not in CSS
 *
 * `color-mix()` would express this in one line, and its failure mode is what
 * rules it out: an unsupported or malformed `color-mix` makes the whole custom
 * property invalid, the fill resolves to nothing, and the landmark disappears
 * with no error anywhere. Nested `color-mix` — which `deep` needs, being two
 * mixes — is exactly the shape most likely to hit that. Hex arithmetic cannot
 * fail silently, and it is what lets `scene-tones.test.ts` assert the one
 * thing the card depends on: that white type clears AA on `deep`, for every
 * country in the registry.
 *
 * Mixing is done in linear-light rather than on the raw bytes. sRGB
 * interpolation drags a mix through a dark, muddy middle — Italy's `#007A3D`
 * blended halfway to cream comes out a sickly olive rather than a pale green,
 * and eleven of these accents are saturated flag colours where that shows.
 */

/**
 * How far each field is washed toward that paper. 0 is the flag colour neat,
 * 1 is bare paper.
 *
 * These were 0.94 / 0.74, and both were wrong — the first in degree, the
 * second in direction.
 *
 * **The top was invisible.** At 0.94 a card opens on 6% of its country's
 * colour, which measures 1.05:1 against the page behind it. A ratio of one is
 * no difference at all, so twenty-eight cards began with the same off-white
 * and the flag only arrived in the last third, below the title, where the
 * artwork already was.
 *
 * **And the gradient ran the wrong way.** Washing *down* into the second flag
 * colour puts the strongest colour at the foot — and the second colour is red
 * on roughly two thirds of these flags, so the tops stayed pale and identical
 * while every card ended in the same dusty rose. The variety was at the end
 * where the cards agree and the sameness at the end where they should differ.
 *
 * So the accent is strongest at the **top**, where a wall of cards is
 * distinguished, and fades to a hint of the second colour at the foot, where
 * the artwork stands. Measured, that arrangement is better on every axis at
 * once — not a trade:
 *
 *   card-top against the page   1.05  ->  1.34
 *   ink darkening required      0.75  ->  0.52   (so titles keep their hue)
 *   far shapes against the sky  1.37  ->  1.93   (the drawn scenes read again)
 *
 * The last two are why this is not simply "more colour". Strong colour at the
 * foot forces the ink dark enough to swallow its own hue, and flattens the
 * distant shapes the drawn fallbacks are built from.
 */
const SKY_TOP = { l: 0.87, s: 0.6 };
const SKY_FOOT = { l: 0.955, s: 0.42 };
const FAR = { l: 0.7, s: 0.72 };
/** The night the silhouettes are pulled toward. Blue-black, never neutral. */
const SHADOW = "#16202E";
/** The brand green, laid into every silhouette so the shelf is ours. */
const BRAND = "#6DB802";
/** Windows, arches, snow. One warm cream across all thirty. */
const LIT = "#FBEDCB";

function parse(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

const toLinear = (v: number) => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const toSrgb = (v: number) => {
  const s = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, s)) * 255);
};

/** `a` blended toward `b` by `t` (0 = all `a`, 1 = all `b`), in linear light. */
export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parse(a).map(toLinear);
  const [br, bg, bb] = parse(b).map(toLinear);
  const ch = [ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t];
  return "#" + ch.map((c) => toSrgb(c).toString(16).padStart(2, "0")).join("");
}

/**
 * A **tint**: the same hue and most of its saturation, at a chosen lightness.
 *
 * This is not `mixHex(colour, PAPER, t)`, and the difference is the whole
 * reason the cards stopped looking dirty. Blending a saturated flag colour
 * toward a near-white *drains its chroma along the way* — Italy's `#007A3D`
 * mixed a third of the way to paper is a grey-green sage, Germany's gold is a
 * khaki, and a wall of cards tinted that way reads as dusty pastel rather than
 * as thirty flags. Interpolating in linear light (which is right for blending
 * two lights) makes it worse, not better, because it is faithfully modelling
 * paint being diluted.
 *
 * Raising lightness in HSL and keeping the saturation instead gives what a
 * printed tint of an ink actually looks like: a clean mint, a clean gold, a
 * clean periwinkle. Saturation is scaled down a little because a full-chroma
 * tint at 88% lightness is a highlighter.
 */
function tint(hex: string, lightness: number, satScale: number): string {
  const [r, g, b] = parse(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = Math.min(1, sat * satScale);
  const c = (1 - Math.abs(2 * lightness - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lightness - c / 2;
  const seg = Math.floor(h / 60) % 6;
  const rgb = [
    [c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x],
  ][seg];
  return (
    "#" +
    rgb.map((v) => Math.round(Math.min(255, Math.max(0, (v + m) * 255))).toString(16).padStart(2, "0")).join("")
  );
}

/** Relative luminance, WCAG's definition. */
export function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two hex colours. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export interface SceneTones {
  /** The top, where the country's own colour is strongest. */
  sky1: string;
  /** The foot — a hint of the *second* flag colour, under the artwork. */
  sky2: string;
  /** Everything behind the subject: hills, water, neighbouring roofs. */
  far: string;
  /**
   * The silhouette — and the title plate under it, which is the whole reason
   * this one has to clear AA against white. The landmark stands *on* the
   * plate, in the plate's own colour, so the poster has no seam in it.
   */
  deep: string;
  /** Windows, arches, snow — one warm cream across all thirty scenes. */
  lit: string;
}

/**
 * The scene's palette, from **two** of the flag's colours.
 *
 * `accent` is the country's distinctive one: it sets the ink, the far shapes,
 * and the top of the sky. `wash` is a second colour off the same flag and sets
 * the bottom of the sky, so the card fades from one flag colour into another
 * rather than showing one hue at two strengths. A flag with only two colours
 * passes its own colour twice, and that is right — Switzerland is red and
 * white, and the white is the paper.
 *
 * **Which colour goes where is the whole design, and the obvious arrangement
 * is the wrong one.** Keying the sky off the flag's *secondary* colour outright
 * turns 19 of the 29 skies pale red, because flags are overwhelmingly red; the
 * shelf becomes a wall of pink. Keying the *ink* off it is worse still — a
 * gold or a yellow has to be darkened past 0.85 before it can carry text at
 * 4.5:1, by which point China, Spain, Lithuania, Sweden and Malaysia have all
 * arrived at the same olive, and a pairing meant to distinguish them has
 * erased them instead. Both were measured before this arrangement was chosen.
 *
 * `deep` is pulled 45% toward a blue-black and then given 8% of the brand
 * green. Every accent in `COUNTRY_META` is already dark enough to carry white
 * text (that is what it was picked for), so darkening one further can only
 * help — which is why the AA guarantee is structural here rather than
 * something each country had to be checked for by hand. The test checks it
 * anyway, against both sky stops; "by construction" is a claim, and claims rot.
 */
export function sceneTones(accent: string, wash: string = accent): SceneTones {
  const sky1 = tint(accent, SKY_TOP.l, SKY_TOP.s);
  const sky2 = tint(wash, SKY_FOOT.l, SKY_FOOT.s);
  const far = tint(accent, FAR.l, FAR.s);
  return { sky1, sky2, far, deep: inkFor(accent, sky1, sky2, far), lit: LIT };
}

/**
 * The ink, darkened only as far as it has to be.
 *
 * A fixed 45% toward the shadow was enough while the sky was six per cent of
 * anything. Against a sky with real colour in it, it is not: Germany's
 * mid-gold accent lands at 4.07:1 on its own card, and a title that fails on
 * one card in twenty-eight is a title that fails. Nor can the shortfall be
 * paid by darkening every ink to the worst case — that would take the navies
 * to near-black and throw away the thing the colour is doing.
 *
 * So it steps, and stops at the first mix that clears everything the ink has
 * to sit on. Same rule `build-cover-plates.mjs` uses to raise a veil: only as
 * far as the ink needed, and never further. Most countries stop at the first
 * step; the mid-tone golds walk out to about 0.75.
 *
 * The four thresholds are not interchangeable. The two sky stops are **text**
 * on a background (4.5:1) because the title is set on them. `lit` and `far`
 * are **graphics** — a window in a silhouette, a hill behind it — where 3:1
 * and a plain visible-difference margin are the honest bars; holding those to
 * a text ratio would darken every ink for the sake of shapes nobody reads.
 */
function inkFor(accent: string, sky1: string, sky2: string, far: string): string {
  let ink = "";
  for (let t = 0.45; t <= 0.93; t += 0.01) {
    ink = mixHex(mixHex(accent, SHADOW, t), BRAND, 0.08);
    if (
      contrast(ink, sky1) >= 4.5 &&
      contrast(ink, sky2) >= 4.5 &&
      contrast("#ffffff", ink) >= 4.5 &&
      contrast(ink, LIT) >= 3 &&
      contrast(ink, far) >= 1.7
    ) {
      return ink;
    }
  }
  /* Nothing cleared, which means a sky constant has been pushed past what any
     ink can carry. Return the darkest tried rather than a lighter one: the
     test fails loudly on the next run, and in the meantime the title is as
     readable as it can be made. */
  return ink;
}
