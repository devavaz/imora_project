import "server-only";

import index from "@/data/mini-tests/reading-index.json";
import type { CambridgeTest } from "@/data/cambridge/types";
import { miniAsCambridgeTest, type MiniReadingSummary, type MiniReadingTest } from "@/lib/mini-tests/types";
import { ContentError } from "./validate";

/**
 * The reading mini tests — `content/mini-tests/reading/<id>.json`, one passage
 * per file, written by `npm run mini-tests:import`. This module is the only
 * thing in the app that opens them.
 *
 * Same two reads as the TTS corpus: the list page reads the generated
 * `reading-index.json`, and opening a test is one `import()` of one file, so
 * the bundler makes one lazy chunk per test and traces them itself (content
 * rule 5).
 *
 * A test is served as a one-passage `CambridgeTest`, so the page renders it in
 * `ReadingExam` and `/api/exams/submit` scores it with `scoreReadingExam`.
 * The page strips the key with `forClientExam`, exactly as for a Cambridge paper.
 */

const ROWS = index as MiniReadingSummary[];
const IDS = new Set(ROWS.map((r) => r.id));
const SAFE_ID = /^[a-z0-9-]+$/;

export function listMiniReadingTests(): MiniReadingSummary[] {
  return ROWS;
}

const bodies = new Map<string, Promise<MiniReadingTest>>();

function validate(id: string, t: MiniReadingTest): MiniReadingTest {
  const file = `content/mini-tests/reading/${id}.json`;
  if (t?.id !== id) throw new ContentError(`${file} id`, `expected "${id}"`);
  const p = t.passage;
  if (!p?.paragraphs?.length) throw new ContentError(`${file} passage`, "no paragraphs");
  if (!p.groups?.length) throw new ContentError(`${file} passage.groups`, "no question groups");
  const [lo, hi] = p.questionRange;
  for (let n = lo; n <= hi; n++) {
    if (t.answers[String(n)] === undefined) throw new ContentError(`${file} answers.${n}`, "missing key");
  }
  return t;
}

/** The whole test, key included — server only. Undefined for an unknown id. */
export function getMiniReadingTest(id: string): Promise<MiniReadingTest | undefined> {
  if (!SAFE_ID.test(id) || !IDS.has(id)) return Promise.resolve(undefined);
  let pending = bodies.get(id);
  if (!pending) {
    pending = import(`@content/mini-tests/reading/${id}.json`).then(
      (mod: { default: MiniReadingTest }) => validate(id, mod.default),
    );
    bodies.set(id, pending);
  }
  return pending;
}

/** The test in the shape the reading shell and scorer take. Key included. */
export async function getMiniReadingExam(id: string): Promise<CambridgeTest | undefined> {
  const t = await getMiniReadingTest(id);
  return t ? miniAsCambridgeTest(t) : undefined;
}
