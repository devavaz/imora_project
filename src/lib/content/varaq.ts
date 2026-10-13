import "server-only";

import fs from "node:fs/promises";
import path from "node:path";

/**
 * The Varaq "IELTS Writing" book — fifteen animated, narrated lessons behind
 * Varaq's own cover-and-contents page, pulled unchanged from the sibling
 * `varaq` repository by `npm run varaq:pull` (`scripts/varaq/pull.mjs`, which
 * documents the whole arrangement).
 *
 * Two things live here: the manifest (what the tests check the tree against),
 * and the file reader behind `/courses/ielts-writing/<...file>`, which serves
 * Varaq's static build with the exact shape Varaq gave it so the book page's
 * relative links (`ch01/`, `../`) and the lessons' (`../lib/engine.js`,
 * `audio/en/intro.mp3`, `../ch02/`, `../#ch01`) keep resolving.
 *
 * The files are read with `fs` rather than `import()` because they are not
 * modules — HTML pages, classic scripts, stylesheets — so the route that reads
 * them is listed in `outputFileTracingIncludes` (next.config.ts) and
 * `check-tracing.mjs` fails the build if that entry is ever dropped. The
 * manifest alone is small JSON and is imported statically.
 */

export const VARAQ_BOOK = "ielts-writing";
/** Where the book is served. The lessons' back link `../#chNN` lands here. */
export const VARAQ_MOUNT = `/courses/${VARAQ_BOOK}`;
/** Literal on purpose: `check-tracing.mjs` looks for this string in the route's chunk. */
const CONTENT_ROOT = "content/varaq";

export interface VaraqChapter {
  /** `ch01` … — the folder name, and the id of the row on Varaq's contents page. */
  id: string;
  number: number;
  /** As Varaq wrote it (English and Uzbek mixed); content, not chrome. */
  title: string;
  minutes: number;
  /** Narration language — the audio folder. */
  language: string;
  /** The chapter the lesson's own "next" button opens, or null for the last. */
  next: string | null;
  /** Narration clips on R2. */
  audio: number;
}

export interface VaraqUnit {
  title: string;
  chapters: string[];
}

export interface VaraqManifest {
  book: string;
  source: { repo: string; commit: string | null; pulledAt: string };
  r2Prefix: string;
  units: VaraqUnit[];
  chapters: VaraqChapter[];
}

const CHAPTER_ID = /^ch\d{2}$/;

export function validateManifest(raw: unknown): VaraqManifest {
  const m = raw as VaraqManifest;
  if (!m || m.book !== VARAQ_BOOK) throw new Error(`varaq manifest: book is ${String(m?.book)}, expected ${VARAQ_BOOK}`);
  if (!Array.isArray(m.chapters) || m.chapters.length === 0) throw new Error("varaq manifest: no chapters");
  if (!Array.isArray(m.units) || m.units.length === 0) throw new Error("varaq manifest: no units");
  const ids = new Set<string>();
  m.chapters.forEach((c, i) => {
    if (!CHAPTER_ID.test(c.id)) throw new Error(`varaq manifest: bad chapter id ${c.id}`);
    if (c.number !== i + 1) throw new Error(`varaq manifest: ${c.id} is number ${c.number}, expected ${i + 1}`);
    if (c.id !== `ch${String(c.number).padStart(2, "0")}`) throw new Error(`varaq manifest: ${c.id} is numbered ${c.number}`);
    if (!c.title || !(c.minutes > 0)) throw new Error(`varaq manifest: ${c.id} needs a title and minutes`);
    if (c.next !== null && !CHAPTER_ID.test(c.next)) throw new Error(`varaq manifest: ${c.id} has next ${c.next}`);
    ids.add(c.id);
  });
  const placed = new Map<string, number>();
  for (const u of m.units) {
    if (!u.title || !Array.isArray(u.chapters) || u.chapters.length === 0) throw new Error("varaq manifest: empty unit");
    for (const id of u.chapters) {
      if (!ids.has(id)) throw new Error(`varaq manifest: unit "${u.title}" lists unknown ${id}`);
      placed.set(id, (placed.get(id) ?? 0) + 1);
    }
  }
  for (const id of ids) {
    if (placed.get(id) !== 1) throw new Error(`varaq manifest: ${id} is in ${placed.get(id) ?? 0} units, expected 1`);
  }
  for (const c of m.chapters) {
    if (c.next && !ids.has(c.next)) throw new Error(`varaq manifest: ${c.id} points at missing ${c.next}`);
  }
  return m;
}

export async function getWritingBook(): Promise<VaraqManifest> {
  const mod = await import("@content/varaq/ielts-writing/manifest.json");
  return validateManifest(mod.default);
}

/* ── serving the copied tree ─────────────────────────────────────────────── */

/**
 * What the route will hand out, by extension. The book page and the lessons
 * are HTML; the player and Varaq's built chunks are JS and CSS; the rest is
 * what a Next static build may put under `_next/static`.
 */
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
};

/** A plain file or folder name. `_next` and `[book]` appear in Next's chunk paths, hence the underscore and brackets; a leading dot never does. */
const SAFE_SEGMENT = /^[A-Za-z0-9_[\]][A-Za-z0-9[\]._-]*$/;

/**
 * `/courses/ielts-writing/<...file>` → a path inside the copied tree, or null
 * for anything that is not part of the book:
 *
 *   index.html                         Varaq's cover-and-contents page
 *   chNN/index.html, chNN/audio/…      a lesson and its timings (clips redirect to R2)
 *   lib/…                              the lesson player
 *   _next/static/…                     the JS and CSS of Varaq's built page
 *
 * `..`, absolute and dotfile segments fail `SAFE_SEGMENT`, and the last
 * segment has to carry a known extension, so the returned path can never
 * leave the book or name a directory.
 */
export function resolveLessonPath(file: string[]): string | null {
  if (file.length === 0 || file.length > 8) return null;
  if (!file.every((s) => SAFE_SEGMENT.test(s) && !s.endsWith("."))) return null;
  const [dir] = file;
  const isRoot = file.length === 1 && dir === "index.html";
  if (!isRoot && dir !== "lib" && dir !== "_next" && !CHAPTER_ID.test(dir)) return null;
  const ext = path.posix.extname(file[file.length - 1]).toLowerCase();
  if (!(ext in TYPES)) return null;
  return file.join("/");
}

export function lessonContentType(rel: string): string {
  return TYPES[path.posix.extname(rel).toLowerCase()];
}

/**
 * How long each kind of file may be cached. A page is per-reader — the route
 * sends a signed-out reader to /login — so nothing may cache it. Varaq's built
 * chunks carry a content hash in their name and are immutable. The player and
 * timings keep their names when Varaq changes them, so the browser has to ask
 * every time (`must-revalidate`; the route answers 304 on a matching ETag) —
 * a `stale-while-revalidate` here let Chrome keep showing last week's player
 * after a fix had shipped. The CDN may hold them a day: a deploy clears it.
 */
export function lessonCacheControl(rel: string): string {
  if (rel.endsWith(".html")) return "private, no-store";
  if (rel.startsWith("_next/static/")) return "public, max-age=31536000, immutable";
  return "public, max-age=0, must-revalidate, s-maxage=86400";
}

/**
 * Where a narration clip really lives. `next.config.ts` redirects
 * `/courses/ielts-writing/chNN/audio/<lang>/<clip>.mp3` here at the edge, so
 * this is only reached when that redirect is bypassed (a dev server started
 * without the env var, say) — and then the route redirects the same way.
 */
export function lessonAudioUrl(rel: string): string {
  const base = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "").replace(/\/+$/, "");
  return `${base}/varaq/${VARAQ_BOOK}/${rel}`;
}

/** The file's bytes, or null when the copied tree does not have it. */
export async function readLessonFile(rel: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(path.join(process.cwd(), CONTENT_ROOT, VARAQ_BOOK, rel));
  } catch {
    return null;
  }
}
