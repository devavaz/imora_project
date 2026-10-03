import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import index from "@/data/mini-tests/reading-index.json";
import { scoreReadingExam } from "@/lib/exam-score";
import { expandKey } from "@/lib/scoring";
import { forClientExam } from "@/lib/exam-client";
import { miniIdFromBookId, miniBookId } from "@/lib/mini-tests/types";
import { getMiniReadingExam, getMiniReadingTest } from "./mini-tests";

/**
 * The corpus `src/lib/content/mini-tests.ts` opens:
 * `content/mini-tests/reading/<id>.json`, one passage per file, with
 * `reading-index.json` as the list. An index row with no file is a card that
 * 404s; a file with no row is a test nobody can reach. And because the tests
 * run in the Cambridge reading shell, each must hold the shell's invariants.
 */

const DIR = path.join(process.cwd(), "content/mini-tests/reading");
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
const ROWS = index as { id: string; questionCount: number }[];

describe("the reading mini test corpus", () => {
  it("has exactly one file per index row", () => {
    expect([...files].sort()).toEqual(ROWS.map((r) => r.id).sort());
  });

  it("holds the reading shell's invariants in every file", { timeout: 60_000 }, async () => {
    for (const id of files) {
      const t = (await getMiniReadingTest(id))!;
      const [lo, hi] = t.passage.questionRange;
      const numbers = t.passage.groups.flatMap((g) => g.items.map((i) => i.number));
      // One contiguous run, each number once, each in its group's range, each keyed.
      expect(numbers.sort((a, b) => a - b), id).toEqual(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
      for (const g of t.passage.groups) {
        expect(g.items.length, `${id} ${g.range}`).toBe(g.range[1] - g.range[0] + 1);
        for (const it of g.items) expect(it.prompt.trim(), `${id} Q${it.number}`).not.toBe("");
        if (g.context) for (const it of g.items) expect(g.context, `${id} Q${it.number}`).toContain(`${it.number}_____`);
      }
      expect(ROWS.find((r) => r.id === id)!.questionCount).toBe(hi - lo + 1);
      // Pictures are R2 URLs the exam image component can load.
      const images = [
        ...t.passage.paragraphs.map((p) => p.imageUrl),
        ...t.passage.groups.map((g) => g.imageUrl),
      ].filter(Boolean) as string[];
      for (const url of images) expect(url, id).toMatch(/^https:\/\/[^/]+\.r2\.dev\/mini-tests\/reading\/[^/]+$/);
    }
  });

  it("carries none of the practice site's own text", { timeout: 60_000 }, async () => {
    // Every kind found in the source pages: answer-explanation tables and
    // tutoring notes (they print the key), footers, ad labels, exam
    // instructions and questions pasted into the passage.
    const SITE =
      /keywords? in (the )?questions?|similar words in (the )?passage|locate the answer|=>\s*the answer|by using skimming|question statement|take a look at the (\w+ )?sentence|^\+\s|better world like this|translation of this article|dictation of this article|^ads by\b|^[-=_*]{5,}$|write your answers? in boxes|on your answer sheet|^\s*Q\d+\s*[:.]/im;
    for (const id of files) {
      const t = (await getMiniReadingTest(id))!;
      for (const p of t.passage.paragraphs) expect(p.text, `${id} passage`).not.toMatch(SITE);
      for (const g of t.passage.groups) {
        const labels = (g.choices ?? []).map((c) => c.label);
        expect(new Set(labels).size, `${id} ${g.range} choice labels`).toBe(labels.length);
      }
    }
  });

  it("scores a perfect paper as full marks through the Cambridge scorer", { timeout: 60_000 }, async () => {
    for (const id of files) {
      const test = (await getMiniReadingExam(id))!;
      const key = test.answerKey.reading;
      const perfect: Record<number, string | string[]> = {};
      for (const [n, v] of Object.entries(key)) {
        // A typed key may carry notation ("(the) a // b"); a reader types one reading of it.
        perfect[Number(n)] = Array.isArray(v) ? v : (expandKey(v)[0] ?? v);
      }
      const scored = scoreReadingExam(test, perfect, 1);
      expect(scored.correct, id).toBe(scored.total);
    }
  });

  it("strips the key and evidence before the page sees the test", async () => {
    const test = (await getMiniReadingExam(files[0]))!;
    const client = forClientExam(test);
    expect(client.answerKey.reading).toEqual({});
    expect(JSON.stringify(client.reading)).not.toContain('"evidence"');
  });

  it("round-trips its book id, and refuses unknown or unsafe ids", async () => {
    expect(miniIdFromBookId(miniBookId("tea"))).toBe("tea");
    expect(miniIdFromBookId("cambridge-18")).toBeNull();
    expect(await getMiniReadingTest("no-such-test")).toBeUndefined();
    expect(await getMiniReadingTest("../../etc/passwd")).toBeUndefined();
  });
});
