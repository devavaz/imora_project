#!/usr/bin/env node
/**
 * The book gate.
 *
 *   node scripts/books/validate.mjs            # every book
 *   node scripts/books/validate.mjs reading-75
 *   node scripts/books/validate.mjs reading-75 --live   # also diff against the corpus
 *
 * Offline by default so it can run in CI beside the other content tests. The
 * `--live` pass is the drift check: a snapshot is frozen on purpose, and the
 * only way a frozen thing stays honest is something that re-reads the source.
 *
 * WHAT IT ENFORCES, AND WHY EACH ONE IS HERE
 *
 * 1. **A thesis.** One sentence the book argues. A book that cannot state one
 *    is a folder with a cover on it, and every course on the shelf today is
 *    exactly that.
 *
 * 2. **Chapters climb.** `assumes` may only name chapters earlier in the
 *    spine. This is the whole difference between a book and fifteen articles:
 *    chapter 7 is allowed to depend on chapter 6, and a reader who has read to
 *    here can be *relied on*. A generator that writes each lesson blind cannot
 *    produce this, which is why it has to be checked rather than hoped for.
 *
 * 3. **One error class per chapter, unique across the book.** The unit that
 *    makes feedback compound (see `src/lib/grammar/tags.ts` for the pattern
 *    that already works). Two chapters on one error class means the book has
 *    lost track of what it is teaching.
 *
 * 4. **Every citation resolves**, and every quoted span is **verbatim** in the
 *    paragraph it claims to come from. A model asked to quote will tidy the
 *    line about a third of the time, and the hedge it tidies away is usually
 *    the word the answer turns on.
 *
 * 5. **The chapter is grounded.** At least `minWorked` real items worked, and
 *    at least `workedShare` of the chapter's words inside those examples. This
 *    is the anti-filler rule, and it is a floor rather than a ceiling on
 *    purpose: the complaint about the current lessons is not that they are
 *    long, it is that nothing in them is real.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const BOOKS = path.join(ROOT, "src/data/books");

const argv = process.argv.slice(2);
const live = argv.includes("--live");
const only = argv.find((a) => !a.startsWith("--"));

const DEFAULT_BUDGET = { minWords: 1200, maxWords: 3200, minWorked: 2, workedShare: 0.2 };

const flat = (s) =>
  String(s)
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Words as a reader meets them: component tags and table pipes are not prose. */
function countWords(mdx) {
  return flat(
    mdx
      .replace(/<[^>]+>/g, " ")
      .replace(/\|/g, " ")
      .replace(/[#*`_>-]/g, " "),
  )
    .split(" ")
    .filter(Boolean).length;
}

const WORKED_BLOCK = /<Worked\b[^>]*>([\s\S]*?)<\/Worked>/g;

let failures = 0;
const fail = (where, msg) => { console.log(`  ✗ ${where}: ${msg}`); failures++; };
const warn = (where, msg) => console.log(`  ~ ${where}: ${msg}`);

const books = fs
  .readdirSync(BOOKS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .filter((b) => !only || b === only);

if (!books.length) {
  console.error(only ? `no book "${only}"` : "no books");
  process.exit(1);
}

let liveDrills = null;
if (live) {
  for (const line of fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql`select id, data from documents where collection = 'drills'`;
  liveDrills = new Map(rows.map((r) => [r.id, r.data?.data ?? r.data]));
}

for (const book of books) {
  console.log(`\n${book}`);
  const dir = path.join(BOOKS, book);
  const spinePath = path.join(dir, "book.json");
  if (!fs.existsSync(spinePath)) { fail(book, "no book.json"); continue; }
  const spine = JSON.parse(fs.readFileSync(spinePath, "utf8"));
  const budget = { ...DEFAULT_BUDGET, ...(spine.budget ?? {}) };

  /* 1 — the spine */
  if (!spine.thesis || spine.thesis.trim().split(/\s+/).length < 6) {
    fail(book, "no thesis (one sentence the whole book argues)");
  }
  if (!spine.runningCase) warn(book, "no runningCase — a book repeats its example on purpose");

  const chapters = (spine.parts ?? []).flatMap((p) => p.chapters ?? []);
  if (!chapters.length) fail(book, "no chapters");

  /* 2 + 3 — climbing, and one error class each */
  const seenSlugs = new Set();
  const seenClasses = new Map();
  chapters.forEach((ch, i) => {
    const at = `${book}/${ch.slug ?? `#${i}`}`;
    if (!ch.slug) fail(at, "no slug");
    if (!ch.claim || ch.claim.trim().split(/\s+/).length < 5) fail(at, "no claim (one sentence: what this chapter fixes)");
    if (!ch.errorClass) fail(at, "no errorClass");
    if (!ch.minutes) fail(at, "no minutes");
    if (ch.errorClass) {
      if (seenClasses.has(ch.errorClass)) {
        fail(at, `errorClass "${ch.errorClass}" is already chapter "${seenClasses.get(ch.errorClass)}"`);
      } else seenClasses.set(ch.errorClass, ch.slug);
    }
    for (const dep of ch.assumes ?? []) {
      if (!seenSlugs.has(dep)) {
        fail(at, `assumes "${dep}", which is not an earlier chapter — a book climbs`);
      }
    }
    seenSlugs.add(ch.slug);
  });

  /* 4 + 5 — the chapters themselves */
  const chapterDir = path.join(dir, "chapters");
  const onDisk = fs.existsSync(chapterDir)
    ? fs.readdirSync(chapterDir).filter((f) => f.endsWith(".mdx")).map((f) => f.replace(/\.mdx$/, ""))
    : [];
  for (const orphan of onDisk.filter((f) => !seenSlugs.has(f))) {
    fail(`${book}/${orphan}`, "a chapter file the spine does not list");
  }

  for (const ch of chapters) {
    const at = `${book}/${ch.slug}`;
    const mdxPath = path.join(chapterDir, `${ch.slug}.mdx`);
    if (!fs.existsSync(mdxPath)) { warn(at, "not written yet"); continue; }
    const mdx = fs.readFileSync(mdxPath, "utf8");

    const corpusPath = path.join(dir, "corpus", `${ch.slug}.json`);
    const corpus = fs.existsSync(corpusPath)
      ? JSON.parse(fs.readFileSync(corpusPath, "utf8"))
      : { items: {}, sets: {} };

    // Every citation the prose makes has to have been resolved.
    const cites = [...new Set([...mdx.matchAll(/\bcite="([^"]+)"/g)].map((m) => m[1]))];
    for (const cite of cites) {
      if (!corpus.items[cite] && !corpus.sets[cite]) {
        fail(at, `${cite} is not in the snapshot — run books:pull`);
      }
    }
    if (!cites.some((c) => corpus.sets[c])) {
      fail(at, "no <Problems> block — a chapter ends in work the reader does");
    }

    // Every frozen span still sits, word for word, in the paragraph it names.
    for (const item of Object.values(corpus.items)) {
      const span = item.evidence ?? item.nearMiss;
      if (!span) { fail(at, `${item.cite}: no evidence line`); continue; }
      if (!item.paragraph) { fail(at, `${item.cite}: no paragraph`); continue; }
      if (!flat(item.paragraph.text).includes(flat(span))) {
        fail(at, `${item.cite}: the quoted line is not in its paragraph word for word`);
      }
      const isNG = /^(not given|ng)$/i.test(String(Array.isArray(item.answer) ? item.answer[0] : item.answer));
      if (isNG && item.evidence) {
        fail(at, `${item.cite}: a NOT GIVEN item has no proof — that span is a near miss, not evidence`);
      }
      if (!isNG && item.nearMiss) {
        fail(at, `${item.cite}: only a NOT GIVEN item carries a near miss`);
      }
      if (live && liveDrills) {
        const d = liveDrills.get(item.drillId);
        if (!d) fail(at, `${item.cite}: drill is gone from the corpus`);
        else {
          const q = d.group?.items?.find((i) => i.number === item.number);
          if (!q) fail(at, `${item.cite}: question is gone from the drill`);
          else if (flat(q.prompt) !== flat(item.prompt)) {
            fail(at, `${item.cite}: the statement has changed since the chapter was written`);
          }
          const key = d.answers?.[String(item.number)];
          if (key !== undefined && flat(String(key)) !== flat(String(item.answer))) {
            fail(at, `${item.cite}: the key has changed (${key} vs ${item.answer})`);
          }
        }
      }
    }

    // Grounded: real items, and enough of the chapter spent inside them.
    const blocks = [...mdx.matchAll(WORKED_BLOCK)];
    const total = countWords(mdx);
    const worked = blocks.reduce((n, m) => n + countWords(m[1]), 0);
    const share = total ? worked / total : 0;

    if (blocks.length < budget.minWorked) {
      fail(at, `${blocks.length} worked example(s); the book asks for ${budget.minWorked}`);
    }
    if (share < budget.workedShare) {
      fail(at, `${Math.round(share * 100)}% of the chapter is inside a worked example; the floor is ${Math.round(budget.workedShare * 100)}%`);
    }
    if (total < budget.minWords) fail(at, `${total} words; the floor is ${budget.minWords}`);
    if (total > budget.maxWords) fail(at, `${total} words; the ceiling is ${budget.maxWords}`);

    console.log(`  · ${ch.slug}: ${total} words, ${blocks.length} worked (${Math.round(share * 100)}%), ${cites.length} citations`);
  }
}

console.log(failures ? `\n${failures} failure(s)` : "\nok");
process.exit(failures ? 1 : 0);
