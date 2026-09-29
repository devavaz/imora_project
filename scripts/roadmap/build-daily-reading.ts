#!/usr/bin/env tsx
/**
 * The daily Challenge's Reading plan — which reading drill each day opens.
 *
 *   npm run roadmap:daily-reading
 *
 * One drill per day from the live reading corpus (Neon, read-only here). The
 * question type rotates through TYPES so twelve days meet twelve types, and
 * difficulty climbs with the road: easy for the first ten days, then medium,
 * hard for the last five, falling back when a type runs short.
 *
 * The step shows a short read — one or two paragraphs and three questions
 * (`shortRead`) — so a drill qualifies only if it has one, every one of the
 * three answers can be shown in it (the "Find it" round), and it yields "same
 * meaning" pairs: MIN_PAIRS, or one for a TRUE/FALSE type, where only the
 * TRUE statements are paraphrases. These are the functions the page's own
 * routes run, so the plan and the page cannot disagree about a drill.
 *
 * Five types never appear. "Which paragraph" and heading questions need the
 * whole passage in view; choose-TWO options are too short to paraphrase; a
 * diagram's or a short-answer question's prompt is not a statement.
 *
 * Only ids are written. The passage, questions and review are read live when
 * the step opens, so an admin edit to a drill reaches the Challenge as it
 * reaches every other page.
 *
 * A day marked `pinned` was chosen by hand — Day 1's sleep text, say — and a
 * re-run leaves it exactly as it is.
 *
 * A day may also carry an `image` — an illustration of its text, added by hand
 * or by an image script. A re-run keeps each drill's image, so regenerating the
 * plan never throws artwork away.
 *
 * Output: `content/roadmap/daily-reading.json`. Needs DATABASE_URL.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildReadingReview, shortRead, trimToShortRead } from "../../src/lib/roadmap/reading-review";
import { loadEnv, neonReadingDrillDocs } from "../lib/drill-corpus.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "content/roadmap/daily-reading.json");
const DAYS = 30;
const MIN_PAIRS = 2;

const TYPES = [
  "note_completion",
  "true_false_not_given",
  "multiple_choice",
  "sentence_completion",
  "summary_completion",
  "matching_features",
  "table_completion",
  "matching_sentence_endings",
  "flow_chart_completion",
  "yes_no_not_given",
] as const;

function difficultyFor(day: number): string[] {
  if (day <= 10) return ["easy", "medium", "hard"];
  if (day > DAYS - 5) return ["hard", "medium", "easy"];
  return ["medium", "hard", "easy"];
}

type Doc = {
  id: string;
  group: { type: string; range: [number, number]; items: unknown[] };
  answers: Record<string, unknown>;
  doc: { difficulty?: string; question_type?: string; data: { passage: { paragraphs: { text: string }[] } } };
};

function qualifies(d: Doc): boolean {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const input = { id: d.id, group: d.group as any, answers: d.answers as any, passage: d.doc.data.passage as any };
  const pick = shortRead(input);
  if (!pick) return false;
  const review = buildReadingReview(trimToShortRead(input, pick));
  const minPairs = /not_given$/.test(d.group.type) ? 1 : MIN_PAIRS;
  return Object.keys(review.find).length === pick.questions.length && review.pairs.length >= minPairs;
}

async function main() {
  loadEnv();
  const docs = ((await neonReadingDrillDocs()) as Doc[]).sort((a, b) => a.id.localeCompare(b.id));
  const used = new Set<string>();
  type Day = { day: number; drillId: string; questionType: string; difficulty: string; image?: string; pinned?: boolean };
  const days: Day[] = [];
  const previous: Day[] = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, "utf8")) as { days: Day[] }).days : [];
  const images = new Map(previous.filter((d) => d.image).map((d) => [d.drillId, d.image!]));
  const pinned = new Map(previous.filter((d) => d.pinned).map((d) => [d.day, d]));
  for (const d of pinned.values()) used.add(d.drillId);

  for (let day = 1; day <= DAYS; day++) {
    const kept = pinned.get(day);
    if (kept) {
      days.push(kept);
      console.log(`  · day ${String(day).padStart(2)}  pinned                     ${kept.drillId}`);
      continue;
    }
    const type = TYPES[(day - 1) % TYPES.length];
    let pick: Doc | undefined;
    for (const diff of difficultyFor(day)) {
      pick = docs.find((d) => !used.has(d.id) && (d.doc.question_type ?? d.group.type) === type && d.doc.difficulty === diff && qualifies(d));
      if (pick) break;
    }
    if (!pick) {
      console.error(`  ✗ day ${day}: no ${type} drill qualifies`);
      process.exit(1);
    }
    used.add(pick.id);
    const image = images.get(pick.id);
    days.push({ day, drillId: pick.id, questionType: type, difficulty: pick.doc.difficulty ?? "", ...(image ? { image } : {}) });
    console.log(`  ✓ day ${String(day).padStart(2)}  ${type.padEnd(26)} ${pick.doc.difficulty?.padEnd(7)} ${pick.id}`);
  }

  writeFileSync(OUT, `${JSON.stringify({ days }, null, 2)}\n`);
  console.log(`Wrote ${days.length} days to content/roadmap/daily-reading.json`);
}

void main();
