#!/usr/bin/env node
/**
 * Course cover plates: a generated cover PNG in, a web asset plus a *derived*
 * palette out.
 *
 *   node scripts/courses/build-cover-plates.mjs <source.png> --slug=<course-slug>
 *   node scripts/courses/build-cover-plates.mjs <source.png> --slug=ielts-101 --stock='#F3F0E7'
 *   node scripts/courses/build-cover-plates.mjs --all --from=~/Desktop
 *
 * Writes `public/courses/<skill>/<slug>.webp` and the entry for that slug in
 * `src/data/courses/cover-plates.json`, which `course-book-card.tsx` reads.
 *
 * Why the palette is computed and not typed
 * -----------------------------------------
 * The title stays real DOM text on top of the plate, so every plate needs an
 * ink that clears WCAG AA against *everything the type crosses* — not against
 * the brief's swatch list, which describes the artwork and not the two or
 * three values that happen to sit under the words. Plate 01 is the case in
 * point: its brief names Graphite #22252A, which reads 4.2:1 on its own signal
 * orange and so passes for the display size while failing for the imprint set
 * in the same colour. Nobody catches that by eye, once, per cover, twenty-four
 * times. The measurement is three lines of arithmetic; the judgement call is
 * not worth making by hand.
 *
 * Three things come out of the image:
 *
 *   ground  the plate's dominant colour: the spine is cut from it, and it is
 *           what stands behind the board before the image decodes.
 *   ink     black-ish or white-ish, whichever holds the higher *worst-case*
 *           contrast across the type zone.
 *   scrim   how much of the plate to lay back over the title band, in the
 *           band's own dominant tone, raised in steps only until the ink
 *           clears 4.5:1 and never further. 0 for a plate that clears it
 *           unaided — a wash over artwork that did not need one just looks
 *           like a bad print run.
 *
 * All three are read off a *blurred* copy of the plate, and that is the load-
 * bearing detail. Measured pixel for pixel, plate 01 scores 2.7:1 and fails:
 * its three graphite hairlines are 12% of the title band and own the 3rd
 * percentile, so the arithmetic concludes that no ink can be read over a cover
 * that is, to the eye, cream. Type does not have to clear a hairline — it has
 * to clear the field the hairline is drawn on. A blur at roughly the stroke
 * width of the display type is what makes the measurement agree with reading
 * it: thin features average into their ground, large fields survive. The same
 * plate scores 5.2:1 blurred, which is what it actually looks like.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import sharp from "sharp";

const ROOT = resolve(import.meta.dirname, "../..");
const REGISTRY = `${ROOT}/src/data/courses/cover-plates.json`;
const CURRICULUM = `${ROOT}/src/data/courses/curriculum.json`;

/**
 * Sized off the card, measured rather than assumed. The grid is
 * `grid-cols-2 md:grid-cols-3 lg:grid-cols-4`: 4-up on a 1416px window is a
 * ~224 CSS px card, and 2-up on a 390px phone is ~161. So the widest anyone
 * ever renders is 161 x 3 = 483 on a 3x phone, and 448 on a 2x desktop — 480
 * covers both, and every pixel past it is thrown away by the browser.
 *
 * It was 540x720, which is 3.3x the phone card. Dropping to 480 took the
 * twenty-cover shelf from 712KB to 453KB with nothing visible changing.
 *
 * Quality is deliberately *not* the lever. Measured over the whole shelf,
 * q72 -> q50 saves 18% and starts eating the cloth weave, the guilloché and
 * the engraved hatching — these plates are texture, which is the one thing
 * lossy compression cannot cheapen quietly. AVIF is not the lever either: at
 * this size it came in at 98% of WebP, for the cost of a second format and a
 * `<picture>` in place of the plain `<img>` the card deliberately uses.
 */
const OUT_W = 480;
const OUT_H = 640;
const WEBP = { quality: 72, effort: 6, smartSubsample: true };

/**
 * Where the type lands, in fractions of the board. Must track the padding on
 * the type layer in `course-book-card.tsx` (`p-[7cqw] pl-[10cqw]`) and the
 * height of the scrim that veils it.
 *
 * The foot band is the imprint's own footprint and not the width of the board:
 * "— IMORA · MINDSET" is eight per cent of the height and reaches barely past
 * halfway across. Measured full-width it dragged in artwork the mark never
 * touches, and the veil that bought back the contrast was a visible slab
 * across the foot of the Blue Note sleeve and the De Stijl cover. Narrowed to
 * what the mark covers, most plates need no foot veil at all.
 *
 * The title band ends at 46%, which is where the longest title on the shelf
 * actually stops: four lines at the smallest step is 30% of the board's height
 * below a 7% inset. It was 60% first, on the reasoning that a long title
 * *could* run that deep, and the cost was not theoretical — the veil is sized
 * from this band, so every plate was being asked to carry a title through a
 * seventh of the cover no title reaches. Plate 04 lost its Mondrian to a 35%
 * cream wash for the sake of a cream panel that starts below the last line.
 */
const BANDS = {
  top: {
    title: { x0: 0.10, x1: 0.93, y0: 0.06, y1: 0.46 },
    foot: { x0: 0.10, x1: 0.62, y0: 0.88, y1: 0.96 },
  },
  // `--place=bottom`: the cover sets its title low and its imprint under it,
  // the way a sixteenth-century title page carries its device above and its
  // text below. Placement lives here rather than in the hand-authored
  // `cover-type.ts` because the contrast arithmetic depends on it — a face and
  // a tracking do not move the type off the band that was measured, and a
  // placement does.
  bottom: {
    title: { x0: 0.10, x1: 0.93, y0: 0.52, y1: 0.86 },
    foot: { x0: 0.10, x1: 0.62, y0: 0.88, y1: 0.96 },
  },
};

/**
 * How far each veil may go. The title band is most of the board, so its cap is
 * a veil; the imprint strip is the last tenth, where a near-solid panel under
 * the publisher's mark is ordinary cover practice — Pelican and Blue Note both
 * print theirs on one — so it may go almost opaque. Plate 06 needs that: its
 * foot runs from midnight blue into a cyan block, and nothing short of a panel
 * carries small type across both.
 */
const SCRIM_MAX = 0.55;
const FOOT_SCRIM_MAX = 0.85;
const AA = 4.5;

/** Blur radius as a fraction of the board's width: about one stroke of the
 *  display type, which is the feature size the eye stops resolving against. */
const STROKE = 0.018;

const INK_DARK = "#141414";
const INK_LIGHT = "#F7F5EF";

// ── colour ───────────────────────────────────────────────────────────────────
const hex = ([r, g, b]) =>
  "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();

function parseHex(s) {
  const m = /^#?([0-9a-f]{6})$/i.exec(s.trim());
  if (!m) throw new Error(`not a #RRGGBB colour: ${s}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const srgb = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
const contrast = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

function percentile(sorted, p) {
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

// ── the trim ────────────────────────────────────────────────────────────────
/**
 * Where the plate actually stops. Two things sit outside it, and one rule
 * removes both:
 *
 *   - gpt-image-1 leaves a few pixels of colour noise at the trim, under a
 *     soft alpha ramp into the sheet;
 *   - the briefs ask for the cover "filling it with a 3% margin", so most
 *     plates arrive as an object floating in the frame.
 *
 * The card wants a board, not a mounted print — a mat inside a book cover
 * reads as a mistake — so the plate is cropped to the box its own drawing
 * occupies. Everything under half alpha is the frame, not the cover.
 *
 * Returns null for a plate whose drawing already reaches all four edges.
 */
function contentBox(data, w, h) {
  const at = (x, y) => data[(y * w + x) * 4 + 3];
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (at(x, y) < 128) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  return box.width === w && box.height === h ? null : box;
}

/**
 * The dominant colour of a region, in 5-bit buckets — coarse enough that paper
 * grain does not split one colour across a hundred bins, fine enough to keep
 * bone apart from the vignette burnt into its edges. Read off the blurred
 * plate, so it is the colour of a *field*, never of a line.
 */
function modalColour(rgb, w, h, ch, band = { x0: 0, x1: 1, y0: 0, y1: 1 }) {
  const bins = new Map();
  const x0 = Math.round(band.x0 * w), x1 = Math.round(band.x1 * w);
  const y0 = Math.round(band.y0 * h), y1 = Math.round(band.y1 * h);
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * w + x) * ch;
      const key = ((rgb[i] >> 3) << 10) | ((rgb[i + 1] >> 3) << 5) | (rgb[i + 2] >> 3);
      const bin = bins.get(key) ?? [0, 0, 0, 0];
      bin[0] += rgb[i]; bin[1] += rgb[i + 1]; bin[2] += rgb[i + 2]; bin[3]++;
      bins.set(key, bin);
    }
  }
  let best = null;
  for (const bin of bins.values()) if (!best || bin[3] > best[3]) best = bin;
  return [best[0] / best[3], best[1] / best[3], best[2] / best[3]];
}

/**
 * How much of the sheet is genuinely see-through. The threshold is low on
 * purpose: gpt-image-1 hands back a full-bleed sheet at alpha 210-250 rather
 * than 255, so "not fully opaque" describes almost every plate it makes and
 * separates nothing. "You can see the board through it" is the question, and
 * only a plate that is a device on empty ground answers yes — 43% of plate 01
 * against 0% of plate 02 once its fringe is off.
 */
function seeThroughFraction(data, len) {
  let soft = 0;
  let n = 0;
  for (let i = 3; i < len; i += 4 * 7, n++) if (data[i] < 64) soft++;
  return soft / n;
}

/**
 * How much of the plate the model actually committed to being *there* — and
 * therefore whether its alpha means anything at all.
 *
 * A cut-out is solid somewhere: plate 01 is 56% at full alpha and 43% at zero,
 * because the arc has an interior and an edge. A model that simply rendered a
 * dark or a delicate image *translucent* is never solid anywhere — plate 07
 * tops out at 0.2% and plate 09 at nothing at all, the whole sheet sitting
 * around half. Compositing that onto a stock is not honouring an intention, it
 * is fading the artwork by whatever the model happened to pick: plate 07's
 * spectrogram came out as a bare grid with a thread of green through it,
 * having lost every block of colour it was drawn with.
 *
 * So a plate that is nowhere solid keeps its colours and loses its alpha, and
 * keeps its full frame besides — alpha that means nothing cannot be asked
 * where the trim is. `--keep-alpha` overrides, for a plate that really is a
 * faint device meant to sit on its stock.
 *
 * Solidity is the test and not, as the first cut had it, how much alpha sits
 * in the middle of the range. gpt-image-1 renders an opaque sheet at 210-250,
 * so "mid" describes a fifth of plate 02 — an ordinary full-bleed engraving
 * with a ragged edge — as readily as it describes a plate that is genuinely
 * see-through.
 */
function solidFraction(data, len) {
  let solid = 0;
  let n = 0;
  for (let i = 3; i < len; i += 4 * 7, n++) if (data[i] >= 250) solid++;
  return solid / n;
}

/**
 * The plate's own lightest and darkest *fields* inside a band — the mean of
 * its brightest and darkest deciles, off the blurred copy so neither is a
 * line. These are what a scrim is allowed to be made of: veiling toward a
 * colour already on the sheet keeps the plate looking printed rather than
 * fogged with a value from nowhere.
 */
function extremeTints(rgb, w, h, ch, band) {
  const px = [];
  const x0 = Math.round(band.x0 * w), x1 = Math.round(band.x1 * w);
  const y0 = Math.round(band.y0 * h), y1 = Math.round(band.y1 * h);
  for (let y = y0; y < y1; y += 3) {
    for (let x = x0; x < x1; x += 3) {
      const i = (y * w + x) * ch;
      px.push([luminance([rgb[i], rgb[i + 1], rgb[i + 2]]), rgb[i], rgb[i + 1], rgb[i + 2]]);
    }
  }
  px.sort((a, b) => a[0] - b[0]);
  const n = Math.max(1, Math.round(px.length * 0.1));
  const mean = (slice) => [1, 2, 3].map((c) => slice.reduce((t, p) => t + p[c], 0) / slice.length);
  return { dark: mean(px.slice(0, n)), light: mean(px.slice(-n)) };
}

/** Luminances of one band of the flattened plate, sorted. */
function bandLuminance(data, w, h, ch, band) {
  const out = [];
  const x0 = Math.round(band.x0 * w), x1 = Math.round(band.x1 * w);
  const y0 = Math.round(band.y0 * h), y1 = Math.round(band.y1 * h);
  // Every 3rd pixel: the answer is a pair of percentiles over ~10^5 samples
  // either way, and this keeps a 24-cover run under a second.
  for (let y = y0; y < y1; y += 3) {
    for (let x = x0; x < x1; x += 3) {
      const i = (y * w + x) * ch;
      out.push(luminance([data[i], data[i + 1], data[i + 2]]));
    }
  }
  return out.sort((a, b) => a - b);
}

/**
 * Worst contrast an ink holds across a band, judged at the 3rd and 97th
 * percentile rather than at min/max — one antialiased pixel on the edge of a
 * hairline should not choose the colour of every title on the shelf.
 */
const bandContrast = (ink, lums) =>
  Math.min(contrast(ink, percentile(lums, 0.03)), contrast(ink, percentile(lums, 0.97)));

/** Blend a band's luminance toward the ground, as the scrim does. */
const veiled = (lums, groundL, a) => lums.map((l) => l + (groundL - l) * a);

/**
 * Ink and scrim, decided per band.
 *
 * **The ink follows the plate, and the veil is spent making that work.** The
 * first cut picked whichever ink needed the least veiling, and it was wrong in
 * a way no contrast number catches: a Blue Note sleeve came back with *black*
 * type on it, because black happened to be cheaper to rescue than white, and
 * a heavy wash over the top of a midnight-blue sleeve to make black legible is
 * two mistakes reinforcing each other. A dark cover takes light type. That is
 * not a preference, it is what the artwork already decided; the arithmetic's
 * job is to find the veil that honours it, and only to overrule it when the
 * preferred ink cannot be made to clear AA at all.
 *
 * The title and the imprint choose separately. They are different sizes in
 * different corners of a plate that is often doing different things in each,
 * and a cover that sets its title in white over a dark sky and its imprint in
 * black on a pale foot is a cover, not an inconsistency.
 *
 * `--ink=light|dark` overrides the read entirely, and raises the veil cap to
 * the foot's, because a named ink is a decision and not a preference. Plate 06
 * is why it exists: the arithmetic will take black on a Blue Note sleeve, on
 * the grounds that black is cheaper to rescue than white over a cream speaker
 * cone, and nothing in a contrast ratio can tell it that Reid Miles never once
 * did that. The veil it then needs is a near-solid header block — which is
 * also what those sleeves have.
 */
function pickInk(lums, tints, modal, cap, need, forced) {
  const preferred = forced ?? (luminance(modal) < 0.32 ? INK_LIGHT : INK_DARK);
  // A named ink is an art decision and is never overruled — the machine's job
  // then is to find the veil that carries it, or to fail out loud.
  const order = forced ? [forced] : preferred === INK_LIGHT ? [INK_LIGHT, INK_DARK] : [INK_DARK, INK_LIGHT];
  for (const ink of order) {
    const inkL = luminance(parseHex(ink));
    // Veil toward the ink's opposite: toward the plate's own lightest field
    // under a dark ink, its darkest under a light one.
    const tint = ink === INK_DARK ? tints.light : tints.dark;
    const scrim = need(inkL, lums, tint, cap);
    if (scrim !== null) {
      const veiledLums = scrim ? veiled(lums, luminance(tint), scrim) : lums;
      return { ink, tint, scrim, ratio: bandContrast(inkL, veiledLums), overruled: ink !== preferred };
    }
  }
  // Neither clears even fully veiled: keep the one the plate asked for and say so.
  const inkL = luminance(parseHex(preferred));
  const tint = preferred === INK_DARK ? tints.light : tints.dark;
  return {
    ink: preferred,
    tint,
    scrim: cap,
    ratio: bandContrast(inkL, veiled(lums, luminance(tint), cap)),
    short: true,
  };
}

function derivePalette(blur, w, h, ch, place, forcedInk) {
  const bands = BANDS[place];
  const ground = modalColour(blur, w, h, ch);

  /** Smallest veil toward `tint` that gets `ink` over AA on `lums`, or null. */
  const need = (inkL, lums, tint, cap) => {
    const tintL = luminance(tint);
    for (let a = 0; a <= cap + 1e-9; a += 0.05) {
      if (bandContrast(inkL, a === 0 ? lums : veiled(lums, tintL, a)) >= AA) {
        return Number(a.toFixed(2));
      }
    }
    return null;
  };

  const band = (spec, cap) =>
    pickInk(
      bandLuminance(blur, w, h, ch, spec),
      extremeTints(blur, w, h, ch, spec),
      modalColour(blur, w, h, ch, spec),
      forcedInk ? FOOT_SCRIM_MAX : cap,
      need,
      forcedInk,
    );

  const title = band(bands.title, SCRIM_MAX);
  const foot = band(bands.foot, FOOT_SCRIM_MAX);
  return { ground, title, foot };
}

// ── the build ────────────────────────────────────────────────────────────────
function skillForSlug(slug) {
  const { skills } = JSON.parse(readFileSync(CURRICULUM, "utf8"));
  for (const s of skills) if (s.courses?.some((c) => c.slug === slug)) return s.key;
  throw new Error(`no course in curriculum.json has slug "${slug}"`);
}

async function build(source, slug, stockArg, keepAlpha, place, forcedInk) {
  const skill = skillForSlug(slug);
  const src = sharp(source).ensureAlpha();
  const { width: w0, height: h0 } = await src.metadata();
  const { data } = await src.raw().toBuffer({ resolveWithObject: true });

  const solid = solidFraction(data, data.length);
  const translucentRender = solid < 0.02 && !keepAlpha;

  // Trim before asking anything about the sheet: a ring of alpha noise and a
  // 3% margin are both see-through, and left in they argue the plate is a
  // device on empty ground when it is a full-bleed sheet with a ragged edge.
  const box = translucentRender ? null : contentBox(data, w0, h0);
  let pipeline = sharp(source).ensureAlpha();
  if (box) pipeline = pipeline.extract(box);

  if (!translucentRender) {
    const cropped = await pipeline.clone().raw().toBuffer({ resolveWithObject: true });
    const soft = seeThroughFraction(cropped.data, cropped.data.length);
    if (soft > 0.08 && !stockArg) {
      throw new Error(
        `${slug}: ${(soft * 100).toFixed(0)}% of this plate is see-through, so it is a device on ` +
          `empty ground and there is no sheet to read a stock off. Pass the one its brief names, ` +
          `e.g. --stock='#F3F0E7'.`,
      );
    }
  }

  // Every plate ships opaque: the board's cloth weave has no business showing
  // through a sheet of offset card, and a colour sampled from the plate is
  // only meaningful once its alpha has been resolved against something.
  const bg = stockArg ? parseHex(stockArg) : [255, 255, 255];
  const flat = (
    translucentRender
      ? pipeline.removeAlpha()
      : pipeline.flatten({
          background: { r: Math.round(bg[0]), g: Math.round(bg[1]), b: Math.round(bg[2]) },
        })
  ).resize(OUT_W, OUT_H, { fit: "cover", position: "centre" });

  const out = `${ROOT}/public/courses/${skill}/${slug}.webp`;
  mkdirSync(dirname(out), { recursive: true });
  await flat.clone().webp(WEBP).toFile(out);

  // `.raw()` hands back whatever channel count the pipeline is carrying, and
  // `flatten` leaves the alpha band in place once `ensureAlpha` has added one.
  // Read the stride off the result rather than assuming three: at a 3-byte
  // stride the sampler walks the plate diagonally, which reported plate 01's
  // cream hairlines as saturated blue and priced the cover at 2.7:1.
  const blur = await flat.clone().blur(OUT_W * STROKE).raw().toBuffer({ resolveWithObject: true });
  const { ground, title, foot } = derivePalette(
    blur.data, OUT_W, OUT_H, blur.info.channels, place, forcedInk,
  );

  const entry = { src: `/courses/${skill}/${slug}.webp`, ground: hex(ground), ink: title.ink };
  if (place === "bottom") entry.place = place;
  /**
   * How this plate was built. Everything above is measured and everything here
   * was decided by a person, and without it the shelf is not reproducible: the
   * source PNGs are 3.5MB apiece and live outside the repo, so a change to a
   * band constant would otherwise mean remembering, one cover at a time, which
   * needed a stock and which was told what colour to set its title in. Only
   * the file name is kept — `--all --from=<dir>` supplies the directory.
   */
  entry.build = { source: basename(source) };
  if (stockArg) entry.build.stock = stockArg;
  if (keepAlpha) entry.build.keepAlpha = true;
  if (place !== "top") entry.build.place = place;
  if (forcedInk) entry.build.ink = forcedInk === INK_LIGHT ? "light" : "dark";
  if (title.scrim > 0) {
    entry.scrim = title.scrim;
    entry.scrimTint = hex(title.tint);
  }
  // The mark carries its own colour only where it differs; one field beats two
  // that usually agree.
  if (foot.ink !== title.ink) entry.footInk = foot.ink;
  if (foot.scrim > 0) {
    entry.footScrim = foot.scrim;
    entry.footTint = hex(foot.tint);
  }

  const registry = existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, "utf8")) : {};
  registry[slug] = entry;
  writeFileSync(
    REGISTRY,
    JSON.stringify(Object.fromEntries(Object.keys(registry).sort().map((s) => [s, registry[s]])), null, 2) + "\n",
  );

  const line = (label, b) =>
    `\n  ${label.padEnd(14)} ${b.ink}   ${b.ratio.toFixed(2)}:1` +
    `${b.scrim ? `  veiled ${b.scrim} of ${hex(b.tint)}` : ""}` +
    `${b.overruled ? "   (plate asked for the other ink; it could not clear AA)" : ""}` +
    `${b.short ? "   ** below AA **" : ""}`;
  console.log(
    `${slug}  →  ${skill}/${slug}.webp` +
      `\n  alpha          ${translucentRender ? `never solid (${(solid * 100).toFixed(1)}%) — discarded` : `cut-out (${(solid * 100).toFixed(0)}% solid) — composited`}` +
      `\n  trimmed to     ${box ? `${box.width}x${box.height} at ${box.left},${box.top}` : "full frame"}` +
      `\n  ground         ${entry.ground}` +
      `\n  title sits     ${place}` +
      line("title ink", title) +
      line("imprint ink", foot),
  );
  const short = title.short || foot.short;
  if (short) process.exitCode = 1;
}

const args = process.argv.slice(2);

/**
 * Rebuild every plate already in the registry from the inputs it recorded.
 * Run this after changing a band, a cap or the output size — the covers are
 * measured against constants, so a constant that moves invalidates all of them
 * at once, and doing that by hand is how a shelf ends up half re-derived.
 */
async function rebuildAll(dir) {
  const registry = existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, "utf8")) : {};
  const slugs = Object.keys(registry);
  if (!slugs.length) {
    console.error(`nothing in ${REGISTRY} to rebuild`);
    process.exit(2);
  }
  let missing = 0;
  for (const slug of slugs) {
    const b = registry[slug].build;
    if (!b?.source) {
      console.error(`${slug}: no recorded source — rebuild it once by hand`);
      missing++;
      continue;
    }
    const source = resolve(dir.replace(/^~/, process.env.HOME ?? "~"), b.source);
    if (!existsSync(source)) {
      console.error(`${slug}: ${source} not found`);
      missing++;
      continue;
    }
    await build(
      source,
      slug,
      b.stock,
      b.keepAlpha === true,
      b.place ?? "top",
      b.ink === "light" ? INK_LIGHT : b.ink === "dark" ? INK_DARK : undefined,
    );
  }
  if (missing) process.exitCode = 1;
}

const flag = (name) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : undefined;
};
if (args.includes("--all")) {
  await rebuildAll(flag("from") ?? "~/Desktop");
  process.exit(process.exitCode ?? 0);
}

const source = args.find((a) => !a.startsWith("--"));
const slug = flag("slug");
if (!source || !slug) {
  console.error(
    "usage: build-cover-plates.mjs <source.png> --slug=<course-slug> " +
      "[--stock='#RRGGBB'] [--keep-alpha] [--place=top|bottom] [--ink=light|dark]\n" +
      "   or: build-cover-plates.mjs --all [--from=~/Desktop]",
  );
  process.exit(2);
}
const place = flag("place") ?? "top";
if (!BANDS[place]) {
  console.error(`--place must be "top" or "bottom", not "${place}"`);
  process.exit(2);
}
const inkArg = flag("ink");
if (inkArg && inkArg !== "light" && inkArg !== "dark") {
  console.error(`--ink must be "light" or "dark", not "${inkArg}"`);
  process.exit(2);
}
const forcedInk = inkArg === "light" ? INK_LIGHT : inkArg === "dark" ? INK_DARK : undefined;
await build(source, slug, flag("stock"), args.includes("--keep-alpha"), place, forcedInk);
