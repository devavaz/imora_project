#!/usr/bin/env node
/**
 * A generated landmark PNG → the destination poster's subject.
 *
 *   node scripts/admission/build-destination-plates.mjs <source.png> --country=it
 *   node scripts/admission/build-destination-plates.mjs <source.png> --country=ie --height=0.62
 *   node scripts/admission/build-destination-plates.mjs --all [--from=~/Desktop]
 *
 * Writes `public/admission/destinations/<code>.webp` and the country's entry in
 * `src/data/admission/destination-plates.json`, which `destination-art.tsx`
 * reads. A country with an entry shows the plate; one without keeps the drawn
 * scene, so the shelf can be replaced one at a time and never looks half done.
 *
 * ## What this does *not* do, and why that is the point
 *
 * `scripts/courses/build-cover-plates.mjs` measures the artwork it is given —
 * dominant colour, an ink that clears AA, how much veil the type needs —
 * because a course plate is the whole board and the title is set on top of it.
 * None of that applies here. A destination plate is a **transparent subject**;
 * the sky behind it, the sun, and the title plate under it are all generated
 * from the country's flag accent by `src/lib/admission/scene-tones.ts`, and no
 * image can move any of them. So there is nothing to measure and nothing that
 * can be got wrong by measuring it badly. This script trims, sizes, encodes
 * and records — that is the whole job.
 *
 * The one thing it *does* refuse is a source with no transparency. A plate
 * with an opaque background is not a subject, it is a second sky pasted over
 * ours: it arrives as a hard rectangle in the middle of the poster, which is
 * exactly what the brief tells the generator not to produce, and it is the
 * single most likely thing to come back from an image model that was asked for
 * a PNG. Failing loudly here is cheaper than noticing it on the grid.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

const ROOT = resolve(import.meta.dirname, "../..");
const REGISTRY = `${ROOT}/src/data/admission/destination-plates.json`;
const OUT_DIR = `${ROOT}/public/admission/destinations`;

/**
 * The size a card actually renders — measured off the grid, not guessed.
 *
 * `/admission` is a `max-w-[1200px]` shell on a `grid-cols-2 md:grid-cols-4
 * lg:grid-cols-5`, and the subject band is the card's full width at 16:10. So
 * the three cases are:
 *
 *   phone 390px, 2-up, DPR 3    (390-32-16)/2 = 171 CSS  ->  513 x 321 device px
 *   tablet 768px, 4-up, DPR 3   (768-64-60)/4 = 161 CSS  ->  483 x 302
 *   desktop 1200px, 5-up, DPR 2 (1200-64-80)/5 = 211 CSS ->  422 x 264
 *
 * 720 x 460 covers the worst of those with room to spare. It was 900 x 620,
 * which is 1.4x more pixel than any screen asks for — and a plate's decode
 * cost is per pixel, on the phone least able to afford it.
 *
 * The shelf went from four across to five, so the headroom is now wider than
 * it was meant to be: the biggest case used to be the tablet at 656 x 410 and
 * is now the phone at 513 x 321. Nothing is broken by that — `fit: inside`
 * with `withoutEnlargement` means a plate is never scaled up — but if the
 * bytes are ever worth reclaiming, drop these two constants and run
 * `--all --from=~/Desktop`, which is exactly what the recorded `build.source`
 * is for.
 */
const MAX_W = 720;
const MAX_H = 460;

/**
 * Two encodes, and the page serves whichever the browser can read.
 *
 * **AVIF is 40% smaller than WebP on this artwork**, measured across four
 * plates at the size above (17.6KB vs 29.1KB for Italy). That is worth saying
 * because `CLAUDE.md` records the opposite finding for the course covers —
 * AVIF at 98% of WebP, not worth the trouble. Both are true: a course plate is
 * *texture* (cloth weave, engraved hatching, a spectrogram), which is the one
 * thing no codec can cheapen; a destination plate is flat colour with clean
 * edges, which is the case AVIF's intra prediction is built for.
 *
 * WebP is still written, and it is the `<img src>`, so a browser that cannot
 * read AVIF is not served a broken card. Nothing here is worth a missing
 * picture on an old phone.
 */
const WEBP = { quality: 70, alphaQuality: 90, effort: 6, smartSubsample: true };
const AVIF = { quality: 50, effort: 5 };

/**
 * How much of the scene's height the subject fills, by default.
 *
 * Not 1: a subject that touches the top of the frame has no sky above it, and
 * a poster is mostly sky. 0.86 leaves the sun visible in its corner on a tall
 * subject. Override per country with `--height` — a cliff line, a bridge or a
 * skyline wants far less, or it reads as looming rather than as a horizon.
 */
const DEFAULT_HEIGHT = 0.86;

/** Fraction of pixels that must be fully transparent for this to be a subject. */
const MIN_CLEAR = 0.04;

function readRegistry() {
  return existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, "utf8")) : {};
}

function writeRegistry(reg) {
  const sorted = Object.fromEntries(Object.keys(reg).sort().map((k) => [k, reg[k]]));
  writeFileSync(REGISTRY, JSON.stringify(sorted, null, 2) + "\n");
}

/**
 * Is there real transparency here?
 *
 * `stats().isOpaque` answers for the *whole* image and would pass a plate
 * whose corners carry a one-pixel soft ramp over an otherwise solid ground —
 * which is precisely what a model returns when it renders a background and
 * then feathers the edge. So this counts pixels that are fully clear. A real
 * cut-out is mostly clear; a picture with a fringe is not.
 */
async function clearFraction(buf) {
  const { data, info } = await sharp(buf)
    .ensureAlpha()
    .resize(96, 96, { fit: "inside" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let clear = 0;
  const px = info.width * info.height;
  for (let i = 0; i < px; i++) if (data[i * info.channels + (info.channels - 1)] < 8) clear++;
  return clear / px;
}

async function build(source, code, height, force) {
  const src = resolve(source.replace(/^~/, process.env.HOME ?? "~"));
  if (!existsSync(src)) {
    console.error(`${code}: ${src} not found`);
    process.exitCode = 1;
    return;
  }

  const input = readFileSync(src);
  const clear = await clearFraction(input);
  if (clear < MIN_CLEAR && !force) {
    console.error(
      `${code}: only ${(clear * 100).toFixed(1)}% of this image is transparent — ` +
        `it looks like a picture with a background, not a cut-out subject.\n` +
        `        The scene paints its own sky; an opaque plate lands as a rectangle on it.\n` +
        `        Re-generate with a transparent background, or pass --force if you are sure.`,
    );
    process.exitCode = 1;
    return;
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const out = `${OUT_DIR}/${code}.webp`;
  const outAvif = `${OUT_DIR}/${code}.avif`;

  /* Trim to the artwork's own ink first. The brief asks for margin so the
     generator does not clip the subject, and that margin is then dead space
     the scene would have to guess at — trimmed, "stands on the bottom edge"
     means the drawing's own lowest pixel, on every plate. */
  const sized = () =>
    sharp(input)
      .ensureAlpha()
      .trim({ threshold: 1 })
      .resize({ width: MAX_W, height: MAX_H, fit: "inside", withoutEnlargement: true });

  const { data, info } = await sized().webp(WEBP).toBuffer({ resolveWithObject: true });
  writeFileSync(out, data);
  const avifData = await sized().avif(AVIF).toBuffer();
  writeFileSync(outAvif, avifData);

  const reg = readRegistry();
  reg[code] = {
    src: `/admission/destinations/${code}.webp`,
    avif: `/admission/destinations/${code}.avif`,
    w: info.width,
    h: info.height,
    ...(height === undefined ? {} : { height }),
    /* What a person decided, so `--all` can rebuild the shelf after a constant
       here moves. The course shelf learned this the expensive way: without it,
       changing an output size means remembering which source fed which slug,
       one cover at a time, for sources that live outside the repo. */
    build: { source: src.split("/").pop(), ...(height === undefined ? {} : { height }) },
  };
  writeRegistry(reg);

  console.log(
    `${code.padEnd(11)} ${info.width}x${info.height}`.padEnd(24) +
      `avif ${(avifData.byteLength / 1024).toFixed(1)}KB  ` +
      `webp ${(data.byteLength / 1024).toFixed(1)}KB  ` +
      `${(clear * 100).toFixed(0)}% clear  height=${height ?? DEFAULT_HEIGHT}`,
  );
}

async function rebuildAll(dir) {
  const reg = readRegistry();
  const codes = Object.keys(reg);
  if (!codes.length) {
    console.error(`nothing in ${REGISTRY} to rebuild`);
    process.exit(2);
  }
  for (const code of codes) {
    const b = reg[code].build;
    if (!b?.source) {
      console.error(`${code}: no recorded source — rebuild it once by hand`);
      process.exitCode = 1;
      continue;
    }
    await build(`${dir}/${b.source}`, code, b.height, true);
  }
}

const args = process.argv.slice(2);
const flag = (name) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : undefined;
};

if (args.includes("--all")) {
  await rebuildAll((flag("from") ?? "~/Desktop").replace(/^~/, process.env.HOME ?? "~"));
  process.exit(process.exitCode ?? 0);
}

const source = args.find((a) => !a.startsWith("--"));
const code = flag("country");
if (!source || !code) {
  console.error(
    "usage: build-destination-plates.mjs <source.png> --country=<code> [--height=0.72] [--force]\n" +
      "   or: build-destination-plates.mjs --all [--from=~/Desktop]",
  );
  process.exit(2);
}
const heightArg = flag("height");
const height = heightArg === undefined ? undefined : Number(heightArg);
if (height !== undefined && !(height > 0.2 && height <= 1)) {
  console.error(`--height must be between 0.2 and 1, not "${heightArg}"`);
  process.exit(2);
}
await build(source, code, height, args.includes("--force"));
