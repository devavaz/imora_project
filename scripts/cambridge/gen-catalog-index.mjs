#!/usr/bin/env node
/**
 * Generate the pre-built catalogue index the /tests hub reads in production.
 *
 * The hub only needs titles, test numbers and question ranges, but building
 * that live means parsing all 12.3MB of test JSON — measured at ~116ms of pure
 * CPU on a warm laptop, and every cold serverless instance pays it again. The
 * generated index is 156KB and loads in ~1ms: about 110x cheaper for exactly
 * the same data.
 *
 * It imports `summariseTest` from the app rather than reimplementing it, so
 * this cannot become a third copy of that logic (there are already two — the
 * TS one and its twin in seed-firestore.mjs).
 *
 *   npm run cambridge:gen-index
 *
 * `catalog-index.test.ts` fails if the committed file drifts from the books,
 * the same way `episodes-index.test.ts` pins the podcast index.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { summariseTest } from "../../src/data/cambridge/summarise.ts";
import { isTestWithheld, isUnavailableBookId, withoutWithheldListening } from "../../src/data/cambridge/retired.ts";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const BOOKS = join(ROOT, "src/data/cambridge/books");
const OUT = join(ROOT, "src/data/cambridge/catalog-index.json");

export function buildIndex() {
  const rows = [];
  for (const entry of readdirSync(BOOKS, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  )) {
    if (!entry.isDirectory()) continue;
    const dir = join(BOOKS, entry.name);
    const metaPath = join(dir, "book.json");
    if (!existsSync(metaPath)) continue;
    const meta = JSON.parse(readFileSync(metaPath, "utf8"));
    if (isUnavailableBookId(meta.id)) continue;

    const testNumbers = [...(meta.testNumbers ?? [])]
      .filter((n) => !isTestWithheld(meta.id, n))
      .sort((a, z) => a - z);
    const test_summaries = {};
    for (const n of testNumbers) {
      const file = join(dir, `test-${n}.json`);
      if (!existsSync(file) || isTestWithheld(meta.id, n)) continue;
      test_summaries[String(n)] = summariseTest(
        withoutWithheldListening(meta.id, n, JSON.parse(readFileSync(file, "utf8"))),
      );
    }
    rows.push({
      id: meta.id,
      title: meta.title,
      published_year: meta.publishedYear,
      test_numbers: testNumbers,
      test_summaries,
    });
  }
  return rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = buildIndex();
  const json = `${JSON.stringify(rows, null, 0)}\n`;
  const before = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  writeFileSync(OUT, json);
  const tests = rows.reduce((n, b) => n + Object.keys(b.test_summaries).length, 0);
  const src = readdirSync(BOOKS, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .reduce((n, e) => n + readdirSync(join(BOOKS, e.name)).filter((f) => /^test-\d+\.json$/.test(f))
      .reduce((s, f) => s + statSync(join(BOOKS, e.name, f)).size, 0), 0);
  console.log(
    `catalog-index.json: ${rows.length} books · ${tests} tests · ${(json.length / 1024).toFixed(0)}KB ` +
      `(${((json.length / src) * 100).toFixed(1)}% of ${(src / 1048576).toFixed(1)}MB source)` +
      (before === json ? "  — unchanged" : "  — updated"),
  );
}
