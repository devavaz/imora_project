import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import manifest from "@content/varaq/ielts-writing/manifest.json";
import {
  lessonAudioUrl,
  lessonCacheControl,
  lessonContentType,
  resolveLessonPath,
  validateManifest,
  VARAQ_BOOK,
  VARAQ_MOUNT,
} from "./varaq";

/**
 * The Varaq Writing book is copied in unchanged by `npm run varaq:pull`, and
 * nothing in this repo edits it. These tests pin what can still go wrong: the
 * manifest and the copied tree drifting apart (a chapter pulled without its
 * player, a `next` link into a chapter that was not), Varaq's page asking for
 * a built chunk that was not copied or built without the asset prefix, and a
 * reference that will not resolve under this app's mount.
 */

const ROOT = path.resolve(__dirname, "../../..");
const BOOK_DIR = path.join(ROOT, "content/varaq", VARAQ_BOOK);
const book = validateManifest(manifest);

const exists = (...rel: string[]) => fs.existsSync(path.join(BOOK_DIR, ...rel));
const refsIn = (html: string) =>
  [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));

describe("the Varaq Writing book", () => {
  it("has a manifest the loader accepts", () => {
    expect(book.chapters.length).toBeGreaterThanOrEqual(15);
    expect(book.units.length).toBeGreaterThanOrEqual(2);
    expect(book.r2Prefix).toBe(`varaq/${VARAQ_BOOK}`);
  });

  it("ships the player every lesson loads", () => {
    for (const f of ["engine.js", "lang.js", "engine.css", "lang.css"]) {
      expect(exists("lib", f), `lib/${f} missing — run npm run varaq:pull`).toBe(true);
    }
  });

  it("has a lesson and its timings for every chapter, and a manifest row for every lesson", () => {
    for (const c of book.chapters) {
      expect(exists(c.id, "index.html"), `${c.id}/index.html`).toBe(true);
      expect(exists(c.id, "audio", c.language, "timings.js"), `${c.id} timings`).toBe(true);
      expect(c.audio, `${c.id} has no narration clips`).toBeGreaterThan(0);
    }
    const onDisk = fs
      .readdirSync(BOOK_DIR)
      .filter((n) => /^ch\d{2}$/.test(n))
      .sort();
    expect(onDisk).toEqual(book.chapters.map((c) => c.id));
  });

  it("copies no audio into the repo", () => {
    // The clips live on R2 (`r2Prefix`); 36MB of MP3 in the tree means the
    // pull script's filter broke.
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
      );
    expect(walk(BOOK_DIR).filter((f) => /\.mp3$/i.test(f))).toEqual([]);
  });

  it("ships Varaq's own cover-and-contents page, built for this mount", () => {
    // The rail row opens this page. It is a Next static export, so its chunks
    // are absolute URLs: built without VARAQ_ASSET_PREFIX they would point at
    // /_next/…, which here is imora's own and 404s. Every chunk it names has
    // to be under the mount and in the copied tree.
    expect(exists("index.html"), "index.html missing — run npm run varaq:pull").toBe(true);
    const html = fs.readFileSync(path.join(BOOK_DIR, "index.html"), "utf8");
    const refs = refsIn(html);
    const chunks = refs.filter((r) => r.includes("/_next/"));
    expect(chunks.length).toBeGreaterThan(0);
    for (const ref of chunks) {
      expect(ref.startsWith(`${VARAQ_MOUNT}/_next/`), `${ref} is not under the mount`).toBe(true);
      const rel = ref.slice(VARAQ_MOUNT.length + 1).split("/");
      expect(resolveLessonPath(rel), `${ref} would not be served`).not.toBeNull();
      expect(exists(...rel), `${ref} was not copied`).toBe(true);
    }
    expect(html, "a chunk escaped the asset prefix").not.toMatch(/["'(]\/_next\//);
    // Its chapter links are relative (`ch01/`) and name chapters that exist.
    const chapterLinks = refs.filter((r) => /^ch\d{2}\/$/.test(r));
    expect(chapterLinks.length).toBeGreaterThanOrEqual(book.chapters.length);
    for (const link of chapterLinks) expect(exists(link.slice(0, -1), "index.html"), link).toBe(true);
  });

  it("keeps every lesson's references inside the mount", () => {
    // A lesson is served at /courses/ielts-writing/chNN/index.html and reaches
    // the player and its timings by relative path. A root-absolute or external
    // URL would resolve against this app, not the book, and a relative one has
    // to name a file that was actually copied.
    for (const c of book.chapters) {
      const html = fs.readFileSync(path.join(BOOK_DIR, c.id, "index.html"), "utf8");
      for (const ref of refsIn(html)) {
        if (ref.startsWith("#") || ref.startsWith("data:")) continue;
        expect(ref, `${c.id} references ${ref}`).not.toMatch(/^(\/|https?:)/);
        expect(exists(c.id, ...ref.split("/")), `${c.id} references ${ref}, which was not copied`).toBe(true);
      }
      expect(html, `${c.id} declares a different chapter number`).toMatch(
        new RegExp(`const CHAPTER\\s*=\\s*\\{[^;]*\\bnumber:\\s*${c.number}\\b`),
      );
      // Its "next" button and back link both walk up one level — the mount.
      if (c.next) expect(html).toContain(`next: '../${c.next}/'`);
    }
  });

  it("chains the chapters in reading order", () => {
    book.chapters.forEach((c, i) => {
      const following = book.chapters[i + 1];
      expect(c.next).toBe(following ? following.id : null);
    });
  });
});

describe("resolveLessonPath", () => {
  it("accepts the files the book asks for", () => {
    expect(resolveLessonPath(["index.html"])).toBe("index.html");
    expect(resolveLessonPath(["ch01", "index.html"])).toBe("ch01/index.html");
    expect(resolveLessonPath(["lib", "engine.js"])).toBe("lib/engine.js");
    expect(resolveLessonPath(["ch15", "audio", "en", "timings.js"])).toBe("ch15/audio/en/timings.js");
    expect(resolveLessonPath(["ch01", "audio", "en", "q1.mp3"])).toBe("ch01/audio/en/q1.mp3");
    expect(resolveLessonPath(["_next", "static", "chunks", "app", "[book]", "page-8db2.js"])).toBe(
      "_next/static/chunks/app/[book]/page-8db2.js",
    );
    expect(resolveLessonPath(["_next", "static", "css", "358002ff.css"])).toBe("_next/static/css/358002ff.css");
  });

  it("rejects anything that is not part of the book", () => {
    expect(resolveLessonPath([])).toBeNull();
    expect(resolveLessonPath(["ch1", "index.html"])).toBeNull();
    expect(resolveLessonPath(["public", "x.js"])).toBeNull();
    expect(resolveLessonPath(["lib", "..", "x.js"])).toBeNull();
    expect(resolveLessonPath(["lib", "/etc/passwd"])).toBeNull();
    expect(resolveLessonPath(["lib", "a/b.js"])).toBeNull();
    expect(resolveLessonPath(["ch01", "index.htm"])).toBeNull();
    expect(resolveLessonPath(["manifest.json"])).toBeNull();
    expect(resolveLessonPath(["ch01", ".env"])).toBeNull();
    expect(resolveLessonPath(["_next", "static", "x.txt"])).toBeNull();
    expect(resolveLessonPath(["a", "b", "c", "d", "e", "f", "g", "h", "i.js"])).toBeNull();
  });

  it("types and caches what it serves", () => {
    expect(lessonContentType("index.html")).toMatch(/^text\/html/);
    expect(lessonContentType("lib/engine.js")).toMatch(/^text\/javascript/);
    expect(lessonContentType("lib/lang.css")).toMatch(/^text\/css/);
    expect(lessonCacheControl("index.html")).toBe("private, no-store");
    expect(lessonCacheControl("ch01/index.html")).toBe("private, no-store");
    expect(lessonCacheControl("_next/static/chunks/main.js")).toContain("immutable");
    expect(lessonCacheControl("lib/engine.js")).toContain("s-maxage");
  });

  it("sends a clip to the book's R2 prefix", () => {
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://cdn.example/";
    expect(lessonAudioUrl("ch01/audio/en/intro.mp3")).toBe(
      `https://cdn.example/${book.r2Prefix}/ch01/audio/en/intro.mp3`,
    );
  });

  it("mounts where the lessons expect their parent", () => {
    expect(VARAQ_MOUNT).toBe("/courses/ielts-writing");
  });
});
