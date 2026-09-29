#!/usr/bin/env node
/**
 * Generated country banners → the painted header on `/admission/packages/<slug>`.
 *
 *   node scripts/admission/build-package-banners.mjs --from=~/Desktop/country
 *   node scripts/admission/build-package-banners.mjs <source.png> --slug=italy
 *   node scripts/admission/build-package-banners.mjs --hero=public/admission/universities-hero.webp
 *
 * Writes `public/admission/packages/<slug>-hero{,-960}.{webp,avif}`, the file
 * set `PaintedHero` reads. The package page checks for the WebP at build time,
 * so a package with no banner keeps the plain header and each country can land
 * on its own.
 *
 * `--from` reads a folder of files named after the package ("SWITZERLAND.png",
 * "UNITED ARAB EMIRATES.png", "BEFORE YOU CHOOSE.png") and matches them to
 * slugs; a name it cannot match is reported and skipped, never guessed.
 *
 * `--hero` adds the AVIF pair beside an existing `<name>.webp`, for the
 * banners that predate this script.
 *
 * The brief the images are generated from lives in the prompts artifact (see
 * the "Page banners" tab): wide scene, open sky on the left third, detail on
 * the right. That composition is what makes a centre crop safe here.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import sharp from "sharp";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT_DIR = `${ROOT}/public/admission/packages`;
const PACKAGES = `${ROOT}/src/data/admission/packages.tsx`;

/**
 * 4:1, the shape of the universities banner. The header renders at most
 * ~1200 CSS px wide and 240 tall, so 1920 covers a 1.6x screen at full width;
 * the 960 copy is what every phone downloads (`sizes` in `PaintedHero`).
 */
const RATIO = 4;
const SIZES = [
  { suffix: "", width: 1920 },
  { suffix: "-960", width: 960 },
];

/**
 * Budgets, not targets: the header is the page's largest paint, so it has to
 * arrive before anything else does.
 *
 * These paintings are dense texture (foliage, crowds, brickwork), where AVIF
 * at the quality the destination plates use saves nothing over WebP. At q38
 * it does, and the difference is not visible at 100%: measured on the United
 * States banner, the busiest of the set, 117 KB against WebP's 184 KB at
 * 1920, 42 KB against 60 KB at 960. AVIF is offered first; the WebP stays the
 * `<img src>` for the browsers that cannot read it.
 */
const WEBP = { quality: 65, effort: 6, smartSubsample: true };
const AVIF = { quality: 38, effort: 6 };
const BUDGET_KB = { "": 140, "-960": 50 };

/** File names that are not a straight slug. */
const ALIASES = {
  "before-you-choose": "foundation",
  "the-application": "application-path",
  "united-arab-emirates": "uae",
};

function knownSlugs() {
  const src = readFileSync(PACKAGES, "utf8");
  return new Set([...src.matchAll(/^\s+slug: "([a-z-]+)",/gm)].map((m) => m[1]));
}

function slugFromFile(file) {
  const s = basename(file, extname(file))
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return ALIASES[s] ?? s;
}

async function encode(pipeline, outBase, { webp = true } = {}) {
  const kb = [];
  for (const { suffix, width } of SIZES) {
    const sized = pipeline.clone().resize({ width, height: Math.round(width / RATIO), fit: "cover" });
    const w = webp ? await sized.clone().webp(WEBP).toFile(`${outBase}${suffix}.webp`) : null;
    const avif = await sized.clone().avif(AVIF).toFile(`${outBase}${suffix}.avif`);
    const over = avif.size / 1024 > BUDGET_KB[suffix] ? " OVER BUDGET" : "";
    kb.push(`${width}w ${w ? `webp ${(w.size / 1024).toFixed(0)}KB / ` : ""}avif ${(avif.size / 1024).toFixed(0)}KB${over}`);
  }
  return kb.join(" · ");
}

async function buildBanner(source, slug) {
  const input = readFileSync(source);
  const { width, height } = await sharp(input).metadata();
  // Centre crop to 4:1. The brief keeps the subject in the middle band of the
  // height, so the top of the sky and the foreground are what fall away.
  const cropH = Math.min(height, Math.round(width / RATIO));
  const cropW = Math.min(width, Math.round(cropH * RATIO));
  const pipeline = sharp(input).extract({
    left: Math.round((width - cropW) / 2),
    top: Math.round((height - cropH) / 2),
    width: cropW,
    height: cropH,
  });
  mkdirSync(OUT_DIR, { recursive: true });
  console.log(`${slug.padEnd(18)} ${await encode(pipeline, join(OUT_DIR, `${slug}-hero`))}`);
}

async function reencodeHero(webpPath) {
  const abs = resolve(ROOT, webpPath);
  const outBase = join(dirname(abs), basename(abs, ".webp"));
  // AVIF only: the WebP pair is already lossy, and a second lossy pass over it
  // would cost detail for nothing.
  const pipeline = sharp(readFileSync(abs));
  console.log(`${basename(outBase).padEnd(18)} ${await encode(pipeline, outBase, { webp: false })}`);
}

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const home = (p) => resolve(p.replace(/^~/, process.env.HOME ?? "~"));

const from = flag("from");
const hero = flag("hero");
const slugArg = flag("slug");
const file = args.find((a) => !a.startsWith("--"));

if (hero) {
  await reencodeHero(hero);
} else if (from) {
  const dir = home(from);
  const slugs = knownSlugs();
  for (const f of readdirSync(dir).sort()) {
    const full = join(dir, f);
    if (!/\.(png|jpe?g|webp)$/i.test(f) || !statSync(full).isFile()) continue;
    const slug = slugFromFile(f);
    if (!slugs.has(slug)) {
      console.warn(`skip  "${f}" — no package slug "${slug}"`);
      continue;
    }
    await buildBanner(full, slug);
  }
} else if (file && slugArg) {
  if (!knownSlugs().has(slugArg)) throw new Error(`No package with slug "${slugArg}"`);
  if (!existsSync(home(file))) throw new Error(`${file} not found`);
  await buildBanner(home(file), slugArg);
} else {
  console.error("Usage: --from=<folder> | <source.png> --slug=<slug> | --hero=<path/name.webp>");
  process.exitCode = 1;
}
