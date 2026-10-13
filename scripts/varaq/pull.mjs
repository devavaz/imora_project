#!/usr/bin/env node
/**
 * Pull the Varaq "IELTS Writing" book into this repo, unchanged.
 *
 *   npm run varaq:pull                      # build Varaq, copy the book, upload the audio to R2
 *   npm run varaq:pull -- --no-upload       # skip the audio (offline, or already up)
 *   npm run varaq:pull -- --no-build        # reuse Varaq's existing out/ instead of building
 *   npm run varaq:pull -- --from=/path/to/varaq
 *
 * WHAT VARAQ IS
 *
 * A sibling repository (`../varaq` by default, or `VARAQ_DIR`) of animated,
 * narrated lessons built on Papermorph's static lesson player, with a Next.js
 * shell around them: a bookshelf, and per book a cover-and-contents page. Its
 * IELTS Writing book is fifteen chapters. `npm run build` there produces a
 * static site in `out/`, of which this pulls:
 *
 *   out/ielts-writing/index.html                   the cover-and-contents page (Varaq's own screen)
 *   out/ielts-writing/lib/*.js, *.css              the lesson player, shared by every chapter
 *   out/ielts-writing/chNN/index.html              one lesson: plain HTML that calls boot()
 *   out/ielts-writing/chNN/audio/<lang>/timings.js beat lengths, word marks, caption lines
 *   out/ielts-writing/chNN/audio/<lang>/*.mp3      the narration, ~20 clips a chapter, 36MB in all
 *   out/_next/static/**                            the page's built JS and CSS
 *
 * THE ONE RULE: THE BOOK IS VARAQ'S
 *
 * Every file is copied byte for byte and served at `/courses/ielts-writing/`
 * with the same shape, so the page's relative links (`ch01/`, `../`) and the
 * lessons' (`../lib/engine.js`, `audio/en/intro.mp3`, `../ch02/`, `../#ch01`)
 * keep working without a rewrite. The one thing this app asks of Varaq is a
 * build flag: `VARAQ_ASSET_PREFIX=/courses/ielts-writing` makes the built page
 * fetch its chunks from under the mount instead of `/_next/…`, which here is
 * imora's own. Varaq's own site builds without it and is unaffected. If a
 * lesson or the page is wrong, fix it in Varaq and pull again.
 *
 * WHAT GOES WHERE
 *
 * Text (HTML, JS, CSS — about 2MB) is copied to `content/varaq/ielts-writing/`
 * and served by `src/app/courses/ielts-writing/[...file]/route.ts`, which is
 * also where the sign-in check lives: these files are deliberately not under
 * `public/`, because anything there is served to everyone.
 *
 * Audio (the MP3s) is uploaded to R2 under `varaq/ielts-writing/…` and reached
 * through a redirect in `next.config.ts`: the player asks this origin for
 * `chNN/audio/en/intro.mp3` and is sent to R2. 36MB of audio in the repo would
 * ride into every clone and every deploy for nothing — the same reason every
 * other corpus keeps its audio there (`.vercelignore`).
 *
 * THE MANIFEST
 *
 * `manifest.json` beside the copied files describes the book — one row per
 * chapter with the number, title, length and `next` link, parsed out of each
 * lesson's own `const CHAPTER = {…}` line, and the unit grouping parsed out of
 * Varaq's `lib/books.ts`. The page itself is Varaq's, so nothing reads the
 * manifest at runtime; `src/lib/content/varaq.test.ts` reads it to fail when
 * the copied tree and the book disagree (a chapter without its player, a
 * `next` into a chapter that was not pulled, a built chunk the page asks for
 * that is missing). Nothing about the book is typed into this repo by hand
 * (content/README.md rule 4).
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");

/* ── env ─────────────────────────────────────────────────────────────────── */
for (const file of [".env", ".env.local"]) {
  try {
    for (const line of fs.readFileSync(path.join(ROOT, file), "utf8").split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* optional */
  }
}

/* ── args ────────────────────────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const upload = !argv.includes("--no-upload");
const build = !argv.includes("--no-build");
const fromArg = argv.find((a) => a.startsWith("--from="))?.slice(7);

const BOOK = "ielts-writing";
/** Where the book is served; must match VARAQ_MOUNT in src/lib/content/varaq.ts and the redirects in next.config.ts. */
const MOUNT = `/courses/${BOOK}`;
const VARAQ = path.resolve(ROOT, fromArg ?? process.env.VARAQ_DIR ?? "../varaq");
const OUT = path.join(VARAQ, "out");
const SRC = path.join(OUT, BOOK);
const DEST = path.join(ROOT, "content", "varaq", BOOK);
/** R2 key prefix; `next.config.ts` redirects `/courses/ielts-writing/chNN/audio/…` here. */
const R2_PREFIX = `varaq/${BOOK}`;

if (!fs.existsSync(path.join(VARAQ, "package.json"))) {
  console.error(`✗ no Varaq checkout at ${VARAQ}. Pass --from=<varaq repo> or set VARAQ_DIR.`);
  process.exit(1);
}

/* ── build ───────────────────────────────────────────────────────────────── */
if (build) {
  console.log(`Building Varaq in ${path.relative(ROOT, VARAQ)} with VARAQ_ASSET_PREFIX=${MOUNT} …`);
  execFileSync("npm", ["run", "build"], {
    cwd: VARAQ,
    stdio: "inherit",
    env: { ...process.env, VARAQ_ASSET_PREFIX: MOUNT, NODE_ENV: "production" },
  });
}
if (!fs.existsSync(path.join(SRC, "index.html")) || !fs.existsSync(path.join(SRC, "lib", "engine.js"))) {
  console.error(`✗ ${path.relative(ROOT, SRC)} has no built book (index.html + lib/engine.js). Run without --no-build.`);
  process.exit(1);
}

/* ── walk the build ──────────────────────────────────────────────────────── */
const isChapter = (name) => /^ch\d{2}$/.test(name);

/** @returns {{ copies: string[], audio: string[] }} paths relative to SRC (`_next/…` paths are relative to OUT, prefixed as such) */
function inventory() {
  const copies = ["index.html"];
  const audio = [];
  const walk = (dir, base, into) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) walk(abs, base, into);
      else if (e.name.startsWith(".")) continue;
      else into(path.relative(base, abs), e.name);
    }
  };
  for (const top of fs.readdirSync(SRC, { withFileTypes: true })) {
    if (!top.isDirectory() || (top.name !== "lib" && !isChapter(top.name))) continue;
    walk(path.join(SRC, top.name), SRC, (rel, name) => {
      if (/\.mp3$/i.test(name)) audio.push(rel);
      else copies.push(rel);
    });
  }
  // The built page's chunks. `.txt` beside them are RSC payloads for client
  // navigation, which the page never does (plain <a> links) — left out.
  walk(path.join(OUT, "_next", "static"), OUT, (rel, name) => {
    if (!/\.txt$/.test(name)) copies.push(rel);
  });
  return { copies: copies.sort(), audio: audio.sort() };
}

/* ── copy ────────────────────────────────────────────────────────────────── */
function copyTree(copies) {
  fs.rmSync(DEST, { recursive: true, force: true });
  for (const rel of copies) {
    const from = rel.startsWith("_next/") ? path.join(OUT, rel) : path.join(SRC, rel);
    const to = path.join(DEST, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
}

/* ── manifest ────────────────────────────────────────────────────────────── */
/** Read one quoted JS string literal (single or double quotes) for `key:` inside an object literal. */
function str(src, key) {
  const m = src.match(new RegExp(`\\b${key}:\\s*(['"])((?:\\\\.|(?!\\1).)*)\\1`));
  return m ? m[2].replace(/\\(['"\\])/g, "$1") : null;
}
function num(src, key) {
  const m = src.match(new RegExp(`\\b${key}:\\s*(\\d+)`));
  return m ? Number(m[1]) : null;
}

function readChapter(id) {
  const html = fs.readFileSync(path.join(SRC, id, "index.html"), "utf8");
  const m = html.match(/const CHAPTER\s*=\s*\{([\s\S]*?)\};/);
  if (!m) throw new Error(`${id}/index.html: no \`const CHAPTER = {…};\` line`);
  const body = m[1];
  const number = num(body, "number");
  const title = str(body, "title");
  const minutes = num(body, "minutes");
  const language = str(body, "language") ?? "en";
  const nextRaw = str(body, "next");
  if (number === null || !title || minutes === null) {
    throw new Error(`${id}/index.html: CHAPTER needs number, title and minutes (got ${JSON.stringify({ number, title, minutes })})`);
  }
  // `next: '../ch02/'` — keep only the chapter id.
  const next = nextRaw ? (nextRaw.match(/(ch\d{2})/)?.[1] ?? null) : null;
  const audioDir = path.join(SRC, id, "audio", language);
  const audio = fs.existsSync(audioDir) ? fs.readdirSync(audioDir).filter((f) => /\.mp3$/i.test(f)).length : 0;
  return { id, number, title, minutes, language, next, audio };
}

/**
 * The unit grouping from Varaq's `lib/books.ts`: the `ielts-writing` entry's
 * `units: [ { title, chapters: [ch(…), …] }, … ]`. Chapters are numbered in
 * order through the units (Varaq's own convention), so a unit is a title and
 * how many chapters it holds. If the file's shape ever changes the parse fails
 * loudly rather than guessing.
 */
function readUnits(chapterIds) {
  const src = fs.readFileSync(path.join(VARAQ, "lib", "books.ts"), "utf8");
  const start = src.indexOf(`slug: "${BOOK}"`);
  if (start === -1) throw new Error(`lib/books.ts: no book with slug "${BOOK}"`);
  const unitsAt = src.indexOf("units: [", start);
  const unitsEnd = src.indexOf("\n    ],", unitsAt); // the array closes at the book's indent
  if (unitsAt === -1 || unitsEnd === -1) throw new Error("lib/books.ts: could not find the units array");
  const block = src.slice(unitsAt, unitsEnd);
  const units = [];
  for (const u of block.matchAll(/\{\s*title:\s*"([^"]+)",\s*chapters:\s*\[([\s\S]*?)\]\s*\}/g)) {
    const count = (u[2].match(/\bch\(/g) ?? []).length;
    units.push({ title: u[1], count });
  }
  if (!units.length) throw new Error("lib/books.ts: parsed zero units");
  const total = units.reduce((n, u) => n + u.count, 0);
  if (total !== chapterIds.length) {
    throw new Error(`lib/books.ts lists ${total} chapters for ${BOOK}; ${chapterIds.length} lesson folders were found`);
  }
  let i = 0;
  return units.map((u) => ({ title: u.title, chapters: chapterIds.slice(i, (i += u.count)) }));
}

function sourceCommit() {
  try {
    const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: VARAQ, encoding: "utf8" }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: VARAQ, encoding: "utf8" }).trim() !== "";
    return dirty ? `${sha} (uncommitted changes)` : sha;
  } catch {
    return null;
  }
}

/* ── upload ──────────────────────────────────────────────────────────────── */
async function uploadAudio(files) {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    throw new Error("R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET must be set (or pass --no-upload)");
  }
  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });

  /** 308 small requests over a home connection: a DNS blip mid-run is normal, so each object gets three tries. */
  async function attempt(fn, what) {
    for (let i = 1; ; i++) {
      try {
        return await fn();
      } catch (err) {
        if (i === 3) throw new Error(`${what}: ${err?.message ?? err}`);
        await new Promise((r) => setTimeout(r, 1000 * i));
      }
    }
  }

  let uploaded = 0;
  let skipped = 0;
  const failed = [];
  const queue = [...files];
  async function worker() {
    for (let rel = queue.shift(); rel; rel = queue.shift()) {
      const Key = `${R2_PREFIX}/${rel.split(path.sep).join("/")}`;
      const local = path.join(SRC, rel);
      const size = fs.statSync(local).size;
      try {
        const head = await attempt(
          () => s3.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key })).catch((e) => (e?.$metadata?.httpStatusCode === 404 ? null : Promise.reject(e))),
          `HEAD ${Key}`,
        );
        if (head && head.ContentLength === size) {
          skipped++;
          continue;
        }
        await attempt(
          () =>
            s3.send(
              new PutObjectCommand({
                Bucket: R2_BUCKET,
                Key,
                Body: fs.createReadStream(local),
                ContentLength: size,
                ContentType: "audio/mpeg",
                // A clip keeps its name when its narration is regenerated, so a
                // day is as long as a browser may hold one.
                CacheControl: "public, max-age=86400",
              }),
            ),
          `PUT ${Key}`,
        );
        uploaded++;
      } catch (err) {
        failed.push(err.message);
      }
      if ((uploaded + skipped + failed.length) % 50 === 0) console.log(`  … ${uploaded + skipped + failed.length}/${files.length}`);
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  return { uploaded, skipped, failed };
}

/* ── main ────────────────────────────────────────────────────────────────── */
const { copies, audio } = inventory();
console.log(`Varaq ${BOOK} at ${path.relative(ROOT, SRC)}: ${copies.length} text files, ${audio.length} audio clips`);

copyTree(copies);
console.log(`✓ copied ${copies.length} files → ${path.relative(ROOT, DEST)}`);

const chapterIds = fs
  .readdirSync(DEST)
  .filter((n) => isChapter(n) && fs.existsSync(path.join(DEST, n, "index.html")))
  .sort();
const chapters = chapterIds.map(readChapter);
const units = readUnits(chapterIds);

const manifest = {
  book: BOOK,
  source: { repo: path.relative(ROOT, VARAQ), commit: sourceCommit(), pulledAt: new Date().toISOString().slice(0, 10) },
  r2Prefix: R2_PREFIX,
  units,
  chapters,
};
fs.writeFileSync(path.join(DEST, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`✓ manifest: ${chapters.length} chapters in ${units.length} units, ${chapters.reduce((n, c) => n + c.audio, 0)} clips`);

if (upload) {
  console.log(`Uploading audio to r2://${process.env.R2_BUCKET}/${R2_PREFIX}/ …`);
  const { uploaded, skipped, failed } = await uploadAudio(audio);
  console.log(`${failed.length ? "✗" : "✓"} audio: ${uploaded} uploaded, ${skipped} already there, ${failed.length} failed`);
  if (failed.length) {
    for (const f of failed) console.error(`  ${f}`);
    console.error("Run again — objects already uploaded are skipped.");
    process.exit(1);
  }
} else {
  console.log("– audio upload skipped (--no-upload)");
}
