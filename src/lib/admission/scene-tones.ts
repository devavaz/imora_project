/**
 * The colours one destination card is painted in, derived from the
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
 * The sky every card shares — a golden-hour sky, because the plates are
 * painted in late-afternoon light from the upper left.
 *
 * It was the flag, washed: the accent strongest at the top fading into the
 * flag's second colour at the foot. That suited the flat drawn silhouettes it
 * was made for, and it fought the painted plates — a warm gouache landmark on
 * a pink or periwinkle field read as a sticker on coloured card, and two
 * thirds of the shelf ended in the same dusty rose because most flags are red.
 *
 * Now the sky is the painting's own: pale blue at the top, a warm peach glow
 * at the horizon where the landmark stands. The country keeps a light share of
 * the top (`ACCENT_SHARE`) so a wall of cards is not thirty identical skies,
 * but the light is the same on every card, which is what makes it a series.
 */
const SKY = "#CFE4F1";
const HORIZON = "#FBE6CC";
/** How much of the country's own tint goes into the top of its sky. */
const ACCENT_SHARE = 0.32;
/** The night the ink is pulled toward. Blue-black, never neutral. */
const SHADOW = "#16202E";
/** The brand green, laid into every ink so the shelf is ours. */
const BRAND = "#6DB802";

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
  /** The top of the sky: pale blue carrying a share of the country's tint. */
  sky1: string;
  /** The horizon glow at the foot, where the plate stands. Same on every card. */
  sky2: string;
  /** The title ink — the country's accent, darkened until it clears AA on both sky stops. */
  deep: string;
}

/**
 * The card's palette. `accent` is the country's distinctive flag colour and
 * sets the ink and the tint at the top of the sky. `wash` is accepted for the
 * callers that pass it and no longer used: the foot of the sky is the shared
 * horizon glow, not a second flag colour.
 */
export function sceneTones(accent: string, _wash: string = accent): SceneTones {
  const sky1 = mixHex(SKY, tint(accent, 0.8, 0.8), ACCENT_SHARE);
  const sky2 = HORIZON;
  return { sky1, sky2, deep: inkFor(accent, sky1, sky2) };
}

/**
 * The ink, darkened only as far as it has to be — it steps toward the shadow
 * and stops at the first mix that clears 4.5:1 on both sky stops and carries
 * white at 4.5:1 too. Most accents stop at the first step, so titles keep
 * their hue.
 */
function inkFor(accent: string, sky1: string, sky2: string): string {
  let ink = "";
  for (let t = 0.45; t <= 0.93; t += 0.01) {
    ink = mixHex(mixHex(accent, SHADOW, t), BRAND, 0.08);
    if (contrast(ink, sky1) >= 4.5 && contrast(ink, sky2) >= 4.5 && contrast("#ffffff", ink) >= 4.5) {
      return ink;
    }
  }
  /* Nothing cleared: return the darkest tried. The test fails loudly. */
  return ink;
}
