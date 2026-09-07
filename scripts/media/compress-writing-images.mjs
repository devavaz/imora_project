#!/usr/bin/env node
/**
 * Compress writing task images under public/cambridge/ in place.
 *
 * Downscales to a max width of 1600px and re-encodes as palette PNG
 * (libimagequant via sharp). Filenames are unchanged, so no JSON /
 * Firestore / R2 key updates are needed — just re-run `npm run r2:upload`
 * afterwards to push the smaller files to R2.
 *
 * Usage:
 *   node scripts/media/compress-writing-images.mjs                 # all books
 *   node scripts/media/compress-writing-images.mjs --only=cambridge-19
 *   node scripts/media/compress-writing-images.mjs --only=cambridge-19 --dry
 */

import { readdir, stat, rename, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const MAX_WIDTH = 1600;
const PNG_QUALITY = 80;

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const only = args.find((a) => a.startsWith("--only="))?.slice("--only=".length);

// Two levels up: this script lives at scripts/media/, not scripts/. It was
// moved in the scripts reorg and the path was not, so every run resolved to
// <repo>/scripts/public/cambridge and died with ENOENT.
const root = path.resolve(import.meta.dirname, "..", "..", "public", "cambridge");

async function collectImages(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await collectImages(full)));
    } else if (/^writing-task-.*\.png$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(0)} KB`;
}

async function compressOne(file) {
  const before = (await stat(file)).size;
  const meta = await sharp(file).metadata();

  const pipeline = sharp(file)
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .png({ palette: true, quality: PNG_QUALITY, compressionLevel: 9 });

  const tmp = `${file}.tmp`;
  await pipeline.toFile(tmp);
  const after = (await stat(tmp)).size;

  const rel = path.relative(root, file);
  const resized = meta.width > MAX_WIDTH ? ` (${meta.width}px → ${MAX_WIDTH}px)` : "";

  if (after >= before) {
    await unlink(tmp);
    console.log(`  = ${rel}: ${kb(before)} — already optimal, skipped`);
    return { before, after: before };
  }

  if (dry) {
    await unlink(tmp);
  } else {
    await rename(tmp, file);
  }
  const pct = (100 * (1 - after / before)).toFixed(0);
  console.log(`  ✓ ${rel}: ${kb(before)} → ${kb(after)} (-${pct}%)${resized}`);
  return { before, after };
}

const books = only
  ? [path.join(root, only)]
  : (await readdir(root, { withFileTypes: true }))
      .filter((e) => e.isDirectory())
      .map((e) => path.join(root, e.name));

let totalBefore = 0;
let totalAfter = 0;
let count = 0;

for (const book of books) {
  const images = await collectImages(book).catch(() => []);
  if (images.length === 0) continue;
  console.log(path.relative(root, book));
  for (const file of images.sort()) {
    const { before, after } = await compressOne(file);
    totalBefore += before;
    totalAfter += after;
    count += 1;
  }
}

if (count === 0) {
  console.log(`No writing images found${only ? ` for --only=${only}` : ""}.`);
} else {
  const pct = (100 * (1 - totalAfter / totalBefore)).toFixed(0);
  console.log(
    `\n${dry ? "[dry-run] Would compress" : "Compressed"} ${count} images: ${kb(totalBefore)} → ${kb(totalAfter)} (-${pct}%)`,
  );
}
