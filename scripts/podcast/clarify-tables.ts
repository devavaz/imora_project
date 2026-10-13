#!/usr/bin/env tsx
/**
 * Make the daily Challenge's podcast tables clearer to read — one table at a
 * time, with agy — until agy's usage cap says stop.
 *
 *   npm run podcast:clarify-tables                    # dry run: print before/after for the next table
 *   npm run podcast:clarify-tables -- --write         # write each table that passes the gates
 *   npm run podcast:clarify-tables -- --write --all   # keep going through the 30 days until the cap
 *   npm run podcast:clarify-tables -- --write --all --every  # the 30 days first, then every other table
 *   npm run podcast:clarify-tables -- --only=p0pd00xc # one episode
 *
 * Only the table's `context` is rewritten: its title, headings, row labels and
 * the sentence frame around each blank. The blanks, `answers` and `evidence`
 * stay exactly as they are, so `content/roadmap/daily-listening.json` (whose
 * "Hear it again" clips are cut around the evidence) needs no rebuild.
 *
 * A rewrite is kept only if every gate holds: same rows in the same order,
 * same blank numbers, every checkTable rule still passes (no answer printed in
 * the table, no copied audio, and so on), and no label is a wall of text. A
 * rewrite that fails is not written; the table is reported and skipped.
 *
 * Done tables are listed in `.tmp/clarify-tables-done.json` (gitignored), and
 * every agy answer is cached under `.tmp/agy-cache/clarify-table/`, so a run
 * the cap cut short resumes without paying for anything twice.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import type { PodcastTableExercise } from "@/data/bbc/table-exercise";
import type { TimedTranscript } from "@/data/bbc/timings";
import { checkTable, parseTable } from "@/lib/podcast-table";

import { askJson, QuotaError } from "../lib/agy-json.mjs";

const ROOT = process.cwd(); // run from the repo root, as npm does
const TABLES = join(ROOT, "content/podcast/tables");
const EPISODES = join(ROOT, "content/podcast/episodes");
const TIMINGS = join(ROOT, "src/data/bbc/timings");
const DONE_FILE = join(ROOT, ".tmp/clarify-tables-done.json");

const args = process.argv.slice(2);
const write = args.includes("--write");
const all = args.includes("--all");
const every = args.includes("--every");
const only = args.find((a) => a.startsWith("--only="))?.slice(7);

const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const done: string[] = existsSync(DONE_FILE) ? readJson(DONE_FILE) : [];
const markDone = (id: string) => {
  if (done.includes(id)) return;
  done.push(id);
  mkdirSync(dirname(DONE_FILE), { recursive: true });
  writeFileSync(DONE_FILE, JSON.stringify(done, null, 2) + "\n");
};

const RUBRIC = `You are rewriting the wording of an IELTS-style listening table so that a learner knows exactly what to listen for and what kind of answer to write. The learners are Uzbek students at about A2-B1 level, so use plain, short English.

You change ONLY the wording around the blanks. You must not change what is tested.

HARD RULES
1. Keep exactly the same rows, in the same order, with the same blank numbers (1_____, 2_____ ...) in the same rows. Do not add, remove, merge or reorder rows or blanks. Write each blank exactly as N_____ (digit, then five underscores).
2. Each blank must still be filled by exactly the KEY given below, and by nothing else that fits as well. Make the sentence frame narrow enough that the key is the natural answer (a year, a number, a place, a person, an adjective, a thing...) but never print the key, or another form of it (plural, stem), anywhere in the table.
3. Keep the table format: a title line, one empty line, a heading row, then one row per line, columns separated by " | ". Two columns.

STYLE RULES
4. The LEFT cell is a short noun phrase (max 8 words) that says what to listen for and, where it helps, what kind of answer it is: "Year the story made headlines", "Number of years in prison", "Word that describes the service". No half-sentences, no statements like "Tom tells us the film was only".
5. The RIGHT cell is a short phrase or sentence (max 12 words) with the blank in a spot where its grammar shows what to write (after "Absolutely ..." an adjective; after "in ..." a year or place). One blank per cell.
6. Paraphrase the audio; never copy more than four words in a row from it. But do not make a row harder than the original: keep the same fact, just clearer.
7. Name the two column headings for what this table lists ("Topic | Details" is the generic heading we are moving away from; use something specific such as "Feature | Detail" or "Person | What they said").
8. Keep the title unless it is vague; at most 8 words.
9. Plain words: no idioms, no rare vocabulary in the table text that the audio does not already use.
10. If a row is already clear, leave it exactly as it is. Change only what is unclear; a rewrite that is not clearer than the original is a failure.
11. Add no fact the audio does not say. Do not narrow a row with a detail you inferred ("music event" for a concert the speaker never calls musical).
12. Do not use a more general word for the key as a category cue when a learner could write that general word instead of the key (label "Type of message" with key "text" invites the answer "message"). Ask what the answer completes instead ("What the crush did not answer").
13. At least one row must stay fully pre-filled (no blank), as in the original, to show the student the shape.

Reply with JSON only:
{"context": "<the whole new table, lines separated by \\n>", "notes": "<one short line: what you made clearer>"}`;

function prompt(ex: PodcastTableExercise, transcript: string): string {
  const keys = Object.entries(ex.answers)
    .map(([n, a]) => `  ${n}. KEY: ${a.join(" / ")}   (heard in: "${ex.evidence[n]}")`)
    .join("\n");
  return `${RUBRIC}

TABLE NOW (IELTS section ${ex.section}; word limit: ${ex.wordLimit}):
${ex.context}

KEYS:
${keys}

TRANSCRIPT OF THE AUDIO:
${transcript}`;
}

function reviewPrompt(ex: PodcastTableExercise, next: string, transcript: string): string {
  const keys = Object.entries(ex.answers).map(([n, a]) => `  ${n}. ${a.join(" / ")}`).join("\n");
  return `You are a strict IELTS listening examiner comparing two versions of a table. A learner (A2-B1) sees the table and hears the audio once. Judge ONLY the table's wording; the keys and the audio are fixed and not up for debate.

Rules for judging:
- The answer must obey the word limit "${ex.wordLimit}". A longer phrase that breaks the limit ("curly hair" for "hair") is NOT an alternative answer.
- Do not question the key itself, or whether the audio could have been written differently.
- A blank is a problem only if, in the NEW table, a careful learner would be likely to write something other than the key because of the table's wording: a hint at a word the audio does not say, a label so vague the learner cannot tell what to listen for, or a sentence frame that points to the wrong kind of word.
- If the ORIGINAL table had the same weakness and the NEW wording is no worse, answer "ok". Only flag what the new wording introduces or leaves clearly unclear.

ORIGINAL TABLE:
${ex.context}

NEW TABLE:
${next}

KEYS:
${keys}

TRANSCRIPT:
${transcript}

Reply with JSON only: {"verdicts":{"<blank number>":"ok" | "<one short sentence: what in the NEW wording is unclear or misleading>"}}`;
}

/** Why a rewritten table must not replace the current one, or null. */
function problems(ex: PodcastTableExercise, next: string, transcript: string, timings: TimedTranscript | null): string[] {
  const errs: string[] = [];
  const before = parseTable(ex.context);
  const after = parseTable(next);
  const blanksOf = (rows: ReturnType<typeof parseTable>["body"]) =>
    rows.map((r) => r.flatMap((c) => c.flatMap((p) => ("blank" in p ? [p.blank] : []))).join(","));
  if (after.body.length !== before.body.length) errs.push(`${after.body.length} rows, was ${before.body.length}`);
  else if (blanksOf(after.body).join("|") !== blanksOf(before.body).join("|")) errs.push("blanks moved to different rows");
  const longest = Math.max(...after.body.flat().map((c) => c.map((p) => ("text" in p ? p.text : "x")).join("").length));
  if (longest > 110) errs.push(`a cell is ${longest} characters long`);
  errs.push(...checkTable({ ...ex, context: next }, transcript, timings));
  return errs;
}

async function main() {
const plan = readJson<{ days: Array<{ day: number; episodeId: string }> }>(join(ROOT, "content/roadmap/daily-listening.json"));
const days = plan.days.map((d) => d.episodeId);
// --every: the Challenge's days still go first, then every other table on disk.
const rest = every
  ? readdirSync(TABLES).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).filter((id) => !days.includes(id)).sort()
  : [];
const queue = [...days, ...rest].filter((id) => (only ? id === only : !done.includes(id)));

if (!queue.length) {
  console.log(only ? `${only} is not in the plan` : every ? "every table is done" : "all 30 tables are done");
  return;
}

let written = 0;
for (const id of queue) {
  const file = join(TABLES, `${id}.json`);
  const ex = readJson<PodcastTableExercise>(file);
  const { transcript } = readJson<{ transcript: string }>(join(EPISODES, `${id}.json`));
  const timingsPath = join(TIMINGS, `${id}.json`);
  const timings = existsSync(timingsPath) ? readJson<TimedTranscript>(timingsPath) : null;

  let next = "";
  let notes = "";
  let errs: string[] = [];
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const feedback = errs.length ? `\n\nYOUR PREVIOUS ATTEMPT WAS REJECTED:\n- ${errs.join("\n- ")}\nFix exactly that; if a row was already clear, keep its original wording.` : "";
      const reply: { context: string; notes?: string } = await askJson("clarify-table", prompt(ex, transcript) + feedback, {
        validate: (x: { context?: unknown }) => (typeof x?.context === "string" && x.context.includes("|") ? null : "no table in `context`"),
      });
      next = reply.context.replace(/\r/g, "").trim();
      notes = reply.notes ?? "";
      errs = problems(ex, next, transcript, timings);
      if (!errs.length) {
        // A second, sceptical read: gates cannot see "a learner could write a synonym".
        const review: { verdicts: Record<string, string> } = await askJson("clarify-review", reviewPrompt(ex, next, transcript), {
          validate: (x: { verdicts?: unknown }) => (x?.verdicts && typeof x.verdicts === "object" ? null : "no verdicts"),
        });
        errs = Object.entries(review.verdicts)
          .filter(([, v]) => String(v).trim().toLowerCase() !== "ok")
          .map(([n, v]) => `Q${n}: ${v}`);
      }
      if (!errs.length) break;
    }
  } catch (e) {
    if (e instanceof QuotaError) {
      console.error(`\n✗ ${e.message} — ${written} written this run, ${done.length} done in all. Re-run once the cap lifts.`);
      process.exit(2);
    }
    console.log(`✗ ${id}: ${(e as Error).message}`);
    continue;
  }

  console.log(`\n=== ${id}  (${ex.section === 1 ? "beginner" : "section 3"})`);
  console.log("--- before\n" + ex.context + "\n--- after\n" + next);
  if (notes) console.log(`note: ${notes}`);
  if (errs.length) {
    console.log(`✗ rejected, not written:\n  - ${errs.join("\n  - ")}`);
    if (only || !all) break;
    continue;
  }
  if (next === ex.context) {
    // The examiner found the table already clear: nothing to write, nothing to redo.
    if (write) markDone(id);
    console.log("✓ already clear, left as it is");
  } else if (write) {
    writeFileSync(file, JSON.stringify({ ...ex, context: next }, null, 2) + "\n");
    markDone(id);
    written++;
    console.log("✓ written");
  } else {
    console.log("✓ passes the gates (dry run, not written)");
  }
  if (!all) break;
}
console.log(`\n${written} written this run`);
}

main();
