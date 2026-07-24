/**
 * Corpus guard: every seeded Cambridge test JSON must use only renderable
 * question types. Prevents "Unknown question type rendered as plain text inputs"
 * (e.g. legacy "matching" instead of "matching_features").
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import { VALID_QUESTION_TYPES, canonicalizeType } from "./schema.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const BOOKS_DIR = join(ROOT, "src/data/cambridge/books");

function listSeededTests() {
  if (!existsSync(BOOKS_DIR)) return [];
  const out = [];
  for (const bookId of readdirSync(BOOKS_DIR).sort()) {
    const bookPath = join(BOOKS_DIR, bookId, "book.json");
    if (!existsSync(bookPath)) continue;
    let book;
    try {
      book = JSON.parse(readFileSync(bookPath, "utf8"));
    } catch {
      continue;
    }
    for (const n of book.testNumbers ?? []) {
      const fp = join(BOOKS_DIR, bookId, `test-${n}.json`);
      if (existsSync(fp)) out.push({ bookId, n, fp });
    }
  }
  return out;
}

function collectInvalidTypes(data, bookId, n) {
  const bad = [];
  for (const skill of ["reading", "listening"]) {
    for (const section of data?.[skill] ?? []) {
      for (const group of section?.groups ?? []) {
        const raw = group?.type;
        const canon = canonicalizeType(raw);
        if (!raw || !VALID_QUESTION_TYPES.has(canon)) {
          bad.push({
            bookId,
            test: n,
            skill,
            range: group?.range,
            type: raw,
          });
        } else if (canon !== raw) {
          // Alias still in JSON — seed rewrites these, but flag so source is cleaned.
          bad.push({
            bookId,
            test: n,
            skill,
            range: group?.range,
            type: raw,
            shouldBe: canon,
          });
        }
      }
    }
  }
  return bad;
}

describe("Cambridge corpus question types", () => {
  const tests = listSeededTests();

  it("finds at least one seeded test", () => {
    expect(tests.length).toBeGreaterThan(0);
  });

  it("every group.type is a known canonical QuestionType (no 'matching', etc.)", () => {
    const allBad = [];
    for (const { bookId, n, fp } of tests) {
      let data;
      try {
        data = JSON.parse(readFileSync(fp, "utf8"));
      } catch (e) {
        allBad.push({ bookId, test: n, parseError: String(e) });
        continue;
      }
      allBad.push(...collectInvalidTypes(data, bookId, n));
    }

    if (allBad.length) {
      const sample = allBad
        .slice(0, 25)
        .map((b) =>
          b.parseError
            ? `${b.bookId}/test-${b.test}: parse error`
            : `${b.bookId}/test-${b.test} ${b.skill} Q${JSON.stringify(b.range)} type="${b.type}"${
                b.shouldBe ? ` → should be "${b.shouldBe}"` : ""
              }`,
        )
        .join("\n  ");
      expect.fail(
        `${allBad.length} invalid/legacy group.type value(s).\n` +
          `  Use matching_features (not "matching"), matching_sentence_endings, etc.\n` +
          `  ${sample}` +
          (allBad.length > 25 ? `\n  … +${allBad.length - 25} more` : ""),
      );
    }
  });
});
