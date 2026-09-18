#!/usr/bin/env node
/**
 * Pre-size the landing section objects: PNG master → the `.webp` the page renders.
 *
 * The feature grid and the habit section each bleed a 3D render off a card's
 * corner. Those masters arrive from the image model at 1536x1024 and 1200x1200
 * — 150KB to 320KB apiece — and the page draws them at **168px and 122px CSS**
 * (`artClass` in each component: `w-[150px]`…`w-[168px]`, `w-[112px]`…`w-[122px]`).
 * Nine of them, 2.27MB of source, to paint about a thousand pixels of screen.
 *
 * This is the same pipeline `public/landing/illustrations/README.md` already
 * documents for the mascot spots, and the same call the course covers make
 * (`scripts/courses/build-cover-plates.mjs`): pre-compress to the size the card
 * actually renders, serve the file straight from `/public`, and let the
 * optimizer out of the loop entirely — at this size it has nothing left to win
 * and costs a round trip per object on a cold CDN, which is exactly what made
 * these arrive late.
 *
 *   node scripts/media/build-landing-art.mjs            # write the .webp files
 *   node scripts/media/build-landing-art.mjs --dry      # report, write nothing
 *
 * Re-run after replacing a master. The masters stay in the repo (they are the
 * only source there is) and are excluded from the deploy artifact by
 * `.vercelignore`, like every other master here.
 */

import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/**
 * Target width per directory, at **3x the widest CSS draw** — a 3x phone is
 * the densest screen anyone renders this on, so that is the whole requirement.
 * Read the numbers off `artClass`, not off the master: the master's size is
 * whatever the model returned and says nothing about what the page needs.
 *
 * The renders are **not trimmed**. Each `artClass` positions the object by its
 * own frame (`-bottom-6 -right-10`), so cropping the empty alpha would shift
 * every one of them off its corner.
 */
const SLOTS = [
  { dir: "landing/features", width: 512, draw: "168px (feature-grid.tsx artClass)" },
  { dir: "landing/habit", width: 384, draw: "122px (habit.tsx artClass)" },
  /* `landing/pillars` was the third slot. `pillars.tsx` draws its five
     objects as inline SVG now — see that file's object-kit header — so the
     masters and the WebP beside them are superseded and nothing loads either.
     The folder and its README are kept for provenance; if a card ever takes a
     render again, the slot comes back here in the same commit. */
];

/** Matches the course covers. Below ~65 the soft contact shading starts to band. */
const QUALITY = 72;

const dry = process.argv.includes("--dry");
const root = path.resolve(import.meta.dirname, "..", "..", "public");

async function run() {
  let before = 0;
  let after = 0;
  let count = 0;

  for (const slot of SLOTS) {
    const dir = path.join(root, slot.dir);
    const names = (await readdir(dir)).filter((n) => n.endsWith(".png")).sort();
    if (names.length === 0) {
      console.log(`  (no masters in ${slot.dir})`);
      continue;
    }
    console.log(`\n${slot.dir} → ${slot.width}px wide  (drawn at ${slot.draw})`);

    for (const name of names) {
      const src = path.join(dir, name);
      const out = src.replace(/\.png$/, ".webp");
      const srcBytes = (await stat(src)).size;

      const image = sharp(src);
      const meta = await image.metadata();
      // Never upscale: a master smaller than the target is already the answer.
      const width = Math.min(slot.width, meta.width ?? slot.width);
      const buf = await image
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: QUALITY })
        .toBuffer();

      before += srcBytes;
      after += buf.length;
      count += 1;

      const pct = ((1 - buf.length / srcBytes) * 100).toFixed(0);
      console.log(
        `  ${name.padEnd(18)} ${String(meta.width)}px ${(srcBytes / 1024).toFixed(0).padStart(4)}KB` +
          ` → ${width}px ${(buf.length / 1024).toFixed(0).padStart(3)}KB  (−${pct}%)`,
      );
      if (!dry) await sharp(buf).toFile(out);
    }
  }

  console.log(
    `\n${dry ? "[dry] " : ""}${count} objects: ${(before / 1024).toFixed(0)}KB → ${(after / 1024).toFixed(0)}KB` +
      ` (−${((1 - after / before) * 100).toFixed(0)}%)`,
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
