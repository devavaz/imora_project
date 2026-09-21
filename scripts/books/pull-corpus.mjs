#!/usr/bin/env node
/**
 * Resolve every citation in a book's chapters against the live corpus and
 * freeze the result beside the chapter.
 *
 *   node scripts/books/pull-corpus.mjs reading-75
 *   node scripts/books/pull-corpus.mjs reading-75 --only=not-given-is-not-a-feeling
 *   node scripts/books/pull-corpus.mjs reading-75 --backfill   # see below
 *
 * WHY FREEZE
 *
 * A worked example's prose reasons about the exact words of a statement
 * ("notice `caused by`"). Resolved at render time, a drill regenerated next
 * month would leave that paragraph arguing about a sentence no reader can see.
 * So the item is snapshotted into `corpus/<chapter>.json` and `books:validate`
 * re-reads the live corpus to fail when the two have drifted.
 *
 * THE EVIDENCE PROBLEM, AND THE LOOP THAT FIXES IT
 *
 * `QuestionItem.evidence` — the verbatim line the answer turns on — is set on
 * only ~8% of the 5,267 items in the corpus (428 of them). The drill player
 * already knows how to highlight it; there is mostly nothing to highlight.
 *
 * A book cannot work an example without that line, so a chapter may supply it
 * in `evidence/<chapter>.json`, and every supplied span is checked **verbatim
 * against the passage** before it is written anywhere. `--backfill` then
 * writes the verified spans back onto the drill documents, which means writing
 * the book is also what teaches the drill corpus to explain itself: every
 * student who later meets that item in `/drills` gets the highlight, whether
 * or not they ever opened the book.
 *
 * `--backfill` writes to the live database and is never implied. Without it
 * this script only reads.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");

/* ── env ─────────────────────────────────────────────────────────────────── */
for (const line of fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

/* ── args ────────────────────────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const bookSlug = argv.find((a) => !a.startsWith("--"));
const only = argv.find((a) => a.startsWith("--only="))?.slice(7)?.split(",").filter(Boolean);
const backfill = argv.includes("--backfill");
if (!bookSlug) {
  console.error("usage: pull-corpus.mjs <book-slug> [--only=chapter,…] [--backfill]");
  process.exit(1);
}

const BOOK_DIR = path.join(ROOT, "src/data/books", bookSlug);
const CHAPTER_DIR = path.join(BOOK_DIR, "chapters");
const CORPUS_DIR = path.join(BOOK_DIR, "corpus");
const EVIDENCE_DIR = path.join(BOOK_DIR, "evidence");

/* ── the same citation rules the app uses ────────────────────────────────── */
const ITEM_RE = /^drill:([A-Za-z0-9._-]+)#(\d+)$/;
const SET_RE = /^drill:([A-Za-z0-9._-]+)$/;
const CITE_IN_MDX = /\bcite="([^"]+)"/g;

const flat = (s) =>
  String(s)
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();

const NOT_GIVEN = /^(not given|ng)$/i;

/* ── load ────────────────────────────────────────────────────────────────── */
const { neon } = await import("@neondatabase/serverless");
const sql = neon(process.env.DATABASE_URL);

const rows = await sql`select id, data from documents where collection = 'drills'`;
const drills = new Map();
for (const r of rows) {
  const d = r.data?.data ?? r.data;
  drills.set(r.id, { rowId: r.id, outer: r.data, drill: d });
}
console.log(`corpus: ${drills.size} drills`);

const chapters = fs
  .readdirSync(CHAPTER_DIR)
  .filter((f) => f.endsWith(".mdx"))
  .map((f) => f.replace(/\.mdx$/, ""))
  .filter((slug) => !only || only.includes(slug));

let hardFail = 0;
const backfills = [];

for (const chapter of chapters) {
  const mdx = fs.readFileSync(path.join(CHAPTER_DIR, `${chapter}.mdx`), "utf8");
  const cites = [...new Set([...mdx.matchAll(CITE_IN_MDX)].map((m) => m[1]))];
  if (!cites.length) {
    console.log(`  ${chapter}: no citations`);
    continue;
  }

  const evidencePath = path.join(EVIDENCE_DIR, `${chapter}.json`);
  const authored = fs.existsSync(evidencePath) ? JSON.parse(fs.readFileSync(evidencePath, "utf8")) : {};

  const out = { chapter, items: {}, sets: {} };
  const problems = [];

  for (const cite of cites) {
    const item = ITEM_RE.exec(cite);
    const set = SET_RE.exec(cite);
    const drillId = item?.[1] ?? set?.[1];
    const entry = drillId ? drills.get(drillId) : null;

    if (!drillId) { problems.push(`${cite}: not a citation`); continue; }
    if (!entry) { problems.push(`${cite}: no such drill`); continue; }

    const { drill, outer } = entry;
    const skill = drill.skill ?? (drill.passage ? "reading" : "listening");
    const questionType = drill.questionType ?? drill.group?.type ?? outer.question_type;

    if (set) {
      out.sets[cite] = {
        drillId,
        title: drill.title ?? drill.passage?.title ?? outer.topic ?? drillId,
        questionType,
        skill,
        count: drill.group?.items?.length ?? 0,
      };
      continue;
    }

    const number = Number(item[2]);
    const q = drill.group?.items?.find((i) => i.number === number);
    if (!q) { problems.push(`${cite}: drill has no Q${number}`); continue; }

    const answer = drill.answers?.[String(number)] ?? drill.answers?.[number];
    if (answer === undefined) { problems.push(`${cite}: no key for Q${number}`); continue; }

    // The span: the corpus's own, or the chapter's, verified either way.
    const corpusSpan = Array.isArray(q.evidence) ? q.evidence[0] : q.evidence;
    const authoredSpan = authored[cite];
    const span = corpusSpan ?? authoredSpan;

    const haystacks = skill === "reading"
      ? (drill.passage?.paragraphs ?? []).map((p) => ({ label: p.label, text: p.text }))
      : [{ label: undefined, text: drill.listening?.transcript ?? "" }];

    let paragraph;
    if (span) {
      const needle = flat(span);
      paragraph = haystacks.find((p) => flat(p.text).includes(needle));
      if (!paragraph) {
        problems.push(
          `${cite}: the span is not in the passage word for word — ${JSON.stringify(span.slice(0, 60))}`,
        );
        continue;
      }
      if (!corpusSpan && authoredSpan) {
        backfills.push({ drillId, number, span: authoredSpan });
      }
    } else {
      problems.push(`${cite}: no evidence line — add one to evidence/${chapter}.json`);
    }

    // On a NOT GIVEN the span is the near miss, never proof. `drills-wire.ts`
    // already draws that line for the drill player; the book keeps it.
    const isNotGiven = NOT_GIVEN.test(String(Array.isArray(answer) ? answer[0] : answer));

    out.items[cite] = {
      cite,
      drillId,
      number,
      questionType,
      skill,
      prompt: q.prompt,
      ...(q.options?.length ? { options: q.options } : {}),
      answer,
      ...(span && !isNotGiven ? { evidence: span } : {}),
      ...(span && isNotGiven ? { nearMiss: span } : {}),
      ...(paragraph ? { paragraph } : {}),
      sourceTitle: drill.passage?.title ?? drill.listening?.context ?? drill.title ?? drillId,
      sourceRef: outer.source ?? drill.source ?? drillId,
    };
  }

  fs.mkdirSync(CORPUS_DIR, { recursive: true });
  fs.writeFileSync(path.join(CORPUS_DIR, `${chapter}.json`), `${JSON.stringify(out, null, 2)}\n`);

  const n = Object.keys(out.items).length;
  const s = Object.keys(out.sets).length;
  console.log(`  ${chapter}: ${n} items, ${s} sets${problems.length ? ` — ${problems.length} PROBLEM(S)` : ""}`);
  for (const p of problems) { console.log(`     ✗ ${p}`); hardFail++; }
}

if (backfill && backfills.length) {
  console.log(`\nbackfilling ${backfills.length} evidence span(s) into the drill corpus…`);
  const byDrill = new Map();
  for (const b of backfills) {
    if (!byDrill.has(b.drillId)) byDrill.set(b.drillId, []);
    byDrill.get(b.drillId).push(b);
  }
  for (const [drillId, list] of byDrill) {
    const entry = drills.get(drillId);
    const data = structuredClone(entry.outer);
    const inner = data.data ?? data;
    for (const b of list) {
      const q = inner.group.items.find((i) => i.number === b.number);
      if (q && q.evidence === undefined) q.evidence = b.span;
    }
    await sql`update documents set data = ${JSON.stringify(data)}::jsonb, updated_at = now()
              where collection = 'drills' and id = ${drillId}`;
    console.log(`  ✓ ${drillId} (+${list.length})`);
  }
} else if (backfills.length) {
  console.log(`\n${backfills.length} verified span(s) could be written back to the drill corpus — re-run with --backfill`);
}

if (hardFail) {
  console.error(`\n${hardFail} unresolved citation(s). The snapshot was written anyway; books:validate will fail on them.`);
  process.exit(1);
}
console.log("\nok");
